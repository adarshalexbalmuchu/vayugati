"""Cut the state's 30 m ground heights into small tiles, so a browser can build a round "Air today" slab of any size without a server.

    ingest/.venv/bin/python ingest/scripts/jharkhand/air_scene_tiles.py

Reads  data/jharkhand/sources/fabdem/*.tif   (FABDEM V1-2, University of Bristol, CC BY-NC-SA 4.0; 30 m, bare earth)
       web/public/city-packs/jharkhand/districts.geojson
Writes web/public/air-scene/tiles30/<row>_<col>.bin   (360 x 360 Int16 little-endian decimetres, row-major from the NORTH row down; the file's own cells, not averaged)
       web/public/air-scene/tiles30/index.json         (grid: tile size in degrees, origin, which tiles exist)

A tile is exactly 0.1 degree square and the source cell is exactly 1/3600 degree, so a tile is 360 x 360 source cells with nothing resampled. The grid starts at
83.0 E, 26.0 N (tile row 0 is the northernmost). Only tiles within 0.31 degrees (a 30 km circle's reach plus a margin) of the state are made, so a circle centred anywhere
in Jharkhand has all its ground. Empty cells (a hairline where two source tiles meet) are filled from their neighbours; a tile with more than 1 % empty cells stops the run.
The browser joins the tiles under a circle and cuts it (web/src/lib/airSceneTiles.ts). The files are kept out of git (.gitignore) and are uploaded to storage (air_scene_upload.py).
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import numpy as np
import rasterio
from rasterio.merge import merge
from shapely.geometry import box, shape
from shapely.ops import unary_union

sys.path.insert(0, str(Path(__file__).resolve().parent))
from air_scene_districts import tiles_for  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
DISTRICTS = ROOT / "web" / "public" / "city-packs" / "jharkhand" / "districts.geojson"
OUT = ROOT / "web" / "public" / "air-scene" / "tiles30"

ORIGIN_LON, ORIGIN_LAT = 83.0, 26.0
STEP = 0.1
CELLS = 360  # 0.1 degree / (1/3600 degree)
REACH = 0.31
COLS, ROWS = 50, 50  # 5 degrees each way from the origin (83-88 E, 26-21 N)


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


def wanted() -> list[tuple[int, int]]:
    state = unary_union([shape(f["geometry"]) for f in json.loads(DISTRICTS.read_text())["features"]]).buffer(REACH)
    out = []
    for r in range(ROWS):
        for c in range(COLS):
            w, n = ORIGIN_LON + c * STEP, ORIGIN_LAT - r * STEP
            if state.intersects(box(w, n - STEP, w + STEP, n)):
                out.append((r, c))
    return out


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    todo = wanted()
    made = 0
    for k, (r, c) in enumerate(todo):
        target = OUT / f"{r}_{c}.bin"
        if target.exists() and "--force" not in sys.argv:
            continue
        w, n = ORIGIN_LON + c * STEP, ORIGIN_LAT - r * STEP
        s, e = n - STEP, w + STEP
        srcs = [rasterio.open(p) for p in tiles_for(w + 1e-6, s + 1e-6, e - 1e-6, n - 1e-6)]
        try:
            arr, _ = merge(srcs, bounds=(w, s, e, n), nodata=-9999, resampling=rasterio.enums.Resampling.nearest)
        finally:
            for x in srcs:
                x.close()
        a = arr[0].astype("float64")
        a[a == -9999] = np.nan
        if a.shape != (CELLS, CELLS):
            raise SystemExit(f"tile {r}_{c}: got {a.shape}, expected {(CELLS, CELLS)}")
        if np.isnan(a).mean() > 0.01:
            raise SystemExit(f"tile {r}_{c}: {np.isnan(a).mean():.1%} empty cells; the source tiles are missing here")
        a = fill_seams(a)
        a = np.where(np.isnan(a), np.nanmean(a), a)  # a few cells left isolated: the tile's own mean
        target.write_bytes(np.round(a * 10).astype("<i2").tobytes())
        made += 1
        if made % 100 == 0:
            print(f"{made} made ({k + 1}/{len(todo)})", flush=True)
    index = {
        "originLon": ORIGIN_LON, "originLat": ORIGIN_LAT, "stepDeg": STEP, "cells": CELLS,
        "source": "FABDEM V1-2, University of Bristol (CC BY-NC-SA 4.0), 30 m, bare earth",
        "tiles": [f"{r}_{c}" for r, c in todo],
    }
    (OUT / "index.json").write_text(json.dumps(index))
    print(f"done: {len(todo)} tiles ({made} made now), {sum(p.stat().st_size for p in OUT.glob('*.bin')) / 1e6:.0f} MB")


if __name__ == "__main__":
    main()
