"""How steep the ground is, and which way it faces, over Jharkhand, from the FABDEM bare-earth elevation: two map pictures.

Run:  ingest/.venv/bin/python -I ingest/scripts/jharkhand/terrain_slope_aspect.py

Source: FABDEM V1-2 (University of Bristol, CC BY-NC-SA 4.0), the same elevation model as the 3D slab and the water-flow grids, 30 m,
the 25 one-degree tiles in data/jharkhand/sources/fabdem/. Averaged 3 x 3 to a 90 m grid (as hydrology.py does) before anything is
computed, so one cell is about 90 m and the slope is the slope over about 270 m, not over a single 30 m step (which is mostly model noise).

Method (the standard one, written down so it can be repeated and questioned):
- Slope and aspect from the 3 x 3 neighbourhood of each cell by Horn's method (Horn 1981, the one GDAL and ArcGIS use), with the east-west
  spacing of each row of cells in metres. Slope is the rise over the run in per cent (100 x tan of the angle), the unit of the FAO
  scheme below. Aspect is the compass direction the ground FACES, which is the direction the steepest descent points: water on a
  south-facing slope runs south.
- Steepness classes are the percent boundaries of FAO Guidelines for soil description (4th ed., 2006), Table 7: 0-0.2 flat, 0.2-0.5 level,
  0.5-1 nearly level, 1-2 very gently sloping, 2-5 gently sloping, 5-10 sloping, 10-15 strongly sloping, 15-30 moderately steep,
  30-60 steep, over 60 very steep. The first four are shown as ONE class (under 2 %): over a 90 m cell a 1 % slope is a 0.9 m drop, below
  what the elevation model can tell from its own error, so the finer classes would only draw noise. (FAO itself says the classes may
  need to be modified to fit the local terrain.)
- Aspect is given as the eight compass directions (45 degree sectors centred on N, NE, E ...), and is left out (transparent) where the
  slope is under 2 %: on near-level ground the direction a 90 m model gives is not reliable. On rough ground the direction of single 90 m cells
  flips from one cell to the next, which is noise at this scale and hides the hillsides, so each cell takes the COMMONEST direction in the
  ASPECT_WINDOW x ASPECT_WINDOW cells around it (about 630 m): the picture shows which way a hillside faces, not each bump.
- Drawn at about 180 m (the commonest class in each block of the 90 m grid), in Web Mercator rows like the other pictures, as palette PNGs.
Output: web/public/city-packs/jharkhand/terrain_slope.png, terrain_aspect.png and the `terrain_slope` and `terrain_aspect` entries
of rasters.json (frame, legends, source text). The numbers are an estimate from a model, not a survey.
"""
from __future__ import annotations

import json
import struct
import zlib
from pathlib import Path

import numpy as np
import os

SLUG = os.environ.get("VG_STATE", "jharkhand")  # another state: VG_STATE=odisha

ROOT = Path(__file__).resolve().parents[3]
FAB = ROOT / "data" / SLUG / "sources" / "fabdem"
PACK = ROOT / "web" / "public" / "city-packs" / SLUG

TILE_W, TILE_S, TILES = 83, 21, 5  # 5 x 5 one-degree tiles, 83-88 E and 21-26 N
STEP = 3 / 3600  # the 90 m grid: 3 arc-seconds, in degrees
M_PER_DEG_LAT = 110_950.0  # a degree of latitude near 23.5 N, in metres
M_PER_DEG_LON_EQ = 111_320.0
OUT_W, OUT_H = 3098, 2252  # about 180 m: half the size of the surface-water picture on the same frame
TILES_X = TILES_Y = TILES
if SLUG == "odisha":  # 81-88 E, 17-23 N (tiles that are all sea do not exist and are left as no data), at the same ground size
    TILE_W, TILE_S, TILES_X, TILES_Y = 81, 17, 7, 6
    OUT_W, OUT_H = 4062, 3378

