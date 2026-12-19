"""Where water tends to collect: the Topographic Wetness Index of Jharkhand, from the FABDEM bare-earth elevation, as a map picture.

Run (needs numpy < 2.4, numba, scipy and rasterio; use a scratch environment, numba is not in requirements.txt):

    python -I ingest/scripts/jharkhand/terrain_wetness.py

Source: FABDEM V1-2 (University of Bristol, CC BY-NC-SA 4.0), the same elevation model as the other terrain layers, the 25 one-degree
tiles in data/jharkhand/sources/fabdem/, averaged 3 x 3 to a 90 m grid. The whole 5 x 5 degree block is used, not just the state, so the
water that arrives from outside the state is counted.

Method (the standard one, written down so it can be repeated and questioned):
- Depressions are filled with the Priority-Flood + epsilon algorithm (Barnes, Lehman and Mulla 2014): every cell then has a way downhill to
  the edge of the block, and flat ground gets a tiny fall towards its outlet (EPS_M per cell) instead of a tie.
- Flow is divided between the two neighbours that bracket the steepest downhill direction of a cell, in proportion to that direction: the
  D-Infinity method (Tarboton 1997). Unlike D8 (all the water to one of 8 neighbours) it lets water spread over a hillside and keeps valleys
  from being drawn as single lines. The facets use the true spacing of the cells in metres (a cell is wider north-south than east-west).
- The upslope area of a cell is the area of all the cells whose water reaches it. The specific catchment area a is that area per metre of
  contour width (the width of a cell), as Tarboton defines it.
- Topographic Wetness Index = ln(a / tan b), where b is the slope of the cell in the steepest facet (Beven and Kirkby 1979). It is high where a lot of
  water arrives and the ground is gentle (valley floors, hollows), low on hilltops and steep slopes. tan b is not allowed below MIN_TAN_B
  (0.001), as flat ground would otherwise go to infinity.
- Drawn at about 180 m in classes of 2 index units (the equal steps of the index, no cut-offs of ours), in Web Mercator rows like the other
  pictures, as a palette PNG.
What it is NOT: a measure of soil moisture, ground water, flooding or standing water. It is relative, from terrain alone, and depends on the
cell size (a 90 m model cannot see small gullies, field bunds or drains). The input is the ground as it was in 2011 to 2015: mine pits and
dumps have changed since, and the model does not know dams, canals or drains. The edge of the 5 x 5 degree block cuts off drainage from further out.
Output: web/public/city-packs/jharkhand/terrain_wetness.png and the `terrain_wetness` entry of rasters.json (frame, legend, source text).
"""
from __future__ import annotations

import heapq
import json
import sys
from pathlib import Path

import numpy as np
from numba import njit

sys.path.insert(0, str(Path(__file__).resolve().parent))
import terrain_slope_aspect as tsa  # noqa: E402  (the same grid, frame and PNG writer as the slope and aspect pictures)

PACK = tsa.PACK
EPS_M = 1e-5  # metres a flat cell is raised above the cell it drains to
MIN_TAN_B = 0.001  # smallest slope (rise over run) used in the index
CLASS_STEP = 2.0  # index units per class
CLASS_LO, CLASS_HI = 6.0, 16.0  # under 6 is one class, 16 and over is one class
WETNESS_CLASSES = [("Under 6 (driest)", "#F4F1E4")] + [
    (f"{a:g} to {a + CLASS_STEP:g}", c)
    for a, c in zip(np.arange(CLASS_LO, CLASS_HI, CLASS_STEP), ["#DCE8DD", "#BAD9D4", "#95C5D2", "#6BA9CB", "#4388BC"])
] + [("16 and over (wettest)", "#1F5FA0")]
NONE = 255

# the eight neighbours are numbered counter-clockwise from east: E=0, NE=1, N=2, NW=3, W=4, SW=5, S=6, SE=7; Tarboton's eight facets pair a
# cardinal neighbour with the diagonal one next to it (card/diag tuples in the functions below)


