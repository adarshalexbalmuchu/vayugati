"""Hourly recorded wind over the Dhanbad-Jharia coalfield, for the "What If: Air Transport" page: wind_hourly_belt.json.

Run:  ingest/.venv/bin/python -I ingest/scripts/jharkhand/wind_hourly_belt.py     (reads the hourly ERA5 wind pulled by belt_wind.py)

ERA5 reanalysis 10 m wind (ECMWF / Copernicus, CC BY 4.0) served by Open-Meteo, one point (23.78 N, 86.43 E), every hour from 1 Jan 2025 (IST). Speed in tenths of a
metre per second and direction (the way the wind blows FROM, degrees) as whole numbers, so the file stays small. ERA5 is a ~25 km grid: it is the area's wind, not a
reading at a mine, and it has one value for the whole district, at 10 m only. Used to move tracer puffs hour by hour; nothing else.
Output: web/public/city-packs/jharkhand/wind_hourly_belt.json = {source, point, start (IST), step_hours, speed10: [...], dir: [...]}
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import belt_wind  # noqa: E402

OUT = HERE.parents[2] / "web" / "public" / "city-packs" / "jharkhand" / "wind_hourly_belt.json"


def main() -> None:
    rows = belt_wind.load(2025)
    start = rows[0][0]
    assert start.startswith("2025-01-01T00:00"), start
    sp, dr, gaps = [], [], 0
    for i, (t, s, d) in enumerate(rows):
        if s is None or d is None:
            gaps += 1
            s, d = (sp[-1] / 10, dr[-1]) if sp else (0.0, 0.0)  # repeat the last hour: no gap is left in the file
        sp.append(int(round(float(s) * 10)))
        dr.append(int(round(float(d))) % 360)
    doc = {"source": "ERA5 reanalysis 10 m wind (ECMWF / Copernicus, CC BY 4.0) via Open-Meteo, hourly, one point", "point": [belt_wind.LNG, belt_wind.LAT],
           "start": start + "+05:30", "step_hours": 1, "speed10": sp, "dir": dr}
    OUT.write_text(json.dumps(doc, separators=(",", ":")))
    print(f"{len(sp)} hours from {start} to {rows[-1][0]}, {gaps} gaps filled, {OUT.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
