"""Elevation tiles for the flat map's Tilt and 3D views, hill shading, elevation colours and point heights.

    ingest/.venv/bin/python ingest/scripts/jharkhand/terrain_tiles.py            # build (needs the FABDEM files, see fabdem_fetch.py)
    ingest/.venv/bin/python ingest/scripts/jharkhand/terrain_tiles.py --check    # check what was built against the sources

Why: the free global tiles the map used (AWS Terrain Tiles) carry errors in and around Jharkhand, drawn as cones and holes (829 m and
-101 m beside the Damodar where the ground is about 260 m; compared 30 Nov 2026). These tiles are FABDEM V1-2 (University of Bristol,
bare earth, 30 m, data of 2011-2015, CC BY-NC-SA 4.0), the same model as the 3D slab.

What is built: Web Mercator tiles, zoom 5 to 12, that touch BOUNDS (the whole square of FABDEM files we hold, a little wider than the
state), Terrarium encoding, heights in steps of STEP metres, lossless WebP, in web/public/air-scene/terrain/ (git-ignored; published to
the public repository vayugati-slab-data). Beyond BOUNDS, where a tile reaches past our files, the AWS height is used, with isolated
errors removed (see `clean`). The web side is web/src/lib/terrainTiles.ts and must use the same BOUNDS and zooms.
Needs numpy, rasterio (with the WEBP driver) and scipy.
"""
from __future__ import annotations

import json
import math
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[3]
FABDEM = [ROOT / "data" / state / "sources" / "fabdem" for state in ("jharkhand", "odisha")]
CACHE = ROOT / "data" / "jharkhand" / "sources" / "aws_terrain"  # AWS tiles used outside the boxes; re-downloadable
OUT = ROOT / "web" / "public" / "air-scene" / "terrain"
BOXES = ((83.0, 21.0, 88.0, 26.0), (81.0, 17.0, 88.0, 23.0))  # west, south, east, north: around Jharkhand, around Odisha
BOUNDS = (81.0, 17.0, 88.0, 26.0)  # the rectangle that holds both, for the height grid
MIN_ZOOM, MAX_ZOOM = 5, 12
STEP = 0.5  # metres
SIZE = 256
AWS = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
R = 6378137.0
M = math.pi * R


def tile_range(z: int, bounds=BOUNDS) -> tuple[range, range]:
    """The columns and rows of the tiles that overlap the bounds (a tile that only touches an edge does not count)."""
    w, s, e, n = bounds
    col = lambda lon: (lon + 180) / 360 * 2 ** z
    row = lambda lat: (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * 2 ** z
    return range(math.floor(col(w)), math.ceil(col(e))), range(math.floor(row(n)), math.ceil(row(s)))


def tiles_at(z: int) -> list[tuple[int, int]]:
    """Every tile of a zoom level that overlaps one of the boxes."""
    found: set[tuple[int, int]] = set()
    for box in BOXES:
        xs, ys = tile_range(z, box)
        found |= {(x, y) for x in xs for y in ys}
    return sorted(found)


def built(z: int, x: int, y: int) -> bool:
    return MIN_ZOOM <= z <= MAX_ZOOM and (x, y) in tiles_at(z)


def in_boxes(lon: np.ndarray, lat: np.ndarray) -> np.ndarray:
    """Which pixels (row latitude, column longitude) lie in one of the boxes."""
    inside = np.zeros((lat.size, lon.size), bool)
    for w, s, e, n in BOXES:
        inside |= ((lat >= s) & (lat <= n))[:, None] & ((lon >= w) & (lon <= e))[None, :]
    return inside


def pixel_lonlat(z: int, x: int, y: int) -> tuple[np.ndarray, np.ndarray]:
    """Longitude of each pixel column and latitude of each pixel row (pixel centres)."""
    n = 2 ** z * SIZE
    px = x * SIZE + np.arange(SIZE) + 0.5
    py = y * SIZE + np.arange(SIZE) + 0.5
    return px / n * 360 - 180, np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * py / n))))


def encode(h: np.ndarray) -> np.ndarray:
    """Terrarium: height = R*256 + G + B/256 - 32768."""
    v = np.round(h / STEP) * STEP + 32768
    r = np.floor(v / 256)
    g = np.floor(v - r * 256)
    b = np.round((v - r * 256 - g) * 256)
    return np.stack([r, g, b]).astype(np.uint8)


def decode(rgb: np.ndarray) -> np.ndarray:
    r, g, b = rgb.astype(np.float32)
    return r * 256 + g + b / 256 - 32768


