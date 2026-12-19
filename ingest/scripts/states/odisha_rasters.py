"""Odisha, the water and tree-cover pictures: joins the source tiles (the state lies across the 20th parallel) and runs Jharkhand's scripts.

Run (from the repo root):  python ingest/scripts/states/odisha_rasters.py
Downloads, kept in data/odisha/sources/ (the URLs are in the Jharkhand scripts): Hansen GFC-2025-v1.13 lossyear and treecover2000, tiles
30N_080E and 20N_080E, into hansen/; JRC Global Surface Water v1.4 (2021) occurrence and transitions, tiles 80E_30N and 80E_20N, into
rasters/ as gsw_occurrence_<tile>.tif and gsw_transitions_<tile>.tif.
"""
from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

from rasterio.merge import merge

REPO = Path(__file__).resolve().parents[3]
HANSEN = REPO / "data" / "odisha" / "sources" / "hansen"


def join() -> None:
    for name in ("lossyear", "treecover2000"):
        out = HANSEN / f"{name}_odisha.tif"
        if out.exists():
            continue
        tiles = [HANSEN / f"Hansen_GFC-2025-v1.13_{name}_{t}.tif" for t in ("30N_080E", "20N_080E")]
        merge(tiles, bounds=(81.0, 17.0, 88.0, 23.0), res=0.00025, dst_path=out, dst_kwds={"compress": "deflate", "tiled": True, "blockxsize": 512, "blockysize": 512})
        print("joined", out.name, flush=True)


def main() -> None:
    join()
    env = {**os.environ, "VG_STATE": "odisha"}
    for script in ("open_rasters.py water", "water_change.py", "forest_time.py"):
        name, *args = script.split()
        subprocess.run([sys.executable, "-I", str(REPO / "ingest" / "scripts" / "jharkhand" / name), *args], env=env, check=True)


if __name__ == "__main__":
    main()
