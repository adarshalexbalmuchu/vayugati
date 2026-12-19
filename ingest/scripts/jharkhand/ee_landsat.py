"""Landsat true-colour pictures of Jharkhand for 2000, 2005, 2010, 2015, 2020 and 2025, for the "compare back to 2000" view.

Run:  PYTHONPATH=.ee-tools ingest/.venv/bin/python ingest/scripts/jharkhand/ee_landsat.py [year ...]   (no argument builds all; `--force` rebuilds files that exist)
(needs a saved Earth Engine login for the project `auto-poster-503714`: `earthengine authenticate`, see docs/JHARKHAND_CITY_PACK.md)

Source: USGS Landsat Collection 2 Level-2 surface reflectance (Landsat 5 TM, 7 ETM+, 8 OLI and 9 OLI-2), 30 m, public domain, read through Google Earth Engine
(non-commercial project, Community tier). A picture is the median of the cloud-free pixels of one dry season (1 November of the year before to 31 March of the named
year), true colour (red, green, blue), stretched the same way for every year. It is not one day: it blends the whole dry season, which hides clouds and the stripes of
Landsat 7 after 2003. A close-up skips scenes with more than 30% cloud in them (to fit Earth Engine's memory); the state picture uses every scene.
Not alike from year to year, and the bar says so: the first years come from Landsat 5 and 7, the later ones largely from Landsat 8 and 9 (different sensors and
calibration), and the number of scenes differs, so colours and the greenness of the forest differ a little even where nothing changed on the ground. Look at
shapes (pits, clearings, roads, towns), not at tone.

Pictures: one of the whole state at 100 m (a 3 x 3 grid) and 30 m close-ups of the main mining areas (the state at 30 m would be hundreds of megabytes). All in Web Mercator
(EPSG:3857) so a picture lands where it belongs when MapLibre stretches it between its corners.
Output: web/public/city-packs/jharkhand/landsat/{state|<area>}_<year>.jpg and landsat.json.
"""
from __future__ import annotations

import json
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / ".ee-tools"))
import ee  # noqa: E402
import os

SLUG = os.environ.get("VG_STATE", "jharkhand")  # another state: VG_STATE=odisha

PROJECT = "auto-poster-503714"
ROOT = Path(__file__).resolve().parents[3]
PACK = ROOT / "web" / "public" / "city-packs" / SLUG
OUT = PACK / "landsat"
PERIODS = [(y, y) for y in (2000, 2005, 2010, 2015, 2020, 2025)]  # one dry season each
key_of = lambda p: str(p[0])  # noqa: E731
LC = json.loads((PACK / "landcover_2021.json").read_text())["coordinates"]
STATE = [LC[0][0], LC[2][1], LC[1][0], LC[0][1]]  # west, south, east, north
# the whole state at 100 m, in a 3 x 3 grid of pieces (a quarter was too much for Earth Engine's memory in the years with the most scenes)
BASE = {}
for _r in range(3):
    for _c in range(3):
        BASE[f"state_r{_r}c{_c}"] = [
            round(STATE[0] + (STATE[2] - STATE[0]) * _c / 3, 5), round(STATE[3] - (STATE[3] - STATE[1]) * (_r + 1) / 3, 5),
            round(STATE[0] + (STATE[2] - STATE[0]) * (_c + 1) / 3, 5), round(STATE[3] - (STATE[3] - STATE[1]) * _r / 3, 5),
        ]
# 30 m close-ups: where mines are (the satellite outlines and the GEM trackers cluster here)
AREAS = {
    "saranda": ("Saranda iron ore belt (West Singhbhum)", [85.05, 21.95, 85.65, 22.40]),
    "jharia": ("Jharia and Dhanbad coalfield", [86.05, 23.55, 86.60, 23.95]),
    # one wide window of the coal belt was too much for Earth Engine to blend ("User memory limit exceeded"), so it is two
    "karanpura": ("Karanpura and Hazaribagh coalfields", [84.95, 23.45, 85.45, 24.00]),
    "bokaro": ("Ramgarh and Bokaro coalfields", [85.45, 23.45, 85.95, 24.00]),
    "rajmahal": ("Rajmahal hills (Godda and Sahibganj)", [87.20, 24.40, 87.75, 24.95]),
}


def mask(img):
    qa = img.select("QA_PIXEL")
    ok = qa.bitwiseAnd(1 << 1).eq(0).And(qa.bitwiseAnd(1 << 2).eq(0)).And(qa.bitwiseAnd(1 << 3).eq(0)).And(qa.bitwiseAnd(1 << 4).eq(0))  # dilated cloud, cirrus, cloud, shadow
    return img.updateMask(ok)


def rgb(img, old: bool):
    bands = ["SR_B3", "SR_B2", "SR_B1"] if old else ["SR_B4", "SR_B3", "SR_B2"]
    return mask(img).select(bands, ["r", "g", "b"]).multiply(0.0000275).add(-0.2)


