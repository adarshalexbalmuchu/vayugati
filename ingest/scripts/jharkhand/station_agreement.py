"""How far apart can two monitors be and still read alike? Pairs of the belt's continuous stations, PM2.5 and PM10, against the distance between them.

Run:  cd ingest && .venv/bin/python -I scripts/jharkhand/station_agreement.py

Uses the hourly history pulled by station_history.py (9 stations at Dhanbad, Jorapokhar, Asansol and Durgapur, 1 Nov 2025 on), dropping every day the Phase 1
checks flag (barely moved, same value 12+ hours, zero 12+ hours). For each pair of stations, over the hours both report:
  - the coefficient of divergence, COD = sqrt(mean(((a - b) / (a + b))^2)), a measure used in particulate monitoring studies; 0 means identical readings, and
    values under 0.2 are conventionally called homogeneous (that convention is from memory and was not checked here). It asks "do the two read the same level",
    not "do they rise and fall together";
  - the typical relative gap, median |a - b| / mean(a, b);
  - the rank correlation of the hourly values, which a shared weather system raises at any distance (so it says little about range).
A pair is one station against another, at their coordinates in the feed; nothing is modelled.
Limits: 9 stations make 36 pairs, most at 1.5 to 50 km; there is only one pair under 1 km and none between 3 and 10 km; stations differ in siting and instruments, and a
difference can be a siting difference as much as a distance; the pairs are all Asansol and Durgapur except one Jharkhand pair. Output is printed, nothing is written.
"""
from __future__ import annotations

import json
import sys
from itertools import combinations
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parents[1]))
import station_status  # noqa: E402
from app.station_checks import flat_days, ist_day, repeat_run_days, zero_run_days  # noqa: E402

M_LAT = 110.574
M_LNG = 111.32


def km(a, b) -> float:
    return float(np.hypot((b[0] - a[0]) * M_LNG * np.cos(np.radians((a[1] + b[1]) / 2)), (b[1] - a[1]) * M_LAT))


def clean_hourly(series, loc, pol):
    s = series.get((loc, pol))
    if not s:
        return {}
    t, v = s["ts"], s["v"]
    bad = flat_days(t, v) | repeat_run_days(t, v) | zero_run_days(t, v)
    days = np.array([ist_day(x) for x in t])
    keep = ~np.isin(days, list(bad)) & (v > 0)
    return {int(round(x / 3600.0)): float(y) for x, y, k in zip(t, v, keep) if k}


def rank(v):
    from scipy.stats import rankdata

    return rankdata(v)


def main() -> None:
    locs = {o["id"]: o for o in json.load(open(station_status.LOCS))}
    series = station_status.load()
    ids = sorted({k[0] for k in series})
    for pol in ("pm25", "pm10"):
        hourly = {i: clean_hourly(series, i, pol) for i in ids}
        ids_p = [i for i in ids if len(hourly[i]) > 1000]
        rows = []
        for a, b in combinations(ids_p, 2):
            common = sorted(set(hourly[a]) & set(hourly[b]))
            if len(common) < 1000:
                continue
            x = np.array([hourly[a][h] for h in common])
            y = np.array([hourly[b][h] for h in common])
            d = km((locs[a]["lng"], locs[a]["lat"]), (locs[b]["lng"], locs[b]["lat"]))
            cod = float(np.sqrt(np.mean(((x - y) / (x + y)) ** 2)))
            rel = float(np.median(np.abs(x - y) / ((x + y) / 2)))
            rho = float(np.corrcoef(rank(x), rank(y))[0, 1])
            rows.append((d, locs[a]["name"].split(" - ")[0][:24], locs[b]["name"].split(" - ")[0][:24], len(common), cod, rel, rho))
        rows.sort()
        print(f"\n=== {pol.upper()}: {len(rows)} pairs, sorted by distance")
        print(f"{'km':>6}  {'station A':24} {'station B':24} {'hours':>6} {'COD':>5} {'gap':>5} {'rho':>5}")
        for d, na, nb, n, cod, rel, rho in rows:
            print(f"{d:6.1f}  {na:24} {nb:24} {n:6d} {cod:5.2f} {rel:5.0%} {rho:5.2f}")
        for lo, hi in ((0, 5), (5, 20), (20, 60), (60, 120)):
            sel = [r for r in rows if lo <= r[0] < hi]
            if sel:
                print(f"   {lo:3d}-{hi:3d} km: {len(sel)} pairs, median COD {np.median([r[4] for r in sel]):.2f}, median gap {np.median([r[5] for r in sel]):.0%}, median rank correlation {np.median([r[6] for r in sel]):.2f}")
        jh = [r for r in rows if "Tata" in r[1] + r[2] or "Sardar" in r[1] + r[2]]
        asn = [r for r in rows if r not in jh]
        print(f"   pairs among Asansol and Durgapur only: {len(asn)}, median COD {np.median([r[4] for r in asn]):.2f}; pairs with a Jharkhand station: {len(jh)}, median COD {np.median([r[4] for r in jh]):.2f}")


if __name__ == "__main__":
    main()
