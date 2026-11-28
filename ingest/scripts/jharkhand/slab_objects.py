"""Buildings and trees for the 3D slab, one district at a time, cut into small squares that the page loads around the view (trial).

    PYTHONPATH=.ee-tools ingest/.venv/bin/python ingest/scripts/jharkhand/slab_objects.py Dhanbad

Reads, through Earth Engine:
  building outlines   Google Open Buildings v3 (outlines with confidence 0.7 or more)
  building heights    Google Open Buildings 2.5D Temporal, latest year (a computer estimate from Sentinel-2 pictures, not a survey)
  tree heights        Meta and WRI canopy height map, first version (a computer estimate from satellite pictures of various dates)
Writes web/public/air-scene/objects/<district>/ (one file a square, and index.json) and lists the district in objects/index.json.

Squares are 0.01 degrees (about 1.1 km), numbered by floor(lon * 100), floor(lat * 100). Only what is inside the district is stored.
Each building's height is the middle of the height pictures' values inside its outline; where they show none, it is stored as 0 and drawn
flat (no height is made up). Trees: a square is cut into TREE_COLS x TREE_ROWS cells of about 6 m; a cell where canopy 3 m or taller covers
40% or more gets the typical height of that canopy. The cells stand for canopy cover, not for individual trees.

File layout (gzipped; read by web/src/lib/airSceneSquares.ts), little-endian:
  "SQ01", uint32 number of buildings n
  n x uint16 height in decimetres
  n x uint8 number of outline points
  points x 2 x int16: lon, lat in millionths of a degree, each as the step from the point before (the first from the square's south-west corner)
  TREE_ROWS x TREE_COLS x uint8: canopy height in metres (0 = none), south row first
"""
from __future__ import annotations

import gzip
import io
import json
import math
import struct
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import numpy as np

PROJECT = "auto-poster-503714"
ROOT = Path(__file__).resolve().parents[3]
DISTRICTS = ROOT / "web" / "public" / "city-packs" / "jharkhand" / "districts.geojson"
OUT = ROOT / "web" / "public" / "air-scene" / "objects"
SQUARES_PER_DEG = 100
TREE_COLS, TREE_ROWS = 170, 180
PIXELS = 3          # height-picture pixels across one tree cell (about 2 m each)
CHUNK = 3           # squares across one request
PAD = 50            # extra pixels around a request, so a building on its edge gets all its height values
SOURCES = ["Buildings: Google Open Buildings v3 outlines and 2.5D Temporal heights (CC BY 4.0), estimates",
           "Trees: canopy height by Meta and World Resources Institute (CC BY 4.0), estimates"]


