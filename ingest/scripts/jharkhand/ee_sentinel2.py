"""Sharp Sentinel-2 true-colour pictures of single districts, for the "Air today" slab (dev preview).

Run:  PYTHONPATH=.ee-tools ingest/.venv/bin/python ingest/scripts/jharkhand/ee_sentinel2.py dhanbad [bokaro ...]   (`--force` rebuilds files that exist;
      `--side=2560 --grid=1` makes a lighter picture, `--index=index_b.json` writes the list to another file so two runs can go side by side)
(needs the saved Earth Engine login for project `auto-poster-503714`, the same one ee_landsat.py uses)

Source: Copernicus Sentinel-2 Level-2A surface reflectance (COPERNICUS/S2_SR_HARMONIZED), 10 m, free and open (ESA/Copernicus; the credit "Contains modified
Copernicus Sentinel data" is shown on the page), read through Google Earth Engine (non-commercial project, Community tier).
A picture is the median of the cloud-free pixels of the 2025 dry season (1 November 2024 to 31 March 2025), true colour (B4, B3, B2), stretched exactly like the
Landsat pictures (0.02 to 0.28, gamma 1.3: a display choice, the same for every picture). Cloud, cloud shadow and cirrus are removed per pixel with the product's
own scene classification (SCL classes 3, 8, 9, 10); scenes are never chosen by cloud cover, because that favours one satellite track and leaves holes (docs/EARTH_ENGINE_PLAN.md).

Each district is the same box as its height file in web/public/air-scene/districts/<slug>.json, cut into a 2 x 2 grid of pieces (a piece that Earth Engine cannot blend in memory is cut into four again) (Web Mercator, EPSG:3857, so a piece
lands where its corners say), about 14 m a pixel for a 55 km box: the page cannot use more than 4096 pixels across anyway, and a single request that size is over Earth
Engine's request limit.
Output: web/public/air-scene/sentinel2/<slug>_<row>_<col>[_<part>].jpg and index.json (kept out of the production build, like the rest of web/public/air-scene).
"""
from __future__ import annotations

import json
import math
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / ".ee-tools"))
import ee  # noqa: E402

PROJECT = "auto-poster-503714"
ROOT = Path(__file__).resolve().parents[3]
SCENE = ROOT / "web" / "public" / "air-scene"
OUT = SCENE / "sentinel2"
START, END = "2024-11-01", "2025-04-01"
MAX_SIDE = 4096
GRID = 2  # pieces per side
INDEX_NAME = "index.json"


def option(name: str, default: str) -> str:
    for a in sys.argv[1:]:
        if a.startswith(f"--{name}="):
            return a.split("=", 1)[1]
    return default


# --side=2560 --grid=1 gives a lighter picture (about 20 m a pixel for a 55 km box, one request); --index=index_b.json keeps a second run from overwriting the first's list
MAX_SIDE = int(option("side", str(MAX_SIDE)))
GRID = int(option("grid", str(GRID)))
INDEX_NAME = option("index", INDEX_NAME)


def mx(lon: float) -> float:
    return lon * 20037508.34 / 180


def my(lat: float) -> float:
    return math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) * 6378137


def lat_of(y: float) -> float:
    return math.degrees(2 * math.atan(math.exp(y / 6378137)) - math.pi / 2)


def lon_of(x: float) -> float:
    return x * 180 / 20037508.34


def pieces_for(slug: str, bbox: list[float]) -> tuple[list[dict], int, int]:
    """Cut bbox [west, south, east, north] into GRID x GRID pieces of equal pixel size in Web Mercator."""
    w, s, e, n = bbox
    across, up = mx(e) - mx(w), my(n) - my(s)
    scale = max(across, up) / MAX_SIDE  # metres a pixel
    pw = round(across / scale / GRID)
    ph = round(up / scale / GRID)
    out = []
    for r in range(GRID):
        for c in range(GRID):
            x0 = mx(w) + across * c / GRID
            x1 = mx(w) + across * (c + 1) / GRID
            y1 = my(n) - up * r / GRID
            y0 = my(n) - up * (r + 1) / GRID
            out.append({"name": f"{slug}_{r}_{c}", "bbox": [round(lon_of(x0), 6), round(lat_of(y0), 6), round(lon_of(x1), 6), round(lat_of(y1), 6)], "size": [pw, ph]})
    return out, pw * GRID, ph * GRID


def cloud_free(img):
    scl = img.select("SCL")
    ok = scl.neq(3).And(scl.neq(8)).And(scl.neq(9)).And(scl.neq(10))  # cloud shadow, cloud (medium, high), thin cirrus
    return img.updateMask(ok).select(["B4", "B3", "B2"], ["r", "g", "b"]).multiply(0.0001)


