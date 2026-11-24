"""Crop FABDEM to the Dhanbad-Jharia box used by the "Air today" scene and write a small height file for the browser.

    ingest/.venv/bin/python ingest/scripts/jharkhand/air_scene_terrain.py

Reads  data/jharkhand/sources/fabdem/N23E086_FABDEM_V1-2.tif  (FABDEM V1-2, University of Bristol, CC BY-NC-SA 4.0; 30 m,
a bare-earth model: forest and buildings removed).
Writes web/public/air-scene/terrain.bin  (Int16, little-endian, row-major from the NORTH row down, height in decimetres)
       web/public/air-scene/terrain.json (box, size, step, min and max height in metres)

The cells are block averages of 2 x 2 FABDEM cells (about 60 m): fine enough to show open-pit benches as hollows, small enough to download (about 1 MB).
"""
import json
from pathlib import Path

import numpy as np
import rasterio
from rasterio.windows import from_bounds

ROOT = Path(__file__).resolve().parents[3]
TIF = ROOT / "data" / "jharkhand" / "sources" / "fabdem" / "N23E086_FABDEM_V1-2.tif"
OUT = ROOT / "web" / "public" / "air-scene"

WEST, SOUTH, EAST, NORTH = 86.12, 23.60, 86.60, 23.92  # inside the Landsat close-up of Jharia (86.05-86.6, 23.55-23.95)
BLOCK = 2


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    with rasterio.open(TIF) as src:
        win = from_bounds(WEST, SOUTH, EAST, NORTH, src.transform).round_offsets().round_lengths()
        a = src.read(1, window=win, masked=True).astype("float64")
        nodata_cells = int(a.mask.sum()) if np.ma.is_masked(a) else 0
        a = np.ma.filled(a, np.nan)
        px = src.res
    rows, cols = (a.shape[0] // BLOCK) * BLOCK, (a.shape[1] // BLOCK) * BLOCK
    a = a[:rows, :cols]
    b = np.nanmean(a.reshape(rows // BLOCK, BLOCK, cols // BLOCK, BLOCK), axis=(1, 3))
    if np.isnan(b).any():
        raise SystemExit(f"{int(np.isnan(b).sum())} empty cells after averaging: check the box and the tile")
    dm = np.round(b * 10).astype("<i2")
    (OUT / "terrain.bin").write_bytes(dm.tobytes())
    meta = {
        "west": WEST, "south": SOUTH, "east": EAST, "north": NORTH,
        "cols": int(b.shape[1]), "rows": int(b.shape[0]),
        "unit": "decimetres", "order": "north row first",
        "minM": round(float(b.min()), 1), "maxM": round(float(b.max()), 1),
        "source": "FABDEM V1-2 (University of Bristol), CC BY-NC-SA 4.0, block-averaged 2 x 2 (about 60 m)",
    }
    (OUT / "terrain.json").write_text(json.dumps(meta, indent=1))
    print(meta, "| source pixel", [round(float(x), 6) for x in px], "| masked cells", nodata_cells, "| bytes", dm.nbytes)


if __name__ == "__main__":
    main()
