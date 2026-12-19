"""Tree cover loss of Jharkhand by year, 2001 to 2025, as a time-lapse picture and yearly figures.

Run:  ingest/.venv/bin/python -I ingest/scripts/jharkhand/forest_time.py

Source: Hansen, M.C., Potapov, P.V., Moore, R., et al. (2013), "High-resolution global maps of 21st-century forest cover change", Science
342, 850-853, updated yearly (University of Maryland, Google, USGS, NASA; Global Forest Watch), data version GFC-2025-v1.13, 30 m, CC BY 4.0:
  Hansen_GFC-2025-v1.13_lossyear_30N_080E.tif   (year of loss, 1 = 2001 ... 25 = 2025, 0 = none)
  Hansen_GFC-2025-v1.13_treecover2000_30N_080E.tif   (percent canopy closure in 2000)
Downloaded 9 Nov 2026 from storage.googleapis.com/earthenginepartners-hansen/GFC-2025-v1.13/ to data/jharkhand/sources/hansen/ (git-ignored).

What it is: "loss" is a stand-replacement disturbance of tree cover (a tree canopy of at least 10% in 2000 that was cleared or burnt to under
the threshold), whatever the cause: felling, mining, fire, plantation harvest, storms. It is not deforestation as such, trees that regrow are
not netted off, and gains are not here. Tree cover includes plantations and trees on farms. Only pixels with 10% or more canopy in 2000 count:
that is the FAO and India forest definition, and it suits Jharkhand, whose dry forests are mostly under the usual Global Forest Watch cut of 30%
(checked 9 Nov 2026: 30% keeps only about 7% of the state as forest, 10% about a quarter, against 29.8% forest cover in the Forest Survey of India 2023).

Picture (forest_time.zbin, gzip; the odd extension keeps servers from adding Content-Encoding): the state in 3 x 3 blocks of 30 m pixels (about 90 m), one byte each, rows north to south and columns west to east
in equal steps of latitude and longitude, frame in forest_time.json. Byte 0 = no forest in 2000; 1 = forest in 2000 and no loss; 2 to 26 =
year of loss 2001 to 2025 (byte = year - 1999). A block is "forest" when at least 4 of its 9 pixels had 10% canopy or more in 2000; it is
"lost" when at least 2 of its 9 pixels were lost (the year is the middle one of the lost pixels' years). So lone single-pixel losses
do not show in the picture, but they do count in the yearly figures.
Coarse copy (forest_coarse.zbin): 26 layers of 775 x 563 bytes for zoomed-out views (see the code: share of forest in 2000, then the cumulative share lost
by the end of each year, stored as round(255 * sqrt(share))).
Yearly figures (forest_time.json): square kilometres lost per year and forest area in 2000, for the state and for each district, counted on the
30 m pixels (each pixel area from its latitude); districts as in districts.geojson (approximate outlines, see their note).
"""
from __future__ import annotations

import gzip
import json
from pathlib import Path

import numpy as np
import rasterio
from rasterio import features
from rasterio.transform import from_origin
from rasterio.windows import Window
from shapely.geometry import shape
import os

SLUG = os.environ.get("VG_STATE", "jharkhand")  # another state: VG_STATE=odisha

ROOT = Path(__file__).resolve().parents[3]
SRC = ROOT / "data" / SLUG / "sources" / "hansen"
PACK = ROOT / "web" / "public" / "city-packs" / SLUG
LOSS = SRC / "Hansen_GFC-2025-v1.13_lossyear_30N_080E.tif"
COVER = SRC / "Hansen_GFC-2025-v1.13_treecover2000_30N_080E.tif"
PX = 0.00025  # degrees per 30 m pixel
TILE_W, TILE_N = 80.0, 30.0
if SLUG == "odisha":  # across the 20th parallel: the two tiles are joined first (odisha_rasters.py)
    TILE_W, TILE_N = 81.0, 23.0
    LOSS, COVER = SRC / "lossyear_odisha.tif", SRC / "treecover2000_odisha.tif"
B = 3  # pixels per block side
YEAR0 = 2001
NYEARS = 25
CANOPY = 10  # percent: the FAO and India forest definition (canopy of 10% or more); Jharkhand's dry forests are mostly under 30%
STRIP = 1500  # rows per strip, a multiple of B


