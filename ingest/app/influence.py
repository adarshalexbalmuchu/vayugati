"""Source-to-place influence for the Dhanbad-Jharia coalfield: a screening-level Gaussian plume, relative only.

What it returns: for a unit emission at each source, the long-term average ground-level influence (s/m3, a concentration per unit emission rate) at each
receptor, from an hourly wind series. It is NOT a concentration: there is no emission inventory for this coalfield, so every source is given the same
weight (or a published size, see `weights`), and only the ranking and ratios between places mean anything.

Choices, each from the literature and none tuned to data:
- Plume: Gaussian, ground-level source and receptor, no reflection from a mixing lid, wind constant along the path, per hour
  C/Q = exp(-y^2 / (2 sy^2)) / (pi sy sz u)    (x downwind, y crosswind, u wind speed).
- Spread sy, sz: Briggs (1973) curves as tabulated by Hanna, Briggs and Hosker (1982), open-country and urban, Pasquill classes C, D and E.
- Wind speed floor 1 m/s (the ISC3 convention); a plume model is not valid in lighter wind, and a pit in still air is exactly where it fails.
- Distance under 500 m is treated as 500 m (the curves start at the source), and nothing is counted beyond 150 km.
Not modelled: terrain, buildings, pits and their night-time inversions, plume rise, deposition, chemistry, haul-road and fire sources.
AERMOD under-predicted PM10 over a whole coalfield (Singrauli, R2 0.38), so this baseline is the thing to beat or match, not a finished model.

Speed of the long run: hours are grouped into wind classes (5 degree direction, half-m/s speed) and each class is computed once.
"""
from __future__ import annotations

import math

import numpy as np

SPEED_FLOOR = 1.0
MIN_X = 500.0
MAX_KM = 150.0
M_PER_DEG = 111_320.0

# Briggs (1973): sigma_y = a x (1 + b x)^-1/2 ; sigma_z = c x (1 + d x)^e   (x in metres)
_SY = {
    "rural": {"C": (0.11, 1e-4), "D": (0.08, 1e-4), "E": (0.06, 1e-4)},
    "urban": {"C": (0.22, 4e-4), "D": (0.16, 4e-4), "E": (0.11, 4e-4)},
}
_SZ = {  # (c, d, e)
    "rural": {"C": (0.12, 0.0, 0.0), "D": (0.06, 1.5e-3, -0.5), "E": (0.03, 3e-4, -1.0)},
    "urban": {"C": (0.20, 0.0, 0.0), "D": (0.14, 3e-4, -0.5), "E": (0.08, 1.5e-3, -0.5)},
}


def sigmas(x: np.ndarray, terrain: str = "rural", cls: str = "D") -> tuple[np.ndarray, np.ndarray]:
    a, b = _SY[terrain][cls]
    c, d, e = _SZ[terrain][cls]
    sy = a * x * (1.0 + b * x) ** -0.5
    sz = c * x * (1.0 + d * x) ** e
    return sy, sz


def offsets_m(src: np.ndarray, rec: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """East and north metres from each source to each receptor. src [S,2] and rec [R,2] hold (lon, lat). Flat-earth, fine under ~150 km."""
    lat0 = np.radians((src[:, None, 1] + rec[None, :, 1]) / 2)
    dx = (rec[None, :, 0] - src[:, None, 0]) * M_PER_DEG * np.cos(lat0)
    dy = (rec[None, :, 1] - src[:, None, 1]) * M_PER_DEG
    return dx, dy


def kernel(dx: np.ndarray, dy: np.ndarray, to_deg: float, speed: float, terrain: str = "rural", cls: str = "D") -> np.ndarray:
    """Influence per unit emission, [S,R], for wind blowing TOWARD `to_deg` (clockwise from north) at `speed` m/s."""
    th = math.radians(to_deg)
    x = dx * math.sin(th) + dy * math.cos(th)
    y = dx * math.cos(th) - dy * math.sin(th)
    xe = np.maximum(x, MIN_X)
    sy, sz = sigmas(xe, terrain, cls)
    out = np.exp(-(y * y) / (2.0 * sy * sy)) / (math.pi * sy * sz * max(speed, SPEED_FLOOR))
    out[(x <= 0.0) | (np.hypot(dx, dy) > MAX_KM * 1000.0)] = 0.0
    return out


def wind_classes(from_deg: np.ndarray, speed: np.ndarray, night: np.ndarray | None = None):
    """Group hours into wind classes. Returns (keys, index): keys[k] = (to_deg, speed, cls_flag); index[h] = class of hour h.
    `night` (bool per hour) only matters when a day/night stability split is used; otherwise pass None."""
    to = (np.asarray(from_deg, dtype=float) + 180.0) % 360.0
    d5 = (np.round(to / 5.0).astype(int) % 72)
    sp = np.round(np.clip(np.maximum(np.asarray(speed, dtype=float), SPEED_FLOOR), SPEED_FLOOR, 15.0) * 2.0).astype(int)
    nt = np.zeros(len(d5), dtype=int) if night is None else np.asarray(night).astype(int)
    code = (d5 * 100 + sp) * 2 + nt
    uniq, inv = np.unique(code, return_inverse=True)
    keys = [(float(c // 2 // 100 * 5), float(c // 2 % 100) / 2.0, int(c % 2)) for c in uniq]
    return keys, inv


def class_table(keys, dx, dy, weights: dict[str, np.ndarray], terrain="rural", stability="D") -> dict[str, np.ndarray]:
    """For every wind class, the weighted sum over sources of the kernel at each receptor: {name: [K, R]}.
    stability 'D' = neutral for every hour; 'CE' = class C by day and E by night (the class flag in keys)."""
    out = {n: np.zeros((len(keys), dx.shape[1]), dtype=np.float64) for n in weights}
    for k, (to, sp, night) in enumerate(keys):
        cls = "D" if stability == "D" else ("E" if night else "C")
        g = kernel(dx, dy, to, sp, terrain, cls)
        for n, w in weights.items():
            out[n][k] = w @ g
    return out


def rank_agreement(obs: np.ndarray, mod: np.ndarray) -> float | None:
    """Spearman rank correlation of two vectors (no ties handling beyond average ranks); None under 4 points or no spread."""
    ok = ~(np.isnan(obs) | np.isnan(mod))
    if ok.sum() < 4:
        return None
    a, b = _rank(obs[ok]), _rank(mod[ok])
    if a.std() == 0 or b.std() == 0:
        return None
    return float(np.corrcoef(a, b)[0, 1])


def _rank(v: np.ndarray) -> np.ndarray:
    order = np.argsort(v, kind="mergesort")
    r = np.empty(len(v))
    r[order] = np.arange(len(v), dtype=float)
    for u in np.unique(v):  # average the ranks of ties
        m = v == u
        if m.sum() > 1:
            r[m] = r[m].mean()
    return r