def encode_square(i: int, j: int, buildings: list[tuple[float, list[tuple[float, float]]]], trees: np.ndarray) -> bytes:
    """One square's file (see the layout above). buildings: (height m, [(lon, lat), ...]); trees: uint8 [TREE_ROWS, TREE_COLS], south first."""
    heights = np.array([min(65535, round(h * 10)) for h, _ in buildings], dtype="<u2")
    counts = np.array([len(ring) for _, ring in buildings], dtype="u1")
    origin = np.array([[i * 1_000_000 // SQUARES_PER_DEG, j * 1_000_000 // SQUARES_PER_DEG]], dtype="int64")
    points = np.array([p for _, ring in buildings for p in ring], dtype="float64").reshape(-1, 2)
    steps = np.diff(np.round(points * 1_000_000).astype("int64"), axis=0, prepend=origin)
    if steps.size and np.abs(steps).max() > 32767:
        raise ValueError(f"square {i}_{j}: a step between outline points does not fit")
    if trees.shape != (TREE_ROWS, TREE_COLS):
        raise ValueError(f"square {i}_{j}: tree cells are {trees.shape}")
    raw = b"".join([struct.pack("<4sI", b"SQ01", len(buildings)), heights.tobytes(), counts.tobytes(),
                    steps.astype("<i2").tobytes(), trees.astype("u1").tobytes()])
    return gzip.compress(raw, 9, mtime=0)


def tree_cells(canopy: np.ndarray, built: np.ndarray) -> np.ndarray:
    """Canopy and roof pictures [rows*PIXELS, cols*PIXELS] -> typical canopy height per cell in whole metres, 0 where under 40% is canopy."""
    rows, cols = canopy.shape[0] // PIXELS, canopy.shape[1] // PIXELS
    cut = lambda a: a.reshape(rows, PIXELS, cols, PIXELS).swapaxes(1, 2).reshape(rows, cols, PIXELS * PIXELS)
    height = cut(canopy).astype("float64")
    tall = (height >= 3) & ~cut(built)  # never through a roof
    covered = tall.sum(axis=2) >= 0.4 * PIXELS * PIXELS
    out = np.zeros((rows, cols), dtype="uint8")
    if covered.any():
        picked = np.where(tall[covered], height[covered], np.nan)
        out[covered] = np.clip(np.round(np.nanmedian(picked, axis=1)), 1, 255).astype("uint8")
    return out


def fetch(url: str) -> bytes:
    with urllib.request.urlopen(url, timeout=600) as r:
        return r.read()


def retry(what, tries: int = 4):
    for n in range(tries):
        try:
            return what()
        except Exception:  # Earth Engine and the network fail now and then
            if n == tries - 1:
                raise
            time.sleep(5 * (n + 1))


def pixels(ee, image, box: list[float], w: int, h: int) -> np.ndarray:
    """One band of an image as an array over the box (west, south, east, north), north row first."""
    west, south, east, north = box
    raw = ee.data.computePixels({
        "expression": image.unmask(0).toFloat().rename("v"),
        "fileFormat": "NPY",
        "grid": {"dimensions": {"width": w, "height": h}, "crsCode": "EPSG:4326",
                 "affineTransform": {"scaleX": (east - west) / w, "shearX": 0, "translateX": west, "shearY": 0, "scaleY": -(north - south) / h, "translateY": north}},
    })
    return np.load(io.BytesIO(raw))["v"]


def chunk_squares(ee, ci: int, cj: int, wanted: set[tuple[int, int]], district, latest, out: Path) -> dict[str, list[int]]:
    """Fetch one block of CHUNK x CHUNK squares and write the wanted ones. Returns square -> [buildings, tree cells]."""
    from rasterio.features import rasterize
    from rasterio.transform import from_bounds
    from shapely.geometry import box as rectangle, mapping, shape
    from shapely.prepared import prep

    d = 1 / SQUARES_PER_DEG
    west, south = ci * CHUNK * d, cj * CHUNK * d
    px, py = d / (TREE_COLS * PIXELS), d / (TREE_ROWS * PIXELS)
    w, h = CHUNK * TREE_COLS * PIXELS + 2 * PAD, CHUNK * TREE_ROWS * PIXELS + 2 * PAD
    box = [west - PAD * px, south - PAD * py, west + CHUNK * d + PAD * px, south + CHUNK * d + PAD * py]
    area = ee.Geometry.Rectangle(box, None, False)

    temporal = ee.ImageCollection("GOOGLE/Research/open-buildings-temporal/v1").filterBounds(area)
    heights = temporal.filter(ee.Filter.eq("system:time_start", latest)).mosaic()
    heights = heights.select("building_height").updateMask(heights.select("building_presence").gt(0.34))
    height_px = retry(lambda: pixels(ee, heights, box, w, h))
    canopy = ee.ImageCollection("projects/meta-forest-monitoring-okw37/assets/CanopyHeight").filterBounds(area).mosaic()
    canopy_px = retry(lambda: pixels(ee, canopy, box, w, h))
    outlines = (ee.FeatureCollection("GOOGLE/Research/open-buildings/v3/polygons").filterBounds(area)
                .filter(ee.Filter.gte("confidence", 0.7)).map(lambda f: f.select([])))
    count = retry(lambda: outlines.size().getInfo())
    found = json.loads(retry(lambda: fetch(outlines.getDownloadURL("geojson"))))["features"] if count else []
    if len(found) != count:
        raise RuntimeError(f"chunk {ci}_{cj}: {count} outlines expected, {len(found)} came")
    shapes = [g for g in (shape(f["geometry"]) for f in found) if g.geom_type == "Polygon"]

    transform = from_bounds(*box, w, h)
    if shapes:
        labels = rasterize([(mapping(g), i + 1) for i, g in enumerate(shapes)], out_shape=(h, w), transform=transform, dtype="int32")
    else:
        labels = np.zeros((h, w), dtype="int32")
    per: dict[int, list[float]] = {}
    at = (labels > 0) & (height_px > 0)
    for label, v in zip(labels[at].tolist(), height_px[at].tolist()):
        per.setdefault(label, []).append(v)

    inside = prep(district)
    in_square: dict[tuple[int, int], list] = {}
    for n, g in enumerate(shapes):
        p = g.representative_point()
        key = (math.floor(p.x * SQUARES_PER_DEG), math.floor(p.y * SQUARES_PER_DEG))
        if key not in wanted or not inside.contains(p):
            continue
        tolerance = 0.8 / 110574
        ring = g.simplify(tolerance).exterior.coords[:-1]
        while len(ring) > 255:
            tolerance *= 2
            ring = g.simplify(tolerance).exterior.coords[:-1]
        if len(ring) >= 3:
            height = float(np.median(per[n + 1])) if n + 1 in per else 0.0
            in_square.setdefault(key, []).append((height, [(x, y) for x, y, *_ in ring]))

    core = (slice(PAD, h - PAD), slice(PAD, w - PAD))
    cells = tree_cells(canopy_px[core], labels[core] > 0)[::-1]  # south row first
    done: dict[str, list[int]] = {}
    for i, j in wanted:
        col, row = (i - ci * CHUNK) * TREE_COLS, (j - cj * CHUNK) * TREE_ROWS
        trees = cells[row:row + TREE_ROWS, col:col + TREE_COLS].copy()
        square = rectangle(i * d, j * d, (i + 1) * d, (j + 1) * d)
        if not inside.contains(square):  # on the district's edge: clear the cells whose middle is outside
            mask = rasterize([(mapping(district), 1)], out_shape=(TREE_ROWS, TREE_COLS),
                             transform=from_bounds(i * d, j * d, (i + 1) * d, (j + 1) * d, TREE_COLS, TREE_ROWS), dtype="uint8")[::-1]
            trees[mask == 0] = 0
        buildings = in_square.get((i, j), [])
        planted = int((trees > 0).sum())
        if buildings or planted:
            (out / f"{i}_{j}.bin").write_bytes(encode_square(i, j, buildings, trees))
        done[f"{i}_{j}"] = [len(buildings), planted, sum(1 for h_, _ in buildings if h_ == 0)]
    return done


def main(name: str) -> None:
    import ee
    from shapely.geometry import box as rectangle, shape
    ee.Initialize(project=PROJECT)
    features = json.loads(DISTRICTS.read_text())["features"]
    found = [f for f in features if f["properties"]["name"].lower() == name.lower()]
    if not found:
        raise SystemExit(f"no district called {name}")
    district = shape(found[0]["geometry"]).buffer(0)
    slug = found[0]["properties"]["name"].lower().replace(" ", "-")
    out = OUT / slug
    out.mkdir(parents=True, exist_ok=True)

    d = 1 / SQUARES_PER_DEG
    west, south, east, north = district.bounds
    wanted: dict[tuple[int, int], set[tuple[int, int]]] = {}
    for i in range(math.floor(west / d), math.floor(east / d) + 1):
        for j in range(math.floor(south / d), math.floor(north / d) + 1):
            if district.intersects(rectangle(i * d, j * d, (i + 1) * d, (j + 1) * d)):
                wanted.setdefault((i // CHUNK, j // CHUNK), set()).add((i, j))
    temporal = ee.ImageCollection("GOOGLE/Research/open-buildings-temporal/v1").filterBounds(ee.Geometry.Rectangle([west, south, east, north], None, False))
    latest = temporal.aggregate_max("system:time_start").getInfo()
    year = ee.Date(latest).get("year").getInfo()

    progress_file = out / "progress.json"  # lets a stopped run carry on
    progress: dict[str, dict] = json.loads(progress_file.read_text()) if progress_file.exists() else {}
    todo = [c for c in wanted if f"{c[0]}_{c[1]}" not in progress]
    print(f"{name}: {sum(len(v) for v in wanted.values())} squares in {len(wanted)} blocks, {len(todo)} to fetch", flush=True)
    started, failed = time.time(), []
    with ThreadPoolExecutor(6) as pool:
        jobs = {pool.submit(chunk_squares, ee, ci, cj, wanted[(ci, cj)], district, latest, out): (ci, cj) for ci, cj in todo}
        for n, job in enumerate(as_completed(jobs), 1):
            ci, cj = jobs[job]
            try:
                progress[f"{ci}_{cj}"] = job.result()
                progress_file.write_text(json.dumps(progress))
            except Exception as e:
                failed.append(f"{ci}_{cj}")
                print(f"block {ci}_{cj} failed: {e}", flush=True)
            if n % 20 == 0 or n == len(todo):
                print(f"{n}/{len(todo)} blocks, {time.time() - started:.0f} s", flush=True)
    if failed:
        raise SystemExit(f"{len(failed)} blocks failed; run again to fetch only those")

    squares = {k: v for block in progress.values() for k, v in block.items() if v[0] or v[1]}
    index = {"name": slug, "year": year, "squaresPerDeg": SQUARES_PER_DEG, "treeCols": TREE_COLS, "treeRows": TREE_ROWS,
             "sources": SOURCES, "squares": sorted(squares)}
    (out / "index.json").write_text(json.dumps(index, separators=(",", ":")))
    listing = OUT / "index.json"
    areas = [a for a in (json.loads(listing.read_text()) if listing.exists() else []) if "squares" in a and a["name"] != slug]
    areas.append({"name": slug, "squares": f"{slug}/index.json", "bbox": [round(v, 5) for v in (west, south, east, north)]})
    listing.write_text(json.dumps(areas, indent=1))
    progress_file.unlink()
    total = sum(f.stat().st_size for f in out.iterdir())
    print(f"{name}: {len(squares)} squares, {sum(v[0] for v in squares.values())} buildings "
          f"({sum(v[2] for v in squares.values())} without a height), {sum(v[1] for v in squares.values())} tree cells, "
          f"{total / 1e6:.1f} MB, biggest file {max(f.stat().st_size for f in out.glob('*.bin')) // 1024} KB, {time.time() - started:.0f} s")


if __name__ == "__main__":
    main(sys.argv[1])
