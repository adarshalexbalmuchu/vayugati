"""Night lights of Jharkhand from NASA Black Marble, annual composite 2025 (VNP46A4), as a map picture.

Run:  PYTHONPATH=<folder with h5py> ingest/.venv/bin/python -I ingest/scripts/jharkhand/night_lights.py
(h5py is not in requirements.txt: install it into a scratch folder with `pip install --target <folder> h5py`.)

Source: NASA Black Marble VNP46A4 v2.0 (VIIRS/NPP Lunar BRDF-Adjusted Nighttime Lights, yearly, 15 arc-second, about 460 m), granule
VNP46A4.A2025001.h26v06.002.2026077001239.h5, layer AllAngle_Composite_Snow_Free: night-time radiance in nW/(cm2 sr), corrected for the
moon and the viewing angle and composited over the year. Downloaded by hand from LAADS DAAC (Earthdata login) to
data/jharkhand/sources/nightlights/ (git-ignored). NASA data may be used for any purpose with credit.

What it shows: lights seen at night, not industry or pollution: gas flares, fires, lit mines and towns all glow. NO threshold of ours is applied (the product's
own filtering is used as published; 0 is dark) and the colour scale is linear over 0 to 60 nW/(cm2 sr), the display range of the Earth Engine catalog page of the other
night-lights product used here (VIIRS annual v2.1, ee_lights.py), so the two layers can be compared directly. (Until 10 Nov 2026 this layer used a cut-off of 0.3 and a
logarithmic scale up to 150, both our own choices; they made faint rural light look bright and the two layers look alike only by eye.) Rows are re-spaced to Web Mercator (MapLibre stretches an image linearly in
Mercator, so equal steps of latitude would land up to about 1 km off). Written as a palette PNG (98 levels).
Output: web/public/city-packs/jharkhand/night_lights_2025.png and the `night_lights` entry of rasters.json.
"""
from __future__ import annotations

import json
import struct
import zlib
from pathlib import Path

import h5py
import numpy as np

ROOT = Path(__file__).resolve().parents[3]
SRC = ROOT / "data" / "jharkhand" / "sources" / "nightlights" / "VNP46A4_2025_h26v06.h5"
PACK = ROOT / "web" / "public" / "city-packs" / "jharkhand"
LC = json.loads((PACK / "landcover_2021.json").read_text())["coordinates"]
W, N, E, S = LC[0][0], LC[0][1], LC[1][0], LC[2][1]  # the state's bounding box, as for the other pictures
D = 15 / 3600  # grid step in degrees
TILE_W, TILE_N = 80.0, 30.0  # tile h26v06 covers 80-90 E, 20-30 N
LEVELS = 98
CEIL = 60.0  # nW/(cm2 sr): the scale runs linearly from 0 to CEIL (the Earth Engine catalog's display range for VIIRS night lights)
RAMP = [(0.0, (9, 13, 28)), (0.25, (30, 40, 96)), (0.5, (170, 105, 45)), (0.75, (250, 195, 75)), (1.0, (255, 250, 228))]  # the colours are ours; ee_lights.py uses the same


def ramp(t: np.ndarray) -> np.ndarray:
    out = np.zeros(t.shape + (3,), dtype=np.float32)
    xs = [p for p, _ in RAMP]
    for c in range(3):
        out[..., c] = np.interp(t, xs, [col[c] for _, col in RAMP])
    return out.astype(np.uint8)


def png_palette(idx: np.ndarray, pal: np.ndarray, path: Path) -> None:
    h, w = idx.shape

    def chunk(tag: bytes, data: bytes) -> bytes:
        c = struct.pack(">I", len(data)) + tag + data
        return c + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    raw = b"".join(b"\x00" + idx[y].tobytes() for y in range(h))
    path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 3, 0, 0, 0))
                     + chunk(b"PLTE", pal.astype(np.uint8).tobytes()) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))


def merc_y(lat):
    return np.log(np.tan(np.pi / 4 + np.radians(lat) / 2))


def main() -> None:
    with h5py.File(SRC, "r") as f:
        g = f["HDFEOS/GRIDS/VIIRS_Grid_DNB_2d/Data Fields"]
        a = g["AllAngle_Composite_Snow_Free"][:].astype(np.float32)
    a = np.where(a < 0, 0, a)  # fill (-999.9) is water or no data: dark
    c0, c1 = int(round((W - TILE_W) / D)), int(round((E - TILE_W) / D))
    r0, r1 = int(round((TILE_N - N) / D)), int(round((TILE_N - S) / D))
    crop = a[r0:r1, c0:c1]
    west, east = TILE_W + c0 * D, TILE_W + c1 * D
    north, south = TILE_N - r0 * D, TILE_N - r1 * D
    h, w = crop.shape
    # Web Mercator row spacing (nearest row, no values blended)
    yt, yb = merc_y(north), merc_y(south)
    ym = yt - (np.arange(h) + 0.5) / h * (yt - yb)
    lat = np.degrees(2 * np.arctan(np.exp(ym)) - np.pi / 2)
    src_row = np.clip(np.floor((north - lat) / (north - south) * h).astype(int), 0, h - 1)
    crop = crop[src_row]
    t = np.clip(crop / CEIL, 0, 1)
    idx = np.rint(t * (LEVELS - 1)).astype(np.uint8)
    pal = ramp(np.linspace(0, 1, LEVELS))
    out = PACK / "night_lights_2025.png"
    png_palette(idx, pal, out)
    lit = float((crop >= 1.0).mean() * 100)
    print(f"night_lights_2025.png {w}x{h} ({out.stat().st_size // 1024} KB); brighter than 1 nW on {lit:.1f}% of the frame; max {float(crop.max()):.0f}")
    meta_path = PACK / "rasters.json"
    meta = json.loads(meta_path.read_text())
    meta["night_lights"] = {
        "image": "night_lights_2025.png", "size": [w, h],
        "coordinates": [[west, north], [east, north], [east, south], [west, south]],
        "legend": [{"label": "Dark", "color": "#1E2860"}, {"label": "Lit", "color": "#AA692D"}, {"label": "Bright", "color": "#FAC34B"}, {"label": "Very bright", "color": "#FFFAE4"}],
        "source": "NASA Black Marble VNP46A4 v2.0, annual composite 2025 (VIIRS), 15 arc-second, nW/(cm2 sr), linear scale 0 to 60",
    }
    meta_path.write_text(json.dumps(meta, indent=1))


if __name__ == "__main__":
    main()