# FAO (2006) Table 7 boundaries in per cent; the four classes under 2 % are combined (see above)
SLOPE_BREAKS = [2.0, 5.0, 10.0, 15.0, 30.0, 60.0]
SLOPE_CLASSES = [
    ("Under 2 % (flat to very gently sloping)", "#EFEBD8"),
    ("2 to 5 % (gently sloping)", "#E4D8A0"),
    ("5 to 10 % (sloping)", "#D9B85F"),
    ("10 to 15 % (strongly sloping)", "#C98A3E"),
    ("15 to 30 % (moderately steep)", "#A8572E"),
    ("30 to 60 % (steep)", "#7A2F23"),
    ("Over 60 % (very steep)", "#4A1620"),
]
FLAT_BELOW = SLOPE_BREAKS[0]  # per cent; aspect is not drawn below this
# the compass directions in order, warm for the faces that look towards the midday sun (south and west), cool for north
ASPECT_CLASSES = [
    ("North", "#3B6FB6"), ("North-east", "#4FA3A5"), ("East", "#7DB46C"), ("South-east", "#C9D45B"),
    ("South", "#E8B04B"), ("South-west", "#E07A3F"), ("West", "#C8553D"), ("North-west", "#8E5CA8"),
]
ASPECT_WINDOW = 7  # cells (about 630 m): the commonest direction in this window is the direction drawn
NONE = 255  # no class: ground too level for a direction, or no elevation


def slope_class(pct: np.ndarray) -> np.ndarray:
    """The steepness class (0 to 6) of slopes in per cent."""
    return np.digitize(pct, SLOPE_BREAKS).astype(np.uint8)


def aspect_index(az_deg: np.ndarray) -> np.ndarray:
    """The compass direction (0 North ... 7 North-west) of a bearing in degrees clockwise from north."""
    return (np.floor(((az_deg % 360.0) + 22.5) / 45.0).astype(np.int64) % 8).astype(np.uint8)


def horn(dem: np.ndarray, north_lat: float) -> tuple[np.ndarray, np.ndarray]:
    """Slope (per cent) and the bearing the ground faces (degrees clockwise from north) for every cell of a grid whose row 0 is at
    `north_lat` and whose cells are STEP degrees. The edge cells use their own value for the missing neighbours."""
    h, w = dem.shape
    p = np.pad(dem, 1, mode="edge")
    a, b, c = p[:-2, :-2], p[:-2, 1:-1], p[:-2, 2:]
    d, f = p[1:-1, :-2], p[1:-1, 2:]
    g, hh, i = p[2:, :-2], p[2:, 1:-1], p[2:, 2:]
    lat = north_lat - (np.arange(h) + 0.5) * STEP
    dx = (STEP * M_PER_DEG_LON_EQ * np.cos(np.radians(lat)))[:, None]  # metres between columns, per row
    dy = STEP * M_PER_DEG_LAT
    dz_east = ((c + 2 * f + i) - (a + 2 * d + g)) / (8 * dx)
    dz_north = ((a + 2 * b + c) - (g + 2 * hh + i)) / (8 * dy)  # rows run southwards
    slope = 100.0 * np.hypot(dz_east, dz_north)
    az = np.degrees(np.arctan2(-dz_east, -dz_north)) % 360.0  # downhill: the opposite of the gradient
    return slope.astype(np.float32), az.astype(np.float32)


def majority(cls: np.ndarray, nvalues: int, window: int) -> np.ndarray:
    """The commonest class in the window x window cells around each cell (NONE counts as a class; the lowest class wins a tie)."""
    from scipy.ndimage import uniform_filter

    best = np.zeros(cls.shape, np.float32)
    out = np.full(cls.shape, NONE, np.uint8)
    for v in list(range(nvalues)) + [NONE]:
        share = uniform_filter((cls == v).astype(np.float32), size=window, mode="nearest")
        better = share > best
        out = np.where(better, np.uint8(v), out)
        best = np.where(better, share, best)
    return out


