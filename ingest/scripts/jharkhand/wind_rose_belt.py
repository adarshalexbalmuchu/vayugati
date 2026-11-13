"""Wind direction frequencies over the Dhanbad-Jharia coalfield, for the "Plan monitors" card: wind_rose_belt.json.

Run:  ingest/.venv/bin/python -I ingest/scripts/jharkhand/wind_rose_belt.py     (reads the hourly ERA5 wind pulled by belt_wind.py)

For the whole year and each season (winter Dec-Feb, pre-monsoon Mar-May, monsoon Jun-Sep, post-monsoon Oct-Nov, the platform's seasons): the share of all hours
in which the wind blew FROM each 5-degree direction (72 bins, bin k is centred on 5k degrees, 0 = north). Hours under 1 m/s are left out (a direction means little
in near-calm), so each rose adds up to 1 minus the calm share, which is stored. Source: ERA5 reanalysis 10 m wind (ECMWF / Copernicus, CC BY 4.0) served by
Open-Meteo, 2015 to Nov 2026, one point (23.78 N, 86.43 E). ERA5 is a ~25 km grid: it is the area's wind, not a reading at a mine, and one point is used for the
whole district. Direction only: no concentration or dispersion is implied (a plume model built on this wind did not rank nearby stations better than chance).
Output: web/public/city-packs/jharkhand/wind_rose_belt.json
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import belt_wind  # noqa: E402

ROOT = HERE.parents[2]
OUT = ROOT / "web" / "public" / "city-packs" / "jharkhand" / "wind_rose_belt.json"
SEASONS = {"winter": (12, 1, 2), "pre_monsoon": (3, 4, 5), "monsoon": (6, 7, 8, 9), "post_monsoon": (10, 11)}


def main() -> None:
    rows = belt_wind.load(2015)
    mon = np.array([int(r[0][5:7]) for r in rows])
    ok = np.array([r[1] is not None and r[2] is not None for r in rows])
    sp = np.array([r[1] if r[1] is not None else 0.0 for r in rows], dtype=float)
    wd = np.array([r[2] if r[2] is not None else 0.0 for r in rows], dtype=float)
    moving = ok & (sp >= 1.0)
    bins = np.round(wd / 5.0).astype(int) % 72
    roses, calm = {}, {}
    for name, sel in [("year", np.ones(len(rows), bool))] + [(s, np.isin(mon, m)) for s, m in SEASONS.items()]:
        n = int((sel & ok).sum())
        counts = np.bincount(bins[sel & moving], minlength=72).astype(float)
        roses[name] = [round(float(c) / n, 5) for c in counts]
        calm[name] = round(1.0 - float(counts.sum()) / n, 4)
    doc = {"source": "ERA5 reanalysis 10 m wind (ECMWF / Copernicus, CC BY 4.0) via Open-Meteo, hourly, 2015 to Nov 2026, one point", "point": [belt_wind.LNG, belt_wind.LAT],
           "bin_deg": 5, "from_direction": True, "calm_below_ms": 1.0, "calm_share": calm, "rose": roses, "hours": int(ok.sum())}
    OUT.write_text(json.dumps(doc, separators=(",", ":")))
    for k, r in roses.items():
        i = int(np.argmax(r))
        print(f"{k:13} peak from {i * 5:3d} deg ({max(r):.1%} of hours in that 5-deg bin), calm {calm[k]:.0%}")
    print(f"{OUT.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
