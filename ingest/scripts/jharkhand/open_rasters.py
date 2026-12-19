"""Two open raster layers for the Jharkhand map, as coloured images on the same frame as the land-cover image.

Run:  ingest/.venv/bin/python -I ingest/scripts/jharkhand/open_rasters.py [water] [population]

1. Surface water over time: JRC Global Surface Water v1.4 (European Commission Joint Research Centre / Copernicus; Pekel et al.,
   Nature 2016), "occurrence": the share of 1984-2021 observations in which each 30 m pixel was water. Tile 80E_30N (80-90E,
   20-30N). Downsampled to about 90 m keeping the MAXIMUM of each 3 x 3 block, so thin rivers and small tanks stay visible.
2. Population: WorldPop 2020 "top-down" 1 km grid for India (University of Southampton), people per km2 estimated from the 2011
   Census and other inputs: a MODELLED estimate, not a count.

Licences deferred for the MVP (owner, 8 Nov 2026): re-check JRC and WorldPop terms before a public launch.
Outputs (web/public/city-packs/jharkhand/): surface_water.png, population.png and rasters.json (frame, legends, source text).
Raw downloads: data/jharkhand/sources/rasters/ (git-ignored).
"""
from __future__ import annotations

import json
import struct
import sys
import urllib.request
import zlib
from pathlib import Path

import numpy as np
import rasterio
from rasterio.windows import from_bounds
import os

SLUG = os.environ.get("VG_STATE", "jharkhand")  # another state: VG_STATE=odisha

ROOT = Path(__file__).resolve().parents[3]
RAW = ROOT / "data" / SLUG / "sources" / "rasters"
PACK = ROOT / "web" / "public" / "city-packs" / SLUG
# the frame of landcover_2021.png: the state's bounding box
LC = json.loads((PACK / "landcover_2021.json").read_text())["coordinates"]
W, N, E, S = LC[0][0], LC[0][1], LC[1][0], LC[2][1]
SOURCES = {
    "gsw": ("https://storage.googleapis.com/global-surface-water/downloads2021/occurrence/occurrence_80E_30Nv1_4_2021.tif", "gsw_occurrence_80E_30N.tif"),
    "gswm": ("https://storage.googleapis.com/global-surface-water/downloads2021/seasonality/seasonality_80E_30Nv1_4_2021.tif", "gsw_seasonality_2021_80E_30N.tif"),
    "pop": ("https://data.worldpop.org/GIS/Population/Global_2000_2020_1km/2020/IND/ind_ppp_2020_1km_Aggregated.tif", "worldpop_ind_2020_1km.tif"),
}


def fetch(key: str) -> Path:
    url, name = SOURCES[key]
    RAW.mkdir(parents=True, exist_ok=True)
    dest = RAW / name
    if not dest.exists():
        print("downloading", url, flush=True)
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "vayugati data build"}), timeout=600) as r, open(dest.with_suffix(".part"), "wb") as f:
            while chunk := r.read(1 << 20):
                f.write(chunk)
        dest.with_suffix(".part").rename(dest)
    return dest


def png(rgba: np.ndarray, path: Path) -> None:
    """Write an RGBA uint8 array as a PNG (no imaging library needed). When the image has 256 colours or fewer (these ramps do) it
    is written with a palette, which is about a third of the size and looks identical."""
    h, w, _ = rgba.shape

    def chunk(tag: bytes, data: bytes) -> bytes:
        c = struct.pack(">I", len(data)) + tag + data
        return c + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    packed = rgba.view(">u4").reshape(h, w) if rgba.flags["C_CONTIGUOUS"] else np.ascontiguousarray(rgba).view(">u4").reshape(h, w)
    colours, index = np.unique(packed, return_inverse=True)
    if len(colours) <= 256:
        idx = index.reshape(h, w).astype(np.uint8)
        pal = np.array([[(c >> 24) & 255, (c >> 16) & 255, (c >> 8) & 255, c & 255] for c in colours], dtype=np.uint8)
        raw = b"".join(b"\x00" + idx[y].tobytes() for y in range(h))
        extra = chunk(b"PLTE", pal[:, :3].tobytes()) + chunk(b"tRNS", pal[:, 3].tobytes())
        header = struct.pack(">IIBBBBB", w, h, 8, 3, 0, 0, 0)
    else:
        raw = b"".join(b"\x00" + rgba[y].tobytes() for y in range(h))
        extra = b""
        header = struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)
    path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + extra + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))