def merc_y(lat):
    return np.log(np.tan(np.pi / 4 + np.radians(lat) / 2))


def png_palette(idx: np.ndarray, pal: list[tuple[int, int, int]], path: Path, transparent: int | None = None) -> None:
    """A palette PNG; the palette entry `transparent` (if any) is fully transparent."""
    h, w = idx.shape

    def chunk(tag: bytes, data: bytes) -> bytes:
        c = struct.pack(">I", len(data)) + tag + data
        return c + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    raw = b"".join(b"\x00" + idx[y].tobytes() for y in range(h))
    out = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 3, 0, 0, 0))
    out += chunk(b"PLTE", bytes(v for rgb in pal for v in rgb))
    if transparent is not None:
        out += chunk(b"tRNS", bytes(0 if k == transparent else 255 for k in range(len(pal))))
    out += chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")
    path.write_bytes(out)


def hex_rgb(h: str) -> tuple[int, int, int]:
    return int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16)


def load_dem(west: float, south: float, east: float, north: float) -> tuple[np.ndarray, float, float]:
    """The 90 m elevation grid (metres) covering the frame, as float32 with NaN for no data; returns it with the west and north edge."""
    import rasterio

    sums = np.zeros((TILES_Y * 1200, TILES_X * 1200), np.float32)
    count = np.zeros((TILES_Y * 1200, TILES_X * 1200), np.uint8)
    for ti in range(TILES_Y):  # latitude tiles, south to north
        for tj in range(TILES_X):
            path = FAB / f"N{TILE_S + ti:02d}E{TILE_W + tj:03d}_FABDEM_V1-2.tif"
            if SLUG != "jharkhand" and not path.exists():  # open sea: there is no tile
                continue
            with rasterio.open(path) as r:
                z = r.read(1)
            z = z[:3600, :3600].reshape(1200, 3, 1200, 3)
            ok = (z > -9000)
            s = np.where(ok, z, 0).sum(axis=(1, 3))
            k = ok.sum(axis=(1, 3))
            row0 = (TILES_Y - 1 - ti) * 1200
            col0 = tj * 1200
            sums[row0:row0 + 1200, col0:col0 + 1200] = s
            count[row0:row0 + 1200, col0:col0 + 1200] = k
    dem = np.where(count >= 5, sums / np.maximum(count, 1), np.nan).astype(np.float32)
    top = TILE_S + TILES_Y
    r0 = int((top - north) / STEP) - 1
    r1 = int((top - south) / STEP) + 2
    c0 = int((west - TILE_W) / STEP) - 1
    c1 = int((east - TILE_W) / STEP) + 2
    return dem[r0:r1, c0:c1], TILE_W + c0 * STEP, top - r0 * STEP


def mode_of(samples: list[np.ndarray], nvalues: int) -> np.ndarray:
    """The commonest value of the samples at each place (the first wins a tie); NONE counts as a value."""
    best = samples[0].copy()
    best_n = np.zeros(best.shape, np.uint8)
    for v in list(range(nvalues)) + [NONE]:
        n = sum((s == v).astype(np.uint8) for s in samples)
        better = n > best_n
        best = np.where(better, np.uint8(v), best)
        best_n = np.where(better, n, best_n)
    return best