@njit(cache=True)
def fill_epsilon(dem: np.ndarray, eps: float) -> np.ndarray:
    """Priority-Flood + epsilon (Barnes et al. 2014): returns a copy of `dem` in which every cell has a strictly lower neighbour, or is on the
    edge of the grid (where water leaves). `dem` must have no NaN."""
    h, w = dem.shape
    out = dem.copy()
    closed = np.zeros((h, w), np.bool_)
    heap = [(0.0, 0)]
    heap.pop()
    for r in range(h):
        for c in (0, w - 1):
            if not closed[r, c]:
                closed[r, c] = True
                heapq.heappush(heap, (out[r, c], r * w + c))
    for c in range(w):
        for r in (0, h - 1):
            if not closed[r, c]:
                closed[r, c] = True
                heapq.heappush(heap, (out[r, c], r * w + c))
    while len(heap) > 0:
        z, idx = heapq.heappop(heap)
        r = idx // w
        c = idx % w
        for k in range(8):
            rr = r + (0, -1, -1, -1, 0, 1, 1, 1)[k]
            cc = c + (1, 1, 0, -1, -1, -1, 0, 1)[k]
            if rr < 0 or rr >= h or cc < 0 or cc >= w or closed[rr, cc]:
                continue
            closed[rr, cc] = True
            if out[rr, cc] <= z:
                out[rr, cc] = z + eps
            heapq.heappush(heap, (out[rr, cc], rr * w + cc))
    return out


@njit(cache=True)
def dinf_direction(dem: np.ndarray, dx_row: np.ndarray, dy: float) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """D-Infinity (Tarboton 1997) on a grid whose cells are dx_row[r] metres wide in row r and `dy` metres high.
    Returns, for every cell: the facet (0 to 7, or -1 where the water leaves the grid or the cell is a pit), the share (0 to 1) of the flow that goes to the
    diagonal neighbour of that facet (the rest goes to its cardinal neighbour), and the slope (rise over run) in the steepest direction."""
    h, w = dem.shape
    facet = np.full((h, w), -1, np.int8)
    share = np.zeros((h, w), np.float32)
    slope = np.zeros((h, w), np.float32)
    drs = (0, -1, -1, -1, 0, 1, 1, 1)
    dcs = (1, 1, 0, -1, -1, -1, 0, 1)
    card = (0, 2, 2, 4, 4, 6, 6, 0)
    diag = (1, 1, 3, 3, 5, 5, 7, 7)
    for r in range(h):
        dx = dx_row[r]
        for c in range(w):
            e0 = dem[r, c]
            best = 0.0
            for f in range(8):
                k1 = card[f]
                k2 = diag[f]
                r1, c1 = r + drs[k1], c + dcs[k1]
                r2, c2 = r + drs[k2], c + dcs[k2]
                if r1 < 0 or r1 >= h or c1 < 0 or c1 >= w or r2 < 0 or r2 >= h or c2 < 0 or c2 >= w:
                    continue
                if k1 == 0 or k1 == 4:  # east or west: the cardinal step is a cell width, the other is a cell height
                    d1, d2 = dx, dy
                else:
                    d1, d2 = dy, dx
                e1 = dem[r1, c1]
                e2 = dem[r2, c2]
                s1 = (e0 - e1) / d1
                s2 = (e1 - e2) / d2
                ang = np.arctan2(s2, s1)
                lim = np.arctan2(d2, d1)
                if ang < 0.0:
                    ang = 0.0
                    s = s1
                elif ang > lim:
                    ang = lim
                    s = (e0 - e2) / np.sqrt(d1 * d1 + d2 * d2)
                else:
                    s = np.sqrt(s1 * s1 + s2 * s2)
                if s > best:
                    best = s
                    facet[r, c] = f
                    share[r, c] = ang / lim
                    slope[r, c] = s
    return facet, share, slope


@njit(cache=True)
def accumulate(order: np.ndarray, facet: np.ndarray, share: np.ndarray, area: np.ndarray) -> np.ndarray:
    """Upslope area in m2 of every cell: its own area plus what flows into it. `order` lists the cells from the highest to the lowest."""
    h, w = facet.shape
    acc = area.copy()
    drs = (0, -1, -1, -1, 0, 1, 1, 1)
    dcs = (1, 1, 0, -1, -1, -1, 0, 1)
    card = (0, 2, 2, 4, 4, 6, 6, 0)
    diag = (1, 1, 3, 3, 5, 5, 7, 7)
    for n in range(order.shape[0]):
        idx = order[n]
        r = idx // w
        c = idx % w
        f = facet[r, c]
        if f < 0:
            continue
        p = share[r, c]
        k1 = card[f]
        k2 = diag[f]
        a = acc[r, c]
        acc[r + drs[k1], c + dcs[k1]] += a * (1.0 - p)
        if p > 0.0:
            acc[r + drs[k2], c + dcs[k2]] += a * p
    return acc


