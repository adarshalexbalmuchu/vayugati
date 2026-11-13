"""Hourly 10 m wind over the Dhanbad-Jharia coalfield, ERA5 reanalysis (ECMWF / Copernicus) served by Open-Meteo, 2015 to the latest full day.

Run:  ingest/.venv/bin/python -I ingest/scripts/jharkhand/belt_wind.py

One point (23.78 N, 86.43 E), a year per request, cached in ingest/data/era5/belt_<year>.json. ERA5 is a ~25 km grid model: the wind it gives is the
area's wind, not a measurement at a mine, and it knows nothing of a pit. Open-Meteo is free for non-commercial use; ERA5 is CC BY 4.0 (Copernicus).
Times are Asia/Kolkata (IST) as returned. The archive trails real time by about five days, so the last days are left out.
"""
from __future__ import annotations

import datetime as dt
import json
import time
from pathlib import Path

import httpx

CACHE = Path(__file__).resolve().parents[3] / "ingest" / "data" / "era5"
LAT, LNG = 23.78, 86.43
URL = "https://archive-api.open-meteo.com/v1/archive"


def fetch_year(year: int, end: dt.date) -> dict:
    CACHE.mkdir(parents=True, exist_ok=True)
    last = min(dt.date(year, 12, 31), end)
    path = CACHE / f"belt_{year}_{last.isoformat()}.json"
    if path.exists():
        return json.load(open(path))
    params = {"latitude": LAT, "longitude": LNG, "start_date": f"{year}-01-01", "end_date": last.isoformat(),
              "hourly": "wind_speed_10m,wind_direction_10m", "wind_speed_unit": "ms", "timezone": "Asia/Kolkata"}
    for attempt in range(6):
        try:
            r = httpx.get(URL, params=params, timeout=120)
        except httpx.TransportError:
            time.sleep(15 * (attempt + 1))
            continue
        if r.status_code in (408, 429) or r.status_code >= 500:
            time.sleep(15 * (attempt + 1))
            continue
        r.raise_for_status()
        data = r.json()["hourly"]
        json.dump(data, open(path, "w"))
        return data
    raise RuntimeError(f"Open-Meteo kept failing for {year}")


def load(first: int = 2015) -> list[tuple[str, float | None, float | None]]:
    end = dt.date.today() - dt.timedelta(days=6)
    rows = []
    for y in range(first, end.year + 1):
        h = fetch_year(y, end)
        rows.extend(zip(h["time"], h["wind_speed_10m"], h["wind_direction_10m"]))
    return rows


if __name__ == "__main__":
    rows = load()
    ok = sum(1 for r in rows if r[1] is not None and r[2] is not None)
    print(len(rows), "hours,", ok, "with wind;", rows[0][0], "to", rows[-1][0])