def ramp(t: np.ndarray, stops: list[tuple[float, tuple[int, int, int]]]) -> np.ndarray:
    xs = [s[0] for s in stops]
    return np.stack([np.interp(t, xs, [s[1][i] for s in stops]) for i in range(3)], axis=-1)


def merc_y(lat: np.ndarray | float) -> np.ndarray | float:
    """Web Mercator y (unit sphere) of a latitude in degrees."""
    return np.log(np.tan(np.pi / 4 + np.radians(lat) / 2))


def to_web_mercator(a: np.ndarray) -> np.ndarray:
    """Re-space the rows of an array that covers lat S..N in equal steps of latitude so the rows are equal steps of Web Mercator y.

    MapLibre stretches an image source between its corners linearly in Web Mercator, so an image made in plain latitude steps lands
    up to about 1.2 km off across this 3.4 degree frame (the middle shifts most). Nearest row, so no value is changed or blended."""
    h = a.shape[0]
    y_top, y_bot = merc_y(N), merc_y(S)
    ym = y_top - (np.arange(h) + 0.5) / h * (y_top - y_bot)
    lat = np.degrees(2 * np.arctan(np.exp(ym)) - np.pi / 2)
    src_row = np.clip(np.floor((N - lat) / (N - S) * h).astype(int), 0, h - 1)
    return a[src_row]


LO = 4  # the zoomed-out copy: 4 x 4 blocks (about 360 m), highest value of each block, so a thin river stays one visible pixel