MAX_CLOUD = {"state": None, "area": 30}  # close-ups skip scenes with more cloud than this (percent), to keep Earth Engine within its memory; never by picking scenes


def season(year: int, region, max_cloud: int | None):
    start, end = f"{year - 1}-11-01", f"{year}-04-01"
    parts = []
    for coll, old in (("LANDSAT/LT05/C02/T1_L2", True), ("LANDSAT/LE07/C02/T1_L2", True), ("LANDSAT/LC08/C02/T1_L2", False), ("LANDSAT/LC09/C02/T1_L2", False)):
        c = ee.ImageCollection(coll).filterBounds(region).filterDate(start, end)
        if max_cloud is not None:
            c = c.filter(ee.Filter.lt("CLOUD_COVER", max_cloud))
        parts.append(c.map(lambda i, o=old: rgb(i, o)))
    merged = parts[0].merge(parts[1]).merge(parts[2]).merge(parts[3])
    return merged.median(), merged.size()


def composite(period: tuple[int, int], region, max_cloud: int | None):
    """The median picture of the period's dry season(s) (one season for each period at present)."""
    seasons = [season(y, region, max_cloud) for y in range(period[0], period[1] + 1)]
    return ee.ImageCollection([m for m, _ in seasons]).median(), ee.List([n for _, n in seasons]).reduce(ee.Reducer.sum())


def fetch(period: tuple[int, int], name: str, bbox, scale_m: float) -> tuple[int, int]:
    import math
    key = key_of(period)
    mx = lambda lon: lon * 20037508.34 / 180  # noqa: E731
    my = lambda lat: math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) * 6378137  # noqa: E731
    w, s, e, nn = bbox
    width = round((mx(e) - mx(w)) / scale_m)
    height = round((my(nn) - my(s)) / scale_m)
    if (OUT / f"{name}_{key}.jpg").exists() and "--force" not in sys.argv:
        print(f"{name} {key}: already built, skipped", flush=True)
        return width, height
    region = ee.Geometry.Rectangle(bbox)
    img, n = composite(period, region, MAX_CLOUD['state' if name.startswith('state') else 'area'])
    vis = img.visualize(min=0.02, max=0.28, gamma=1.3)
    for attempt in range(4):
        try:
            url = vis.getThumbURL({"region": region, "dimensions": f"{width}x{height}", "format": "jpg", "crs": "EPSG:3857"})
            data = urllib.request.urlopen(url, timeout=300).read()
            break
        except Exception as ex:  # noqa: BLE001  (Earth Engine and network errors vary; retry a few times)
            print(f"   retry {attempt + 1} for {name} {key}: {str(ex)[:120]}", flush=True)
            time.sleep(5 * (attempt + 1))
    else:
        raise SystemExit(f"could not fetch {name} {key}")
    raw = OUT / f"{name}_{key}.raw.jpg"
    raw.write_bytes(data)
    # Earth Engine's JPEG is large; macOS `sips` re-saves it at quality 65, which looks the same and is about 40% smaller
    subprocess.run(["sips", "-s", "format", "jpeg", "-s", "formatOptions", "65", str(raw), "--out", str(OUT / f"{name}_{key}.jpg")], check=True, capture_output=True)
    raw.unlink()
    data = (OUT / f"{name}_{key}.jpg").read_bytes()
    print(f"{name} {key}: {width}x{height}, {len(data) // 1024} KB, scenes {n.getInfo()}", flush=True)
    return width, height


def main() -> None:
    ee.Initialize(project=PROJECT)
    OUT.mkdir(parents=True, exist_ok=True)
    asked = [a for a in sys.argv[1:] if a.isdigit()]
    periods = [p for p in PERIODS if key_of(p) in asked] if asked else PERIODS
    meta_path = PACK / "landsat.json"
    for period in periods:
        sizes: dict[str, list[int]] = {}
        for part, bbox in BASE.items():
            sizes[part] = list(fetch(period, part, bbox, 100))
        for area, (_, bbox) in AREAS.items():
            sizes[area] = list(fetch(period, area, bbox, 30))
        # written after every period, so a stopped run still leaves a usable set
        old = json.loads(meta_path.read_text()) if meta_path.exists() else {}
        done = {p["key"]: p for p in old.get("periods", [])}
        done[key_of(period)] = {"key": key_of(period), "label": str(period[0])}
        meta = {
            "periods": [done[k] for k in sorted(done)],
            "base": [{"name": k, "bbox": v, "size": sizes[k]} for k, v in BASE.items()],
            "areas": {k: {"label": v[0], "bbox": v[1], "size": sizes[k]} for k, v in AREAS.items()},
            "source": "USGS Landsat Collection 2 Level-2 surface reflectance (Landsat 5, 7, 8, 9; public domain), one dry-season median (1 Nov to 31 Mar) per year, via Google Earth Engine",
        }
        meta_path.write_text(json.dumps(meta, indent=1))
    print("done; total", sum(p.stat().st_size for p in OUT.glob("*.jpg")) // 1024, "KB")


if __name__ == "__main__":
    main()