def read_image(data: bytes) -> np.ndarray:
    from rasterio.io import MemoryFile
    with MemoryFile(data) as mf, mf.open() as src:
        return src.read([1, 2, 3])


def write_image(path: Path, rgb: np.ndarray) -> None:
    from rasterio.io import MemoryFile
    with MemoryFile() as mf:
        with mf.open(driver="WEBP", width=SIZE, height=SIZE, count=3, dtype="uint8", LOSSLESS=True) as dst:
            dst.write(rgb)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(mf.read())


def clean(h: np.ndarray, limit: float = 150.0) -> np.ndarray:
    """AWS heights with isolated errors removed: a pixel more than `limit` from the middle value of its 31 x 31 surroundings takes that
    value. Only for ground outside BOUNDS, where we have nothing better."""
    from scipy.ndimage import median_filter
    middle = median_filter(h, size=31, mode="nearest")
    return np.where(np.abs(h - middle) > limit, middle, h)


def aws(z: int, x: int, y: int) -> np.ndarray:
    path = CACHE / f"{z}_{x}_{y}.png"
    if not path.exists():
        for attempt in range(5):
            try:
                with urllib.request.urlopen(AWS.format(z=z, x=x, y=y), timeout=60) as response:
                    data = response.read()
                break
            except OSError:
                if attempt == 4:
                    raise
                time.sleep(3 * (attempt + 1))
        CACHE.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    return clean(decode(read_image(path.read_bytes())))


class Fabdem:
    """The FABDEM files as one grid in longitude and latitude, sampled bilinearly."""

    def __init__(self):
        import rasterio
        files = sorted(f for folder in FABDEM for f in folder.glob("*_FABDEM_V1-2.tif"))
        if not files:
            raise SystemExit(f"no FABDEM files in {FABDEM}; run fabdem_fetch.py")
        w, s, e, n = BOUNDS
        with rasterio.open(files[0]) as first:
            self.dx, self.dy = first.transform.a, -first.transform.e
        self.west, self.north = w, n
        self.grid = np.full((round((n - s) / self.dy), round((e - w) / self.dx)), np.nan, np.float32)
        for f in files:
            with rasterio.open(f) as d:
                col = round((d.bounds.left - w) / self.dx)
                row = round((n - d.bounds.top) / self.dy)
                if not (0 <= col < self.grid.shape[1] and 0 <= row < self.grid.shape[0]):
                    continue
                data = d.read(1).astype(np.float32)
                data[data == d.nodata] = np.nan
                self.grid[row:row + data.shape[0], col:col + data.shape[1]] = data

    def sample(self, lon: np.ndarray, lat: np.ndarray) -> np.ndarray:
        """Heights at every (row latitude, column longitude); NaN outside BOUNDS or where FABDEM has no value."""
        rows, cols = self.grid.shape
        fx = (lon - self.west) / self.dx - 0.5
        fy = (self.north - lat) / self.dy - 0.5
        fx = np.clip(fx, 0, cols - 1)
        fy = np.clip(fy, 0, rows - 1)
        x0 = np.minimum(fx.astype(int), cols - 2)
        y0 = np.minimum(fy.astype(int), rows - 2)
        tx = (fx - x0)[None, :].astype(np.float32)
        ty = (fy - y0)[:, None].astype(np.float32)
        top = self.grid[np.ix_(y0, x0)] * (1 - tx) + self.grid[np.ix_(y0, x0 + 1)] * tx
        bottom = self.grid[np.ix_(y0 + 1, x0)] * (1 - tx) + self.grid[np.ix_(y0 + 1, x0 + 1)] * tx
        out = top * (1 - ty) + bottom * ty
        out[~in_boxes(lon, lat)] = np.nan
        return out


