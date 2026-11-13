"""Which Jharkhand towns lie downwind of operating coal mines and coal plants, by season? A wind-geometry count, not a dispersion model.

Run:  cd ingest && .venv/bin/python -I scripts/jharkhand/influence_q1.py

For each hour of 2015-2026 (ERA5 10 m wind at the coalfield, one point), a town counts as "downwind" of a source when the source is within RADIUS_KM of it and
the town lies inside the 22.5-degree sector the wind blows toward from that source (the width of one point of a 16-point wind rose). Reported per town and
season (winter Dec-Feb, pre-monsoon Mar-May, monsoon Jun-Sep, post-monsoon Oct-Nov, the platform's seasons): the share of hours with at least one such source,
and the average number of sources. It says where the wind carries air from the mines, not how much pollution arrives: the plume model that was meant to
say how much did not rank the monitors better than chance (influence_check.py), so no concentration or "influence" figure is made here.
Sources: operating coal mines and plants, Global Energy Monitor (influence_sources.py). Towns: Census 2011 cities and towns (places.geojson).
Output: ingest/data/influence/q1_downwind.json
"""
from __future__ import annotations

import json
import sys
from datetime import datetime
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parents[1]))
import belt_wind  # noqa: E402
from app.influence import offsets_m  # noqa: E402

ROOT = HERE.parents[2]
SEASONS = {"winter": (12, 1, 2), "pre_monsoon": (3, 4, 5), "monsoon": (6, 7, 8, 9), "post_monsoon": (10, 11)}
HALF = 11.25


def table(radius_km: float):
    src = json.load(open(ROOT / "ingest" / "data" / "influence" / "sources_belt.json"))
    pl = json.load(open(ROOT / "web" / "public" / "city-packs" / "jharkhand" / "places.geojson"))["features"]
    towns = [f for f in pl if f["properties"].get("kind") in ("city", "town")]
    rec = np.array([f["geometry"]["coordinates"][:2] for f in towns])
    dx, dy = offsets_m(np.array([[s["lon"], s["lat"]] for s in src]), rec)
    dist = np.hypot(dx, dy) / 1000.0
    bearing = (np.degrees(np.arctan2(dx, dy)) + 360.0) % 360.0  # from source to town
    # n_up[d, r] = number of sources within radius whose bearing to town r lies within HALF degrees of wind-to direction 5*d
    n_up = np.zeros((72, len(towns)))
    for d in range(72):
        diff = np.abs((bearing - d * 5.0 + 180.0) % 360.0 - 180.0)
        n_up[d] = ((diff <= HALF) & (dist <= radius_km) & (dist >= 0.5)).sum(axis=0)
    return towns, src, dist, n_up


def main() -> None:
    rows = belt_wind.load(2015)
    mon = np.array([int(r[0][5:7]) for r in rows])
    ok = np.array([r[1] is not None and r[2] is not None for r in rows])
    to = (np.array([r[2] if r[2] is not None else 0.0 for r in rows], dtype=float) + 180.0) % 360.0
    d5 = np.round(to / 5.0).astype(int) % 72
    result = {}
    for radius in (20.0, 40.0, 80.0):
        towns, src, dist, n_up = table(radius)
        res = {}
        for sn, months in SEASONS.items():
            m = ok & np.isin(mon, months)
            counts = np.bincount(d5[m], minlength=72).astype(float)
            share = (counts[:, None] * (n_up > 0)).sum(axis=0) / counts.sum()
            avg = (counts[:, None] * n_up).sum(axis=0) / counts.sum()
            res[sn] = (share, avg)
        result[radius] = (towns, res, dist)
    towns, res, dist = result[40.0]
    out = []
    for i, f in enumerate(towns):
        p = f["properties"]
        out.append({"name": p["name"], "district": p.get("district"), "pop": p.get("pop"), "nearest_source_km": round(float(dist[:, i].min()), 1),
                    **{f"{s}_share": round(float(res[s][0][i]), 3) for s in SEASONS}, **{f"{s}_avg_sources": round(float(res[s][1][i]), 2) for s in SEASONS}})
    json.dump(out, open(ROOT / "ingest" / "data" / "influence" / "q1_downwind.json", "w"), indent=1)
    print(f"{len(towns)} towns, {len(json.load(open(ROOT / 'ingest/data/influence/sources_belt.json')))} sources, {int(ok.sum())} hours\n")
    for s in SEASONS:
        print(f"== {s}: share of hours downwind of at least one operating source within 40 km (sources within 40 km: avg count)")
        order = np.argsort(-res[s][0])
        for i in order[:12]:
            p = towns[i]["properties"]
            print(f"   {p['name'][:26]:26} {str(p.get('district'))[:14]:14} pop {int(p.get('pop') or 0):7d}  {res[s][0][i]:5.0%}  avg {res[s][1][i]:4.1f}  nearest source {dist[:, i].min():4.1f} km")
    print("\nrobustness: rank agreement (Spearman) of the town ordering when the radius changes")
    from app.influence import rank_agreement
    for s in SEASONS:
        a, b, c = (result[r][1][s][0] for r in (20.0, 40.0, 80.0))
        print(f"  {s:13} 20 vs 40 km {rank_agreement(a, b):.2f}   40 vs 80 km {rank_agreement(b, c):.2f}")
    print("\nIn the four largest cities:")
    for i, f in enumerate(towns):
        if f["properties"].get("kind") == "city":
            p = f["properties"]
            print(f"  {p['name'][:14]:14} pop {int(p['pop']):7d} nearest {dist[:, i].min():5.1f} km  " + "  ".join(f"{s[:4]} {res[s][0][i]:4.0%}" for s in SEASONS))


if __name__ == "__main__":
    main()