def wetness_index(dem: np.ndarray, north_lat: float) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """The Topographic Wetness Index, the upslope area (m2) and the D-Infinity slope for a grid of NaN-free elevations whose row 0 is at `north_lat`
    and whose cells are tsa.STEP degrees."""
    h, w = dem.shape
    lat = north_lat - (np.arange(h) + 0.5) * tsa.STEP
    dx_row = tsa.STEP * tsa.M_PER_DEG_LON_EQ * np.cos(np.radians(lat))
    dy = tsa.STEP * tsa.M_PER_DEG_LAT
    filled = fill_epsilon(dem.astype(np.float64), EPS_M)
    facet, share, slope = dinf_direction(filled, dx_row, dy)
    order = np.argsort(-filled, axis=None, kind="stable")
    area = np.repeat((dx_row * dy)[:, None], w, axis=1)
    acc = accumulate(order, facet, share, area)
    width = np.sqrt(dx_row * dy)[:, None]  # contour width of a cell, m
    sca = acc / width
    twi = np.log(sca / np.maximum(slope, MIN_TAN_B))
    return twi.astype(np.float32), acc, slope


def wetness_class(twi: np.ndarray) -> np.ndarray:
    """The class (0 under 6, then one per 2 units, the last 16 and over) of index values."""
    edges = np.arange(CLASS_LO, CLASS_HI + CLASS_STEP / 2, CLASS_STEP)
    return np.digitize(twi, edges).astype(np.uint8)


def main() -> None:
    meta_path = PACK / "rasters.json"
    meta = json.loads(meta_path.read_text())
    (w_lon, n_lat), (e_lon, _), (_, s_lat) = meta["coordinates"][0], meta["coordinates"][1], meta["coordinates"][2]
    top = tsa.TILE_S + tsa.TILES_Y
    m = 3 * tsa.STEP  # load_dem keeps a one-cell margin around what it is asked for: ask for a little less than the block
    dem, west, north = tsa.load_dem(tsa.TILE_W + m, tsa.TILE_S + m, tsa.TILE_W + tsa.TILES_X - m, top - m)
    nan = np.isnan(dem)
    print("block", dem.shape, "no data", int(nan.sum()), flush=True)
    dem = np.where(nan, np.nanmin(dem), dem)
    twi, acc, slope = wetness_index(dem, north)
    twi[nan] = np.nan
    print("index 1/50/99 %:", [round(float(v), 1) for v in np.nanpercentile(twi[::7, ::7], [1, 50, 99])], flush=True)
    cls = wetness_class(np.nan_to_num(twi))
    cls[nan] = NONE
    del acc, slope

    yt, yb = tsa.merc_y(n_lat), tsa.merc_y(s_lat)
    ym = yt - (np.arange(tsa.OUT_H) + 0.5) / tsa.OUT_H * (yt - yb)
    lat = np.degrees(2 * np.arctan(np.exp(ym)) - np.pi / 2)
    lon = w_lon + (np.arange(tsa.OUT_W) + 0.5) / tsa.OUT_W * (e_lon - w_lon)
    dlon = (e_lon - w_lon) / tsa.OUT_W / 4
    dlat = (n_lat - s_lat) / tsa.OUT_H / 4
    samples = []
    for oy in (-1, 1):
        for ox in (-1, 1):
            row = np.clip(np.floor((north - (lat + oy * dlat)) / tsa.STEP).astype(int), 0, dem.shape[0] - 1)
            col = np.clip(np.floor(((lon + ox * dlon) - west) / tsa.STEP).astype(int), 0, dem.shape[1] - 1)
            samples.append(cls[np.ix_(row, col)])
    out = tsa.mode_of(samples, len(WETNESS_CLASSES))
    pal = [tsa.hex_rgb(c) for _, c in WETNESS_CLASSES] + [(0, 0, 0)]
    idx = np.where(out == NONE, len(WETNESS_CLASSES), out).astype(np.uint8)
    tsa.png_palette(idx, pal, PACK / "terrain_wetness.png", transparent=len(WETNESS_CLASSES))
    print("terrain_wetness.png", tsa.OUT_W, "x", tsa.OUT_H, (PACK / "terrain_wetness.png").stat().st_size // 1024, "KB", flush=True)
    shares = np.bincount(idx.ravel(), minlength=len(WETNESS_CLASSES) + 1) / idx.size * 100
    print("class shares %:", [round(float(s), 1) for s in shares])

    meta["terrain_wetness"] = {
        "image": "terrain_wetness.png", "size": [tsa.OUT_W, tsa.OUT_H],
        "legend": [{"label": lab, "color": col} for lab, col in WETNESS_CLASSES],
        "source": ("FABDEM V1-2 (University of Bristol, CC BY-NC-SA 4.0), 30 m averaged to 90 m; depressions filled (Barnes, Lehman and Mulla 2014), "
                   "D-Infinity flow (Tarboton 1997), Topographic Wetness Index ln(a / tan b) (Beven and Kirkby 1979); shown at about 180 m"),
    }
    meta_path.write_text(json.dumps(meta, indent=1))


if __name__ == "__main__":
    main()