def main() -> None:
    meta_path = PACK / "rasters.json"
    meta = json.loads(meta_path.read_text())
    (w_lon, n_lat), (e_lon, _), (_, s_lat) = meta["coordinates"][0], meta["coordinates"][1], meta["coordinates"][2]
    dem, west, north = load_dem(w_lon, s_lat, e_lon, n_lat)
    print("dem", dem.shape, "m", float(np.nanmin(dem)), float(np.nanmax(dem)), flush=True)
    filled = np.where(np.isnan(dem), np.nanmedian(dem), dem)
    slope, az = horn(filled, north)
    cls = slope_class(slope)
    asp = np.where(slope >= FLAT_BELOW, aspect_index(az), NONE).astype(np.uint8)
    nodata = np.isnan(dem)
    cls[nodata] = NONE
    asp[nodata] = NONE
    asp = majority(asp, len(ASPECT_CLASSES), ASPECT_WINDOW)
    del filled, slope, az

    # Web Mercator rows, so MapLibre's linear stretch of the picture lands every row where it belongs
    yt, yb = merc_y(n_lat), merc_y(s_lat)
    ym = yt - (np.arange(OUT_H) + 0.5) / OUT_H * (yt - yb)
    lat = np.degrees(2 * np.arctan(np.exp(ym)) - np.pi / 2)
    lon = w_lon + (np.arange(OUT_W) + 0.5) / OUT_W * (e_lon - w_lon)
    dlon = (e_lon - w_lon) / OUT_W / 4
    dlat = (n_lat - s_lat) / OUT_H / 4
    samples_c, samples_a = [], []
    for oy in (-1, 1):
        for ox in (-1, 1):
            row = np.clip(np.floor((north - (lat + oy * dlat)) / STEP).astype(int), 0, dem.shape[0] - 1)
            col = np.clip(np.floor(((lon + ox * dlon) - west) / STEP).astype(int), 0, dem.shape[1] - 1)
            samples_c.append(cls[np.ix_(row, col)])
            samples_a.append(asp[np.ix_(row, col)])
    out_c = mode_of(samples_c, len(SLOPE_CLASSES))
    out_a = mode_of(samples_a, len(ASPECT_CLASSES))

    # steepness: every class has a colour (the 255 of no elevation is a transparent entry at the end)
    pal_c = [hex_rgb(c) for _, c in SLOPE_CLASSES] + [(0, 0, 0)]
    idx_c = np.where(out_c == NONE, len(SLOPE_CLASSES), out_c).astype(np.uint8)
    png_palette(idx_c, pal_c, PACK / "terrain_slope.png", transparent=len(SLOPE_CLASSES))
    pal_a = [hex_rgb(c) for _, c in ASPECT_CLASSES] + [(0, 0, 0)]
    idx_a = np.where(out_a == NONE, len(ASPECT_CLASSES), out_a).astype(np.uint8)
    png_palette(idx_a, pal_a, PACK / "terrain_aspect.png", transparent=len(ASPECT_CLASSES))
    for name in ("terrain_slope.png", "terrain_aspect.png"):
        print(name, OUT_W, "x", OUT_H, (PACK / name).stat().st_size // 1024, "KB", flush=True)
    shares = np.bincount(idx_c.ravel(), minlength=len(SLOPE_CLASSES) + 1) / idx_c.size * 100
    print("steepness shares %:", [round(float(s), 1) for s in shares])
    sh = np.bincount(idx_a.ravel(), minlength=len(ASPECT_CLASSES) + 1) / idx_a.size * 100
    print("aspect shares %:", [round(float(s), 1) for s in sh])

    source = ("FABDEM V1-2 (University of Bristol, CC BY-NC-SA 4.0), 30 m averaged to 90 m; slope and aspect by Horn's method; "
              "steepness classes from FAO Guidelines for soil description (2006), Table 7; shown at about 180 m")
    meta["terrain_slope"] = {
        "image": "terrain_slope.png", "size": [OUT_W, OUT_H],
        "legend": [{"label": lab, "color": col} for lab, col in SLOPE_CLASSES],
        "breaks": SLOPE_BREAKS,
        "source": source,
    }
    meta["terrain_aspect"] = {
        "image": "terrain_aspect.png", "size": [OUT_W, OUT_H],
        "legend": [{"label": lab, "color": col} for lab, col in ASPECT_CLASSES],
        "flat_below": FLAT_BELOW,
        "source": source,
    }
    meta_path.write_text(json.dumps(meta, indent=1))


if __name__ == "__main__":
    main()
