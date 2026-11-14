"""Chaulya et al. (2002) haul-road and transport-road SPM emission equations (Water, Air and Soil Pollution 140:21-55, Table XVI), as an isolated calculation module.

WHAT THIS IS. A re-implementation of two published empirical equations, nothing more. It is NOT connected to the Phase 0 AP-42 PM10 simulation and its outputs must not be fed into it:
the quantity is SPM (high-volume-sampler total suspended particulate, no size cut) in g per second per metre of road, derived from WINTER-season (1997-98) field data, and the paper states that
the formulae "cannot be used to calculate annual average emission rates or to determine emission rates of fine particles" (p. 51).

EQUATIONS (Table XVI, pp. 47; symbols and units as in the paper):
  haul road       E = [ ((100-m)/m)^0.8 * (s/(100-s))^0.1 * u^0.3 * (2663 + 0.1*(v + f*c)) * 1e-6 ]        g s-1 m-1
  transport road  E = [ ((100-m)*s / (m*(100-s)))^0.1 * u^1.6 * (1.64 + 0.01*(v + f)) * 1e-3 ]             g s-1 m-1
  m  moisture content of the road dust, %        s  silt content of the road dust, %  (the paper does not state the sieve size or method)
  u  wind speed, m/s                              v  average vehicle speed, m/s
  f  frequency of vehicle movement, number per hour (not stated whether one-way passes; the Block II mine data are consistent with passes in both directions)
  c  capacity of dumpers, tonnes (haul road only)
The formulae are dimensionally empirical: v (m/s) is added to f*c (t per hour) and to f (per hour); that is as published and is reproduced as published.

VALIDITY (from the paper): fitted to 7 mines, one mean value per mine, so 7 data points per equation; winter season only; m 9.8-22.3 %, s 26-34.5 %, u 1.8-3.2 m/s, v 2.5-2.7 m/s (haul) or 10-11 m/s (transport),
f 11-28 per hour, c = 35 t. Calling it outside those ranges is extrapolation; this module warns when that happens.
"""
from __future__ import annotations
import math
import warnings

# ranges of the 8 mines' inputs in Table XV (7 fitting mines + the Rajpura validation mine), used only to warn about extrapolation
HAUL_RANGE = dict(m=(12.4, 22.3), s=(29.0, 34.5), u=(1.8, 3.1), v=(2.5, 2.7), f=(11, 22), c=(35, 35))
TRANSPORT_RANGE = dict(m=(9.8, 20.2), s=(26.0, 30.8), u=(1.8, 3.2), v=(10, 11), f=(16, 28))


def _check(range_, **vals):
    out = [k for k, v in vals.items() if k in range_ and not (range_[k][0] - 1e-9 <= v <= range_[k][1] + 1e-9)]
    if out:
        warnings.warn("outside the range of the data the equation was fitted to (extrapolation): " + ", ".join(f"{k}={vals[k]}" for k in out), stacklevel=3)


def haul_road_gsm(m: float, s: float, u: float, v: float, f: float, c: float, warn: bool = True) -> float:
    """SPM emission rate of a haul road, g per second per metre (Chaulya et al. 2002, Table XVI)."""
    if not (0 < m < 100 and 0 < s < 100 and u > 0):
        raise ValueError("moisture and silt must lie strictly between 0 and 100 %, wind speed must be positive")
    if warn: _check(HAUL_RANGE, m=m, s=s, u=u, v=v, f=f, c=c)
    return ((100 - m) / m) ** 0.8 * (s / (100 - s)) ** 0.1 * u ** 0.3 * (2663 + 0.1 * (v + f * c)) * 1e-6


def transport_road_gsm(m: float, s: float, u: float, v: float, f: float, warn: bool = True) -> float:
    """SPM emission rate of a transport road, g per second per metre (Chaulya et al. 2002, Table XVI)."""
    if not (0 < m < 100 and 0 < s < 100 and u > 0):
        raise ValueError("moisture and silt must lie strictly between 0 and 100 %, wind speed must be positive")
    if warn: _check(TRANSPORT_RANGE, m=m, s=s, u=u, v=v, f=f)
    return (((100 - m) * s) / (m * (100 - s))) ** 0.1 * u ** 1.6 * (1.64 + 0.01 * (v + f)) * 1e-3


def gsm_to_g_per_vkt(e_gsm: float, f_per_h: float) -> float:
    """Convert g/s/m to grams per vehicle-kilometre assuming f vehicle movements per hour pass the road section: E[g/s/m] x 1000 m/km x 3600 s/h / f."""
    return e_gsm * 3.6e6 / f_per_h


def source_term_from_concentration(cx0_ugm3: float, u: float, sigma_y: float, sigma_z: float, influence_length_m: float = 100.0) -> float:
    """Reconstruction of how the paper obtained the published g/s/m values (Section 2.4): Q = pi * u * sigma_y * sigma_z * C(x,0) (the 'modified Pasquill-Gifford ground-level formula'),
    divided by an 'influencing zone' length that the paper does not state; 100 m reproduces the published line-source rates (see tests)."""
    q_gs = math.pi * u * sigma_y * sigma_z * cx0_ugm3 * 1e-6
    return q_gs / influence_length_m
