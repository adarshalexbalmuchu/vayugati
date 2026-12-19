"""Odisha, the terrain layers: slope, aspect and wetness pictures (Jharkhand's scripts on Odisha's tiles) and the height range of the
state and of each district for the elevation colours.

Run (from the repo root), after `VG_STATE=odisha python ingest/scripts/jharkhand/fabdem_fetch.py` and odisha_rasters.py:
    python ingest/scripts/states/odisha_terrain.py
Needs numpy < 2.3, numba, scipy, rasterio and shapely (a scratch environment, as for terrain_wetness.py).
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

import numpy as np
from rasterio import features, windows
from rasterio.transform import from_origin
from shapely.geometry import shape

os.environ["VG_STATE"] = "odisha"
REPO = Path(__file__).resolve().parents[3]
JH = REPO / "ingest" / "scripts" / "jharkhand"
PACK = REPO / "web" / "public" / "city-packs" / "odisha"
sys.path.insert(0, str(JH))
import terrain_slope_aspect as T  # noqa: E402


def ranges() -> None:
    """As elevation_ranges.py: lowest, 2nd and 98th percentile and highest ground, on the 90 m grid."""
    dem, west, north = T.load_dem(T.TILE_W + 3 * T.STEP, T.TILE_S + 3 * T.STEP, T.TILE_W + T.TILES_X - 3 * T.STEP, T.TILE_S + T.TILES_Y - 3 * T.STEP)
    transform = from_origin(west, north, T.STEP, T.STEP)

    def stats(vals: np.ndarray) -> dict:
        return {"min": int(np.floor(vals.min())), "p2": int(round(np.percentile(vals, 2))),
                "p98": int(round(np.percentile(vals, 98))), "max": int(np.ceil(vals.max())), "cells": int(vals.size)}

    out = {"source": "FABDEM V1-2 (University of Bristol, CC BY-NC-SA 4.0), averaged to 90 m; computed by Vayu Gati", "districts": {}}
    every = []
    for f in json.loads((PACK / "districts.geojson").read_text())["features"]:
        geom = shape(f["geometry"])
        win = windows.from_bounds(*geom.bounds, transform=transform).round_offsets().round_lengths()
        arr = dem[win.row_off:win.row_off + win.height, win.col_off:win.col_off + win.width]
        inside = features.geometry_mask([geom], out_shape=arr.shape, transform=windows.transform(win, transform), invert=True)
        vals = arr[inside & np.isfinite(arr) & (arr > -1000)]
        out["districts"][f["properties"]["name"]] = stats(vals)
        every.append(vals)
    out["state"] = stats(np.concatenate(every))
    (PACK / "elevation_ranges.json").write_text(json.dumps(out, indent=1))
    print("heights:", out["state"])


if __name__ == "__main__":
    ranges()
    for script in ("terrain_slope_aspect.py", "terrain_wetness.py"):
        subprocess.run([sys.executable, str(JH / script)], env=os.environ, check=True)