def split4(piece: dict) -> list[dict]:
    """A piece cut into four, for when Earth Engine cannot blend that many scenes in memory (the south-east of Dhanbad needed this)."""
    w, s, e, n = piece["bbox"]
    pw, ph = piece["size"][0] // 2, piece["size"][1] // 2
    xm, ym = (mx(w) + mx(e)) / 2, (my(s) + my(n)) / 2
    xs, ys = [mx(w), xm, mx(e)], [my(n), ym, my(s)]  # west to east, north to south
    out = []
    for i, (r, c) in enumerate([(0, 0), (0, 1), (1, 0), (1, 1)]):
        out.append({
            "name": f"{piece['name']}_{i}",
            "bbox": [round(lon_of(xs[c]), 6), round(lat_of(ys[r + 1]), 6), round(lon_of(xs[c + 1]), 6), round(lat_of(ys[r]), 6)],
            "size": [pw, ph],
        })
    return out


def fetch(piece: dict, depth: int = 0) -> list[dict]:
    """Build one piece; returns the pieces that now exist (the piece itself, or its four parts if it had to be split)."""
    target = OUT / f"{piece['name']}.jpg"
    if "--force" not in sys.argv:
        if target.exists():
            print(f"{target.name}: already built, skipped", flush=True)
            return [piece]
        parts = split4(piece)
        if all((OUT / f"{q['name']}.jpg").exists() for q in parts):
            print(f"{piece['name']}: built earlier as four parts, skipped", flush=True)
            return parts
    region = ee.Geometry.Rectangle(piece["bbox"])
    coll = ee.ImageCollection("COPERNICUS/S2_SR_HARMONIZED").filterBounds(region).filterDate(START, END).map(cloud_free)
    vis = coll.median().visualize(min=0.02, max=0.28, gamma=1.3)
    w, h = piece["size"]
    for attempt in range(4):
        try:
            url = vis.getThumbURL({"region": region, "dimensions": f"{w}x{h}", "format": "jpg", "crs": "EPSG:3857"})
            data = urllib.request.urlopen(url, timeout=420).read()
            break
        except urllib.error.HTTPError as ex:
            body = ex.read()[:300]
            if b"memory limit" in body and depth < 2:
                # retrying cannot help: cut the piece into four and build each (never by choosing scenes: docs/EARTH_ENGINE_PLAN.md)
                print(f"   {piece['name']}: Earth Engine ran out of memory, building it as four smaller pieces", flush=True)
                return [q for part in split4(piece) for q in fetch(part, depth + 1)]
            print(f"   retry {attempt + 1} for {target.name}: HTTP {ex.code} {body!r}", flush=True)
            time.sleep(8 * (attempt + 1))
        except Exception as ex:  # noqa: BLE001  (Earth Engine and network errors vary; retry a few times)
            print(f"   retry {attempt + 1} for {target.name}: {str(ex)[:160]}", flush=True)
            time.sleep(8 * (attempt + 1))
    else:
        raise SystemExit(f"could not fetch {target.name}")
    raw = OUT / f"{target.stem}.raw.jpg"
    raw.write_bytes(data)
    subprocess.run(["sips", "-s", "format", "jpeg", "-s", "formatOptions", "70", str(raw), "--out", str(target)], check=True, capture_output=True)
    raw.unlink()
    print(f"{target.name}: {w}x{h}, {target.stat().st_size // 1024} KB, scenes {coll.size().getInfo()}", flush=True)
    return [piece]


def main() -> None:
    slugs = [a for a in sys.argv[1:] if not a.startswith("--")]
    if not slugs:
        raise SystemExit("name at least one district slug, e.g. dhanbad")
    ee.Initialize(project=PROJECT)
    OUT.mkdir(parents=True, exist_ok=True)
    index_path = OUT / INDEX_NAME
    index = json.loads(index_path.read_text()) if index_path.exists() else {"year": 2025, "districts": {}}
    for slug in slugs:
        meta = json.loads((SCENE / "districts" / f"{slug}.json").read_text())
        box = [meta["west"], meta["south"], meta["east"], meta["north"]]
        pieces, tw, th = pieces_for(slug, box)
        print(f"{slug}: {tw}x{th} px in {len(pieces)} pieces", flush=True)
        built = [q for p in pieces for q in fetch(p)]
        total = sum((OUT / f"{q['name']}.jpg").stat().st_size for q in built)
        index["districts"][slug] = {"bbox": box, "pieces": [{"file": f"{q['name']}.jpg", "bbox": q["bbox"], "size": q["size"]} for q in built]}
        index.update({
            "season": f"{START} to {END}",
            "source": "Copernicus Sentinel-2 Level-2A surface reflectance (ESA, free and open), dry-season median, true colour, via Google Earth Engine",
        })
        index_path.write_text(json.dumps(index, indent=1))  # after every district, so a stopped run still leaves a usable set
        print(f"{slug}: done, {total // 1024} KB", flush=True)


if __name__ == "__main__":
    main()
