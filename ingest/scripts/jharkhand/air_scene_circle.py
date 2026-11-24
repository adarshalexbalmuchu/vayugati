"""Ground heights for one circle, for the "Air today" slab (a round piece cut out of the ground; development preview).

    ingest/.venv/bin/python ingest/scripts/jharkhand/air_scene_circle.py <lat> <lon> <km>

Reads  data/jharkhand/sources/fabdem/*.tif   (FABDEM V1-2, University of Bristol, CC BY-NC-SA 4.0; 30 m, bare earth)
Writes web/public/air-scene/circles/<key>.bin and <key>.json   (same format as the district files: Int16 little-endian decimetres, row-major from the
NORTH row down; the box around the circle, cell size, min and max height). Prints the key. Files already made are kept, so asking twice is free.

A circle is small, so it keeps the source's own 30 m cells unless the box would pass MAX_CELLS (then they are block-averaged, as for the districts).
The browser cuts the box to the circle; the cells outside the circle are real ground, they are simply not drawn.
Called by the dev server only (web/vite.config.ts); nothing here is in the production build.
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import numpy as np
import rasterio
from rasterio.merge import merge

sys.path.insert(0, str(Path(__file__).resolve().parent))
from air_scene_districts import MAX_CELLS, PAD, tiles_for  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / "web" / "public" / "air-scene" / "circles"
MIN_KM, MAX_KM = 2.0, 30.0


def key_for(lat: float, lon: float, km: float) -> str:
    return f"c_{lat:.3f}_{lon:.3f}_{km:g}"


def box_for(lat: float, lon: float, km: float) -> tuple[float, float, float, float]:
    dlat = km / 110.574
    dlon = km / (111.32 * math.cos(math.radians(lat)))
    return lon - dlon - PAD, lat - dlat - PAD, lon + dlon + PAD, lat + dlat + PAD


def fill_seams(a: np.ndarray, max_share: float = 0.01) -> np.ndarray:
    """Where two height tiles meet, a hairline of cells can come out empty (a circle crossing a whole degree of longitude or latitude).
    Fill such cells from their neighbours; if more than max_share of the box is empty, the ground really is missing, so leave it for the caller to refuse."""
    gaps = np.isnan(a)
    if not gaps.any() or gaps.mean() > max_share:
        return a
    a = a.copy()
    for _ in range(4):
        if not np.isnan(a).any():
            break
        p = np.pad(a, 1, constant_values=np.nan)
        near = np.stack([p[:-2, 1:-1], p[2:, 1:-1], p[1:-1, :-2], p[1:-1, 2:]])
        with np.errstate(all="ignore"):
            mean = np.nanmean(near, axis=0)
        a = np.where(np.isnan(a), mean, a)
    return a


def build(lat: float, lon: float, km: float) -> str:
    if not (MIN_KM <= km <= MAX_KM):
        raise SystemExit(f"radius must be between {MIN_KM:g} and {MAX_KM:g} km")
    key = key_for(lat, lon, km)
    OUT.mkdir(parents=True, exist_ok=True)
    if (OUT / f"{key}.bin").exists() and (OUT / f"{key}.json").exists():
        return key
    west, south, east, north = box_for(lat, lon, km)
    srcs = [rasterio.open(p) for p in tiles_for(west, south, east, north)]
    try:
        arr, tf = merge(srcs, bounds=(west, south, east, north), nodata=-9999, resampling=rasterio.enums.Resampling.nearest)
        px = srcs[0].res[0]
    finally:
        for s in srcs:
            s.close()
    a = arr[0].astype("float64")
    a[a == -9999] = np.nan
    a = fill_seams(a)
    block = max(1, math.ceil(math.sqrt(a.shape[0] * a.shape[1] / MAX_CELLS)))
    rows, cols = (a.shape[0] // block) * block, (a.shape[1] // block) * block
    a = a[:rows, :cols]
    b = np.nanmean(a.reshape(rows // block, block, cols // block, block), axis=(1, 3)) if block > 1 else a
    if np.isnan(b).any():
        raise SystemExit(f"{int(np.isnan(b).sum())} empty cells; the circle is outside the height tiles")
    w0, n0 = tf.c + (block / 2) * px, tf.f - (block / 2) * px  # grid points are the cell centres
    e0, s0 = tf.c + (cols - block / 2) * px, tf.f - (rows - block / 2) * px
    dm = np.round(b * 10).astype("<i2")
    meta = {
        "west": round(w0, 6), "south": round(s0, 6), "east": round(e0, 6), "north": round(n0, 6),
        "cols": int(b.shape[1]), "rows": int(b.shape[0]),
        "minM": round(float(b.min()), 1), "maxM": round(float(b.max()), 1),
        "cellM": round(block * px * 111320 * math.cos(math.radians((s0 + n0) / 2))),
    }
    (OUT / f"{key}.bin").write_bytes(dm.tobytes())
    (OUT / f"{key}.json").write_text(json.dumps(meta))
    return key


if __name__ == "__main__":
    if len(sys.argv) != 4:
        raise SystemExit("usage: air_scene_circle.py <lat> <lon> <km>")
    la, lo, r = (float(x) for x in sys.argv[1:4])
    print(build(round(la, 3), round(lo, 3), r))