def half(h: np.ndarray) -> np.ndarray:
    return h.reshape(h.shape[0] // 2, 2, h.shape[1] // 2, 2).mean(axis=(1, 3))


def build() -> None:
    dem = Fabdem()
    level: dict[tuple[int, int], np.ndarray] = {}
    filled = 0
    todo = tiles_at(MAX_ZOOM)
    holes = {}
    for x, y in todo:
        h = dem.sample(*pixel_lonlat(MAX_ZOOM, x, y))
        if np.isnan(h).any():
            holes[(x, y)] = h
        else:
            level[(x, y)] = h
    print(f"zoom {MAX_ZOOM}: {len(todo)} tiles, {len(holes)} reach past our files", flush=True)
    with ThreadPoolExecutor(8) as pool:
        for (x, y), other in zip(holes, pool.map(lambda t: aws(MAX_ZOOM, *t), holes)):
            gap = np.isnan(holes[(x, y)])
            filled += int(gap.sum())
            level[(x, y)] = np.where(gap, np.maximum(other, 0), holes[(x, y)])  # no file: land outside, or open sea, drawn flat
    print(f"pixels taken from AWS (outside our files): {filled:,}", flush=True)

    count = 0
    for z in range(MAX_ZOOM, MIN_ZOOM - 1, -1):
        for (x, y), h in level.items():
            write_image(OUT / str(z) / str(x) / f"{y}.webp", encode(h))
        count += len(level)
        print(f"zoom {z}: {len(level)} tiles written", flush=True)
        if z == MIN_ZOOM:
            break
        up: dict[tuple[int, int], np.ndarray] = {}
        parents = tiles_at(z - 1)
        missing = [(2 * x + i, 2 * y + j) for x, y in parents for i in (0, 1) for j in (0, 1) if (2 * x + i, 2 * y + j) not in level]
        with ThreadPoolExecutor(8) as pool:
            outside = dict(zip(missing, pool.map(lambda t: np.maximum(aws(z, *t), 0), missing)))
        for x, y in parents:
            child = lambda i, j: level.get((2 * x + i, 2 * y + j), outside.get((2 * x + i, 2 * y + j)))
            up[(x, y)] = half(np.block([[child(0, 0), child(1, 0)], [child(0, 1), child(1, 1)]]))
        level = up

    (OUT / "index.json").write_text(json.dumps({"boxes": BOXES, "minzoom": MIN_ZOOM, "maxzoom": MAX_ZOOM, "step_m": STEP, "tiles": count,
                                                "source": "FABDEM V1-2, University of Bristol, CC BY-NC-SA 4.0; AWS Terrain Tiles outside the bounds"}))
    size = sum(p.stat().st_size for p in OUT.rglob("*.webp"))
    print(f"{count} tiles, {size / 1e6:.0f} MB, in {OUT}")


def check() -> None:
    """Read every tile back and compare it with the sources. Exits with an error if anything is off."""
    from scipy.ndimage import median_filter
    dem = Fabdem()
    problems: list[str] = []
    tiles = 0
    lowest, highest = math.inf, -math.inf
    worst = 0.0
    spikes = 0
    for z in range(MIN_ZOOM, MAX_ZOOM + 1):
        for x, y in tiles_at(z):
                path = OUT / str(z) / str(x) / f"{y}.webp"
                if not path.exists():
                    problems.append(f"missing {z}/{x}/{y}")
                    continue
                tiles += 1
                h = decode(read_image(path.read_bytes()))
                # heights are judged inside BOUNDS: the widest tiles reach the Himalaya and the sea floor of the Bay of Bengal
                lon, lat = pixel_lonlat(z, x, y)
                ours = in_boxes(lon, lat)
                if ours.any():
                    lowest, highest = min(lowest, float(h[ours].min())), max(highest, float(h[ours].max()))
                if z == MAX_ZOOM:
                    # at full detail every pixel inside our files must be the FABDEM height, to within the step
                    want = dem.sample(*pixel_lonlat(z, x, y))
                    inside = ~np.isnan(want)
                    if inside.any():
                        off = float(np.abs(h - want)[inside].max())
                        worst = max(worst, off)
                        if off > STEP:
                            problems.append(f"{z}/{x}/{y}: {off:.1f} m from FABDEM")
                    # and nothing may stand out from its surroundings the way the AWS errors did
                    odd = np.abs(h - median_filter(h, size=31, mode="nearest")) > 400
                    spikes += int(odd.sum())
    print(f"{tiles} tiles read; heights inside the bounds {lowest:.0f} to {highest:.0f} m")
    print(f"full detail against FABDEM: largest difference {worst:.2f} m")
    print(f"pixels more than 400 m from their surroundings: {spikes}")
    if lowest < -60 or highest > 1700:  # the deepest ground is an opencast pit in the Rajmahal coalfield
        problems.append(f"implausible heights: {lowest:.0f} to {highest:.0f} m")
    if spikes:
        problems.append(f"{spikes} pixels stand out from their surroundings")
    if problems:
        print("\n".join(problems[:20]))
        raise SystemExit(f"{len(problems)} problems")
    print("all checks passed")


if __name__ == "__main__":
    check() if "--check" in sys.argv else build()
