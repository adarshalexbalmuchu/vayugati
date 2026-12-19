"""Odisha, night lights of 2025 as a map picture.

Run (from the repo root):  PYTHONPATH=<earthengine-api folder> python ingest/scripts/states/odisha_nightlights.py

Source: VIIRS Day/Night Band annual composite 2025, version 2.2 (Earth Observation Group, Colorado School of Mines; Elvidge et al. 2021),
band `average_masked` (nW/(cm2 sr), about 460 m), read through Google Earth Engine (the non-commercial project of ee_landsat.py).
Jharkhand's layer is NASA Black Marble, whose file needs a login to download; this is the other published annual product, drawn with the
same colours over the same 0 to 60 range, with no threshold of ours.
"""
from __future__ import annotations

import json
import os
import sys
import urllib.request
from pathlib import Path

os.environ["VG_STATE"] = "odisha"
REPO = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO / "ingest" / "scripts" / "jharkhand"))
import ee_pieces as P  # noqa: E402

ee = P.ee
PALETTE = ["090D1C", "1E2860", "AA692D", "FAC34B", "FFFAE4"]
YEAR = 2025


def main() -> None:
    ee.Initialize(project=P.L.PROJECT)
    w, s, e, n = P.L.STATE
    img = ee.ImageCollection("NOAA/VIIRS/DNB/ANNUAL_V22").filter(ee.Filter.eq("system:index", f"{YEAR}0101")).first().select("average_masked")
    width, height = round((P._mx(e) - P._mx(w)) / 460), round((P._my(n) - P._my(s)) / 460)
    url = img.visualize(min=0, max=60, palette=PALETTE).getThumbURL(
        {"region": ee.Geometry.Rectangle([w, s, e, n]), "dimensions": f"{width}x{height}", "format": "png", "crs": "EPSG:3857"})
    name = f"night_lights_{YEAR}.png"
    (P.PACK / name).write_bytes(urllib.request.urlopen(url, timeout=300).read())
    path = P.PACK / "rasters.json"
    meta = json.loads(path.read_text())
    meta["night_lights"] = {
        "image": name, "size": [width, height], "coordinates": [[w, n], [e, n], [e, s], [w, s]],
        "legend": [{"label": "Dark", "color": "#1E2860"}, {"label": "Lit", "color": "#AA692D"}, {"label": "Bright", "color": "#FAC34B"}, {"label": "Very bright", "color": "#FFFAE4"}],
        "source": f"VIIRS Day/Night Band annual composite {YEAR}, v2.2 (Earth Observation Group, Colorado School of Mines), about 460 m, nW/(cm2 sr), linear scale 0 to 60, via Google Earth Engine",
    }
    path.write_text(json.dumps(meta, indent=1))
    print(name, width, "x", height, (P.PACK / name).stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
