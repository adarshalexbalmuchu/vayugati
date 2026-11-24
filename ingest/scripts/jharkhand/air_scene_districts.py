"""Prepare ground heights for every Jharkhand district, for the "Air today" slab (a district cut out of the ground).

    ingest/.venv/bin/python ingest/scripts/jharkhand/air_scene_districts.py

Reads  data/jharkhand/sources/fabdem/*.tif   (FABDEM V1-2, University of Bristol, CC BY-NC-SA 4.0; 30 m, bare earth)
       web/public/city-packs/jharkhand/districts.geojson
Writes web/public/air-scene/districts/<slug>.bin   (Int16 little-endian, row-major from the NORTH row down, decimetres)
       web/public/air-scene/districts/<slug>.json  (box, cells, min and max height, cell size)
       web/public/air-scene/districts/index.json   (list of the districts)

Each file covers the rectangle around the district. The browser cuts it to the district's outline; the cells outside the
outline are real ground too, they are simply not drawn. Cells are block averages of the 30 m cells, with the block chosen
so that a district has at most MAX_CELLS cells (about 56 m for the smaller districts, about 84 m for the largest (the source is 28 m; finer than this makes the page too heavy to draw)).
"""
import json
import math
import re
from pathlib import Path

import numpy as np
import rasterio
from rasterio.merge import merge

ROOT = Path(__file__).resolve().parents[3]
FABDEM = ROOT / "data" / "jharkhand" / "sources" / "fabdem"
DISTRICTS = ROOT / "web" / "public" / "city-packs" / "jharkhand" / "districts.geojson"
OUT = ROOT / "web" / "public" / "air-scene" / "districts"

MAX_CELLS = 2_000_000
PAD = 0.004  # degrees of ground kept around the outline


def slug(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def rings_of(geom: dict) -> list:
    polys = [geom["coordinates"]] if geom["type"] == "Polygon" else geom["coordinates"]
    return [r for p in polys for r in p]


def tiles_for(west: float, south: float, east: float, north: float) -> list[Path]:
    out = []
    for la in range(math.floor(south), math.floor(north) + 1):
        for lo in range(math.floor(west), math.floor(east) + 1):
            p = FABDEM / f"N{la:02d}E{lo:03d}_FABDEM_V1-2.tif"
            if not p.exists():
                raise SystemExit(f"missing tile {p.name}")
            out.append(p)
    return out


def build(name: str, geom: dict) -> dict:
    pts = np.array([pt for r in rings_of(geom) for pt in r])
    west, south = pts.min(axis=0) - PAD
    east, north = pts.max(axis=0) + PAD
    srcs = [rasterio.open(p) for p in tiles_for(west, south, east, north)]
    try:
        arr, tf = merge(srcs, bounds=(west, south, east, north), nodata=-9999, resampling=rasterio.enums.Resampling.nearest)
        px = srcs[0].res[0]
    finally:
        for s in srcs:
            s.close()
    a = arr[0].astype("float64")
    a[a == -9999] = np.nan
    cells30 = a.shape[0] * a.shape[1]
    block = max(1, math.ceil(math.sqrt(cells30 / MAX_CELLS)))
    rows, cols = (a.shape[0] // block) * block, (a.shape[1] // block) * block
    a = a[:rows, :cols]
    b = np.nanmean(a.reshape(rows // block, block, cols // block, block), axis=(1, 3))
    if np.isnan(b).any():
        raise SystemExit(f"{name}: {int(np.isnan(b).sum())} empty cells; check the tiles")
    # grid points are the cell centres, so the box is the span of the centres
    w0 = tf.c + (block / 2) * px
    n0 = tf.f - (block / 2) * px
    e0 = tf.c + (cols - block / 2) * px
    s0 = tf.f - (rows - block / 2) * px
    s = slug(name)
    dm = np.round(b * 10).astype("<i2")
    (OUT / f"{s}.bin").write_bytes(dm.tobytes())
    meta = {
        "west": round(w0, 6), "south": round(s0, 6), "east": round(e0, 6), "north": round(n0, 6),
        "cols": int(b.shape[1]), "rows": int(b.shape[0]),
        "minM": round(float(b.min()), 1), "maxM": round(float(b.max()), 1),
        "cellM": round(block * px * 111320 * math.cos(math.radians((s0 + n0) / 2))),
    }
    (OUT / f"{s}.json").write_text(json.dumps(meta))
    return {"name": name, "slug": s, **meta, "bytes": dm.nbytes}


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    feats = json.loads(DISTRICTS.read_text())["features"]
    index = []
    for f in sorted(feats, key=lambda f: f["properties"]["name"]):
        name = f["properties"]["name"]
        row = build(name, f["geometry"])
        index.append(row)
        print(f"{name:24s} {row['cols']:5d} x {row['rows']:5d}  ~{row['cellM']} m  {row['minM']:7.1f} to {row['maxM']:7.1f} m  {row['bytes']/1e6:.2f} MB")
    (OUT / "index.json").write_text(json.dumps([{k: v for k, v in r.items() if k != "bytes"} for r in index], indent=1))
    print("total MB", round(sum(r["bytes"] for r in index) / 1e6, 1))


if __name__ == "__main__":
    main()
