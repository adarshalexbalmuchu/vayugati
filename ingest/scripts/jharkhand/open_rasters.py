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

ROOT = Path(__file__).resolve().parents[3]
RAW = ROOT / "data" / "jharkhand" / "sources" / "rasters"
PACK = ROOT / "web" / "public" / "city-packs" / "jharkhand"
# the frame of landcover_2021.png: the state's bounding box
LC = json.loads((PACK / "landcover_2021.json").read_text())["coordinates"]
W, N, E, S = LC[0][0], LC[0][1], LC[1][0], LC[2][1]
SOURCES = {
    "gsw": ("https://storage.googleapis.com/global-surface-water/downloads2021/occurrence/occurrence_80E_30Nv1_4_2021.tif", "gsw_occurrence_80E_30N.tif"),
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
    """Write an RGBA uint8 array as a PNG (no imaging library needed)."""
    h, w, _ = rgba.shape
    raw = b"".join(b"\x00" + rgba[y].tobytes() for y in range(h))

    def chunk(tag: bytes, data: bytes) -> bytes:
        c = struct.pack(">I", len(data)) + tag + data
        return c + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))


def ramp(t: np.ndarray, stops: list[tuple[float, tuple[int, int, int]]]) -> np.ndarray:
    xs = [s[0] for s in stops]
    return np.stack([np.interp(t, xs, [s[1][i] for s in stops]) for i in range(3)], axis=-1)


def water() -> dict:
    src = fetch("gsw")
    with rasterio.open(src) as r:
        win = from_bounds(W, S, E, N, r.transform)
        full = r.read(1, window=win.round_offsets().round_lengths())  # 30 m, uint8 (about 180 MB)
    h, w = full.shape[0] // 3, full.shape[1] // 3
    # maximum of each 3 x 3 block: 30 m to 90 m without losing thin rivers and small tanks
    occ = full[: h * 3, : w * 3].reshape(h, 3, w, 3).max(axis=(1, 3)).astype(np.float32)
    del full
    # 0 = never water, 255 = no data
    occ[occ == 255] = 0
    t = np.clip(occ / 100.0, 0, 1)
    rgb = ramp(t, [(0.0, (190, 225, 250)), (0.25, (110, 180, 235)), (0.6, (40, 120, 210)), (1.0, (8, 48, 130))])
    alpha = np.where(occ >= 1, np.clip(120 + 135 * t, 0, 255), 0)
    img = np.dstack([rgb, alpha]).astype(np.uint8)
    png(img, PACK / "surface_water.png")
    share = float((occ >= 1).mean() * 100)
    print(f"surface_water.png {w}x{h}, water seen at least once on {share:.1f}% of the area")
    return {
        "image": "surface_water.png", "size": [w, h],
        "legend": [{"label": "Rarely water (flooded now and then)", "color": "#6EB4EB"}, {"label": "Often water", "color": "#2878D2"},
                   {"label": "Almost always water (lake, reservoir, wide river)", "color": "#083082"}],
        "source": "JRC Global Surface Water v1.4 (European Commission JRC / Copernicus), 1984-2021 occurrence, 30 m, shown at about 90 m",
    }


def population() -> dict:
    src = fetch("pop")
    with rasterio.open(src) as r:
        win = from_bounds(W, S, E, N, r.transform)
        a = r.read(1, window=win, boundless=True, fill_value=-99999).astype(np.float32)
        nodata = r.nodata
    a[(a < 0) | (a == nodata)] = 0
    h, w = a.shape
    t = np.clip(np.sqrt(a / 2500.0), 0, 1)  # people per km2, square-root scale up to 2,500: separates the rural range (100 to 600)
    rgb = ramp(t, [(0.0, (255, 245, 200)), (0.2, (252, 210, 120)), (0.4, (240, 150, 70)), (0.63, (210, 85, 50)), (0.8, (170, 40, 50)), (1.0, (100, 15, 70))])
    alpha = np.where(a >= 1, 215, 0)
    png(np.dstack([rgb, alpha]).astype(np.uint8), PACK / "population.png")
    print(f"population.png {w}x{h}, total {a.sum() / 1e6:.1f} million (window), max {a.max():.0f} per pixel")
    return {
        "image": "population.png", "size": [w, h],
        "legend": [{"label": "Sparse (about 100 per km2)", "color": "#FCD278"}, {"label": "Moderate (about 400)", "color": "#F09646"},
                   {"label": "Dense (about 1,000)", "color": "#D25532"}, {"label": "Very dense (2,500 and more)", "color": "#640F46"}],
        "source": "WorldPop 2020 1 km population grid for India (University of Southampton): a modelled estimate of people per km2",
        "windowTotalMillion": round(float(a.sum() / 1e6), 1),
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
        for k in ("surface_water", "population"):
            if k not in meta and k in prev:
                meta[k] = prev[k]
    old.write_text(json.dumps(meta, indent=1))


if __name__ == "__main__":
    main()