def pool(a: np.ndarray, f: int = LO) -> np.ndarray:
    h, w = a.shape
    assert h % f == 0 and w % f == 0, "the frame must divide by the pooling factor"
    return a.reshape(h // f, f, w // f, f).max(axis=(1, 3))


# pixels per side of one drawn block: 90 m for Jharkhand; a wider state is drawn at 120 m so the picture stays loadable
F = 3 if SLUG == "jharkhand" else 4


def two_tiles(kind: str) -> np.ndarray:
    """The state's 30 m pixels of a JRC product for a state that lies across the 20th parallel (two tiles, already downloaded)."""
    from rasterio.merge import merge

    paths = [RAW / f"gsw_{kind}_80E_{t}.tif" for t in ("30N", "20N")]
    a = merge(paths, bounds=(W, S, E, N), res=0.00025)[0][0]
    # a coastal state: the sea inside the frame is left blank, so the pictures show the state's own water
    from rasterio.features import geometry_mask
    from rasterio.transform import from_origin

    state = json.loads((PACK / "state.geojson").read_text())["features"][0]["geometry"]
    a[geometry_mask([state], a.shape, from_origin(W, N, 0.00025, 0.00025))] = 0
    return a


def water() -> dict:
    if SLUG == "jharkhand":
        src = fetch("gsw")
        with rasterio.open(src) as r:
            win = from_bounds(W, S, E, N, r.transform)
            full = r.read(1, window=win.round_offsets().round_lengths())  # 30 m, uint8 (about 180 MB)
    else:
        full = two_tiles("occurrence")
    h, w = full.shape[0] // F // LO * LO, full.shape[1] // F // LO * LO
    # maximum of each block, so thin rivers and small tanks are not lost
    occ = full[: h * F, : w * F].reshape(h, F, w, F).max(axis=(1, 3)).astype(np.float32)
    del full
    # 0 = never water, 255 = no data
    occ[occ == 255] = 0
    occ = to_web_mercator(occ)
    def colour(o: np.ndarray) -> np.ndarray:
        t = np.clip(o / 100.0, 0, 1)
        rgb = ramp(t, [(0.0, (190, 225, 250)), (0.25, (110, 180, 235)), (0.6, (40, 120, 210)), (1.0, (8, 48, 130))])
        alpha = np.where(o >= 1, np.clip(120 + 135 * t, 0, 255), 0)
        return np.dstack([rgb, alpha]).astype(np.uint8)

    png(colour(occ), PACK / "surface_water.png")
    lo = pool(occ)
    png(colour(lo), PACK / "surface_water_lo.png")
    share = float((occ >= 1).mean() * 100)
    print(f"surface_water.png {w}x{h}, water seen at least once on {share:.1f}% of the area")
    return {
        "image": "surface_water.png", "size": [w, h], "image_lo": "surface_water_lo.png", "size_lo": [lo.shape[1], lo.shape[0]],
        "legend": [{"label": "Rarely water (flooded now and then)", "color": "#6EB4EB"}, {"label": "Often water", "color": "#2878D2"},
                   {"label": "Almost always water (lake, reservoir, wide river)", "color": "#083082"}],
        "source": f"JRC Global Surface Water v1.4 (European Commission JRC / Copernicus), 1984-2021 occurrence, 30 m, shown at about {F * 30} m",
    }


def population() -> dict:
    src = fetch("pop")
    with rasterio.open(src) as r:
        win = from_bounds(W, S, E, N, r.transform)
        a = r.read(1, window=win, boundless=True, fill_value=-99999).astype(np.float32)
        nodata = r.nodata
    a[(a < 0) | (a == nodata)] = 0
    total = float(a.sum())  # before the rows are re-spaced (that repeats and skips rows)
    a = to_web_mercator(a)
    h, w = a.shape
    t = np.clip(np.sqrt(a / 2500.0), 0, 1)  # people per km2, square-root scale up to 2,500: separates the rural range (100 to 600)
    rgb = ramp(t, [(0.0, (255, 245, 200)), (0.2, (252, 210, 120)), (0.4, (240, 150, 70)), (0.63, (210, 85, 50)), (0.8, (170, 40, 50)), (1.0, (100, 15, 70))])
    alpha = np.where(a >= 1, 215, 0)
    png(np.dstack([rgb, alpha]).astype(np.uint8), PACK / "population.png")
    print(f"population.png {w}x{h}, total {total / 1e6:.1f} million (window), max {a.max():.0f} per pixel")
    return {
        "image": "population.png", "size": [w, h],
        "legend": [{"label": "Sparse (about 100 per km2)", "color": "#FCD278"}, {"label": "Moderate (about 400)", "color": "#F09646"},
                   {"label": "Dense (about 1,000)", "color": "#D25532"}, {"label": "Very dense (2,500 and more)", "color": "#640F46"}],
        "source": "WorldPop 2020 1 km population grid for India (University of Southampton): a modelled estimate of people per km2",
        "windowTotalMillion": round(total / 1e6, 1),
    }


def main() -> None:
    which = [a for a in sys.argv[1:] if a in ("water", "population")] or ["water", "population"]
    meta = {"coordinates": [[W, N], [E, N], [E, S], [W, S]]}
    if "water" in which:
        meta["surface_water"] = water()
    if "population" in which:
        meta["population"] = population()
    old = PACK / "rasters.json"
    if old.exists():
        prev = json.loads(old.read_text())
        for k, v in prev.items():  # keep every entry this run did not rebuild (night lights and the water change pictures have their own scripts)
            if k not in meta:
                meta[k] = v
    old.write_text(json.dumps(meta, indent=1))


if __name__ == "__main__":
    main()
