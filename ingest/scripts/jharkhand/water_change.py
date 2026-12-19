"""Permanent surface water of Jharkhand at the start of the satellite record and in 2021, as two pictures for a side-by-side comparison.

Run:  ingest/.venv/bin/python -I ingest/scripts/jharkhand/water_change.py

Source: JRC Global Surface Water v1.4, "transitions" product, tile 80E_30N (European Commission Joint Research Centre / Copernicus; Pekel et
al., Nature 540, 418-422, 2016), 30 m, which classifies each pixel by how its water state changed between the first and the last year of the
1984-2021 record (not water, seasonal water or permanent water at each end). Downloaded 10 Nov 2026 to data/jharkhand/sources/rasters/
gsw_transitions_80E_30N.tif (git-ignored). Licences are deferred for the MVP (re-check JRC terms before a public launch).

What is shown, and what is not. Only PERMANENT water. JRC itself warns that the early record has far fewer satellite looks, in India especially, so
a seasonal pond or a flooded field that "appears" is often just better observed; permanent water (a reservoir, a lake, a wide river, a mine pit lake) is
seen in most looks and is reliable at both ends. Checked 10 Nov 2026 against the National Register of Large Dams: dams built before 1984 show as
permanent at both ends (Tilaiya 6,939 px, Konar 13,108, Maithon 11,811 within 3 km) and with no new water, and every dam completed since 1992 that
could be tested shows new permanent water (Chandil 1992: 8,090 px, Kansjore 1996: 3,566, Dhansingtoli 2009: 1,443, Panchkhero 2014: 3,193,
Bhairwa 2016: 1,477). Transition classes (codes 1 to 10): 1 permanent, 2 new permanent, 3 lost permanent, 4 seasonal, 5 new seasonal, 6 lost
seasonal, 7 seasonal to permanent, 8 permanent to seasonal, 9 ephemeral permanent, 10 ephemeral seasonal.

Two pictures on the same 90 m grid as the other water pictures (a block counts when any of its 3 x 3 pixels is permanent, so thin rivers and small
tanks stay; its colour is that of the majority of its permanent pixels):
  start (classes 1, 3, 8 were permanent at the start): deep blue where still permanent now (1); orange where it is no longer water (3, lost); yellow where it
         is now only seasonal (8).
  end   (classes 1, 2, 7 are permanent in 2021):        deep blue where permanent at both ends (1); turquoise where it is new permanent water (2); mint where it was
         seasonal at the start and is permanent now (7).
The "start" is the first year of the record in each place, 1984 at the earliest, not the same year everywhere. No area figure is made from these.
Also water_places.geojson: the 10 cities and 30 largest towns of the Census 2011, for labels on both pictures.
Output: web/public/city-packs/jharkhand/water_start.png, water_end.png, water_places.geojson and the `water_change` entry of rasters.json.
"""
from __future__ import annotations

import importlib.util
import json
from pathlib import Path

import numpy as np
import rasterio
from rasterio.windows import from_bounds

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("open_rasters", HERE / "open_rasters.py")
orr = importlib.util.module_from_spec(spec)
spec.loader.exec_module(orr)  # frame constants, to_web_mercator and the PNG writer are shared with the other pictures

SRC = orr.RAW / "gsw_transitions_80E_30N.tif"
PACK = orr.PACK
BLUE, ORANGE, YELLOW, TURQ, MINT = (29, 78, 158, 235), (232, 119, 14, 235), (242, 194, 0, 235), (0, 184, 212, 235), (91, 214, 165, 235)


def blocks(mask: np.ndarray) -> np.ndarray:
    f = orr.F
    h, w = mask.shape[0] // f, mask.shape[1] // f
    return mask[: h * f, : w * f].reshape(h, f, w, f).sum(axis=(1, 3), dtype=np.uint16)


def main() -> None:
    if orr.SLUG == "jharkhand":
        with rasterio.open(SRC) as r:
            win = from_bounds(orr.W, orr.S, orr.E, orr.N, r.transform)
            a = r.read(1, window=win.round_offsets().round_lengths())
    else:
        a = orr.two_tiles("transitions")
    cnt = {k: blocks(a == k) for k in (1, 2, 3, 7, 8)}

    def paint(classes: tuple[int, ...], colours: tuple[tuple[int, int, int, int], ...]) -> np.ndarray:
        stack = np.stack([cnt[k] for k in classes])  # pixels of each class in each block
        out = np.zeros(stack.shape[1:] + (4,), dtype=np.uint8)
        best = stack.argmax(axis=0)  # a block takes the colour of the majority of its permanent pixels
        for n, col in enumerate(colours):
            out[(stack.sum(axis=0) > 0) & (best == n)] = col
        return out

    start = paint((1, 3, 8), (BLUE, ORANGE, YELLOW))
    end = paint((1, 2, 7), (BLUE, TURQ, MINT))
    h, w = start.shape[:2]
    orr.png(orr.to_web_mercator(start), PACK / "water_start.png")
    orr.png(orr.to_web_mercator(end), PACK / "water_end.png")
    ss, ee = (PACK / "water_start.png").stat().st_size // 1024, (PACK / "water_end.png").stat().st_size // 1024

    places = json.loads((PACK / "places.geojson").read_text())["features"]
    big = [f for f in places if f["properties"].get("kind") == "city"]
    towns = sorted((f for f in places if f["properties"].get("kind") == "town"), key=lambda f: -(f["properties"].get("pop") or 0))[:30]
    keep = [{"type": "Feature", "geometry": f["geometry"], "properties": {"name": f["properties"]["name"], "kind": f["properties"]["kind"]}} for f in big + towns]
    (PACK / "water_places.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": keep}, separators=(",", ":"), ensure_ascii=False))

    meta_path = PACK / "rasters.json"
    meta = json.loads(meta_path.read_text())
    meta["water_change"] = {
        "start": "water_start.png", "end": "water_end.png", "size": [w, h], "coordinates": [[orr.W, orr.N], [orr.E, orr.N], [orr.E, orr.S], [orr.W, orr.S]],
        "source": f"JRC Global Surface Water v1.4 transitions, 1984-2021 (European Commission JRC / Copernicus), 30 m, permanent water only, shown at about {orr.F * 30} m",
    }
    meta_path.write_text(json.dumps(meta, indent=1))
    seen = lambda img, col: int(((img[..., :3] == col[:3]).all(-1) & (img[..., 3] > 0)).sum())  # noqa: E731
    print(f"water_start.png {w}x{h} ({ss} KB): blue {seen(start, BLUE)}, orange {seen(start, ORANGE)}, yellow {seen(start, YELLOW)} blocks; "
          f"water_end.png ({ee} KB): blue {seen(end, BLUE)}, turquoise {seen(end, TURQ)}, mint {seen(end, MINT)} blocks; water_places.geojson {len(keep)} places")


if __name__ == "__main__":
    main()
