"""Height range of the state and of each district, for the elevation colour scale on the map.

Run (needs numpy, rasterio, shapely; use the same scratch environment as hydrology.py):  python elevation_ranges.py

Reads the 90 m elevation grid built by hydrology.py (`dem`: FABDEM V1-2 bare earth, University of Bristol, CC BY-NC-SA 4.0)
and the district outlines of the pack. For the state and for every district it writes the lowest and highest height and the
2nd and 98th percentiles to web/public/city-packs/jharkhand/elevation_ranges.json. The map stretches the colours between the
percentiles (so a single spike does not flatten the scale) and shows the numbers in the legend. Nothing is edited or filled in.
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import rasterio
from rasterio import features, windows
from shapely.geometry import shape
import os

SLUG = os.environ.get("VG_STATE", "jharkhand")  # another state: VG_STATE=odisha

ROOT = Path(__file__).resolve().parents[3]
DEM = ROOT / "data" / SLUG / "processed" / "hydro" / "dem90.tif"
PACK = ROOT / "web" / "public" / "city-packs" / SLUG


def _stats(vals: np.ndarray) -> dict:
    return {"min": int(np.floor(vals.min())), "p2": int(round(np.percentile(vals, 2))),
            "p98": int(round(np.percentile(vals, 98))), "max": int(np.ceil(vals.max())), "cells": int(vals.size)}


def main() -> None:
    districts = json.loads((PACK / "districts.geojson").read_text())["features"]
    out = {"source": "FABDEM V1-2 (University of Bristol, CC BY-NC-SA 4.0), averaged to 90 m; computed by Vayu Gati", "districts": {}}
    all_vals = []
    with rasterio.open(DEM) as r:
        for f in districts:
            geom = shape(f["geometry"])
            win = windows.from_bounds(*geom.bounds, transform=r.transform).round_offsets().round_lengths()
            arr = r.read(1, window=win, boundless=False)
            tr = r.window_transform(win)
            mask = features.geometry_mask([geom], out_shape=arr.shape, transform=tr, invert=True)
            vals = arr[mask & (arr > -1000)]
            out["districts"][f["properties"]["name"]] = _stats(vals)
            all_vals.append(vals)
    out["state"] = _stats(np.concatenate(all_vals))
    (PACK / "elevation_ranges.json").write_text(json.dumps(out, indent=1))
    s = out["state"]
    print(f"state {s['min']}-{s['max']} m (2nd-98th percentile {s['p2']}-{s['p98']})")
    for n, d in sorted(out["districts"].items()):
        print(f"  {n:22s} {d['min']:5d} {d['p2']:5d} {d['p98']:5d} {d['max']:5d}")


if __name__ == "__main__":
    main()