def main() -> None:
    lc = json.loads((PACK / "landcover_2021.json").read_text())["coordinates"]
    W, N, E, S = lc[0][0], lc[0][1], lc[1][0], lc[2][1]  # the state's frame, as for the other pictures
    col0 = int((W - TILE_W) / PX)
    row0 = int((TILE_N - N) / PX)
    w = (int((E - TILE_W) / PX) - col0) // B * B
    h = (int((TILE_N - S) / PX) - row0) // B * B
    bw, bh = w // B, h // B
    west, north = TILE_W + col0 * PX, TILE_N - row0 * PX
    east, south = west + w * PX, north - h * PX
    print(f"grid {w} x {h} pixels -> {bw} x {bh} blocks; frame {west:.5f},{north:.5f} to {east:.5f},{south:.5f}")

    # which district each block is in (0 = outside the state)
    districts = json.loads((PACK / "districts.geojson").read_text())["features"]
    names = [f["properties"]["name"] for f in districts]
    transform = from_origin(west, north, PX * B, PX * B)
    did = features.rasterize([(shape(f["geometry"]), i + 1) for i, f in enumerate(districts)], out_shape=(bh, bw), transform=transform, fill=0, dtype="uint8")

    loss_area = np.zeros((len(names) + 1, NYEARS + 1))  # [district id, year index 1..25]
    forest_area = np.zeros(len(names) + 1)
    codes = np.zeros((bh, bw), dtype=np.uint8)

    with rasterio.open(LOSS) as dl, rasterio.open(COVER) as dc:
        for r in range(0, h, STRIP):
            hh = min(STRIP, h - r)
            win = Window(col0, row0 + r, w, hh)
            L = dl.read(1, window=win)
            T = dc.read(1, window=win)
            forest = T >= CANOPY
            lost = (L > 0) & forest
            lat = north - (r + np.arange(hh) + 0.5) * PX
            area_row = (PX * 111.32 * np.cos(np.radians(lat))) * (PX * 110.574)  # km2 of a pixel, by row
            # yearly figures on the 30 m pixels
            rows, cols = np.nonzero(lost)
            d = did[(r + rows) // B, cols // B].astype(np.int64)
            idx = d * (NYEARS + 1) + L[rows, cols]
            loss_area += np.bincount(idx, weights=area_row[rows], minlength=loss_area.size).reshape(loss_area.shape)
            # the picture in blocks
            Lb = np.where(lost, L, 0).reshape(hh // B, B, bw, B).transpose(0, 2, 1, 3).reshape(hh // B, bw, B * B)
            fb = forest.reshape(hh // B, B, bw, B).transpose(0, 2, 1, 3).reshape(hh // B, bw, B * B).sum(-1)
            k = (Lb > 0).sum(-1)
            srt = np.sort(Lb, axis=-1)
            mid = np.take_along_axis(srt, (B * B - k + (k - 1) // 2)[..., None].clip(0, B * B - 1), axis=-1)[..., 0]
            block = np.zeros((hh // B, bw), dtype=np.uint8)
            block[fb >= 4] = 1
            block[k >= 2] = (mid[k >= 2] + 1).astype(np.uint8)  # year code: 1 = 2001 -> byte 2
            codes[r // B:(r + hh) // B] = block
            fa = (np.repeat(area_row.reshape(-1, B).sum(1) / B, 1)[:, None] * fb)  # block forest pixels x mean pixel area of its rows
            forest_area += np.bincount(did[r // B:(r + hh) // B].ravel().astype(np.int64), weights=fa.ravel(), minlength=forest_area.size)
            print(f"  rows {r}-{r + hh} done", flush=True)
    codes[did == 0] = 0  # outside the state: nothing

    # A coarse copy for zoomed-out views, where single blocks are far smaller than a screen pixel: 8 x 8 blocks (about 660 m) per cell, 26 layers
    # of one byte: layer 0 the share of the cell that is forest in 2000, layer k (1 to 25) the share lost by the end of year 2000 + k.
    # A share s is stored as round(255 * sqrt(s)) so small shares keep detail.
    C = 8
    cw, ch = -(-bw // C), -(-bh // C)
    padded = np.zeros((ch * C, cw * C), dtype=np.uint8)
    padded[:bh, :bw] = codes
    cells = padded.reshape(ch, C, cw, C).transpose(0, 2, 1, 3).reshape(ch, cw, C * C)

    def pack(share: np.ndarray) -> np.ndarray:
        return np.rint(255 * np.sqrt(np.clip(share, 0, 1))).astype(np.uint8)

    coarse = np.zeros((NYEARS + 1, ch, cw), dtype=np.uint8)
    coarse[0] = pack((cells >= 1).sum(-1) / (C * C))
    for k in range(1, NYEARS + 1):
        coarse[k] = pack(((cells >= 2) & (cells <= k + 1)).sum(-1) / (C * C))  # byte k + 1 is year 2000 + k
    (PACK / "forest_coarse.zbin").write_bytes(gzip.compress(coarse.tobytes(), 9, mtime=0))

    (PACK / "forest_time.zbin").write_bytes(gzip.compress(codes.tobytes(), 9, mtime=0))
    state_loss = loss_area[1:].sum(0)[1:]
    doc = {
        "size": [bw, bh], "coarse": {"size": [cw, ch], "block": C, "layers": NYEARS + 1}, "frame": [west, north, east, south], "year0": YEAR0, "years": NYEARS, "canopy_pct": CANOPY, "block_px": B,
        "state": {"loss_km2": [round(float(v), 2) for v in state_loss], "forest2000_km2": round(float(forest_area[1:].sum()), 1)},
        "districts": {n: {"loss_km2": [round(float(v), 2) for v in loss_area[i + 1, 1:]], "forest2000_km2": round(float(forest_area[i + 1]), 1)} for i, n in enumerate(names)},
        "source": "Hansen et al. 2013, Science 342:850-853, Global Forest Watch data GFC-2025-v1.13, 30 m (CC BY 4.0); tree cover with 10% or more canopy in 2000",
    }
    (PACK / "forest_time.json").write_text(json.dumps(doc, separators=(",", ":")))
    size = (PACK / "forest_time.zbin").stat().st_size // 1024
    print(f"forest_time.zbin {bw}x{bh} ({size} KB); state: forest in 2000 {doc['state']['forest2000_km2']:.0f} km2, lost 2001-2025 {state_loss.sum():.0f} km2; "
          f"codes: forest {int((codes == 1).sum())}, lost {int((codes >= 2).sum())} blocks")


if __name__ == "__main__":
    main()
