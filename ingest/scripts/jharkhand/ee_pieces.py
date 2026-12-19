"""Shared part of the Earth Engine "pictures by year" scripts (ee_water.py, ee_lights.py, ee_built.py): cut the state into the nine pieces of the Landsat
frame (a 3 x 3 grid, Web Mercator), ask Earth Engine for one picture of each piece for each year, save them as PNG with transparency, and write the topic's
manifest (the years, the pieces with their corners, the source) that the compare view reads.

A topic script gives: a name (the manifest is web/public/city-packs/jharkhand/<name>.json and the pictures <name>/<piece>_<year>.png), the years, a function year -> an
Earth Engine image already coloured (3 or 4 bands, 8 bit, transparent where nothing is drawn), the ground size of a pixel in metres, a note per year and the source line.
A piece that already exists is skipped (`--force` rebuilds it). The manifest is rewritten after every year, so a stopped run still leaves a usable set.
"""
from __future__ import annotations

import json
import math
import sys
import time
import urllib.request
from pathlib import Path
from typing import Callable

sys.path.insert(0, str(Path(__file__).resolve().parent))
import ee_landsat as L  # noqa: E402  (its nine pieces, the state frame, the project and the saved login)

ee = L.ee
PACK = L.PACK
SLUG = L.SLUG


def _mx(lon: float) -> float:
    return lon * 20037508.34 / 180


def _my(lat: float) -> float:
    return math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) * 6378137


def fetch(name: str, year: int, piece: str, bbox, picture, scale_m: float) -> list[int]:
    out = PACK / name
    width, height = round((_mx(bbox[2]) - _mx(bbox[0])) / scale_m), round((_my(bbox[3]) - _my(bbox[1])) / scale_m)
    target = out / f"{piece}_{year}.png"
    if target.exists() and "--force" not in sys.argv:
        print(f"{piece} {year}: already built, skipped", flush=True)
        return [width, height]
    region = ee.Geometry.Rectangle(bbox)
    for attempt in range(4):
        try:
            url = picture(year).getThumbURL({"region": region, "dimensions": f"{width}x{height}", "format": "png", "crs": "EPSG:3857"})
            data = urllib.request.urlopen(url, timeout=300).read()
            break
        except Exception as ex:  # noqa: BLE001  (Earth Engine and network errors vary; retry a few times)
            print(f"   retry {attempt + 1} for {piece} {year}: {str(ex)[:120]}", flush=True)
            time.sleep(5 * (attempt + 1))
    else:
        raise SystemExit(f"could not fetch {piece} {year}")
    target.write_bytes(data)
    print(f"{piece} {year}: {width}x{height}, {len(data) // 1024} KB", flush=True)
    return [width, height]


def build(name: str, years: list[int], picture: Callable[[int], object], scale_m: float, source: str, notes: dict[int, str] | None = None, labels: dict[int, str] | None = None) -> None:
    ee.Initialize(project=L.PROJECT)
    (PACK / name).mkdir(parents=True, exist_ok=True)
    asked = [int(a) for a in sys.argv[1:] if a.isdigit()]
    todo = [y for y in years if y in asked] if asked else years
    meta_path = PACK / f"{name}.json"
    for year in todo:
        sizes = {piece: fetch(name, year, piece, bbox, picture, scale_m) for piece, bbox in L.BASE.items()}
        old = json.loads(meta_path.read_text()) if meta_path.exists() else {}
        done = {p["key"]: p for p in old.get("years", [])}
        done[str(year)] = {"key": str(year), "label": (labels or {}).get(year, str(year)), **({"note": notes[year]} if notes and year in notes else {})}
        meta = {
            "years": [done[k] for k in sorted(done)],
            "pieces": [{"name": k, "bbox": v, "size": sizes[k], "minzoom": 0} for k, v in L.BASE.items()],
            "ext": "png",
            "source": source,
        }
        meta_path.write_text(json.dumps(meta, indent=1))
    print("done; total", sum(p.stat().st_size for p in (PACK / name).glob("*.png")) // 1024, "KB", flush=True)
