"""Hourly history of the continuous stations in and around the Dhanbad-Jharia coalfield, from OpenAQ (CPCB feed), kept as raw files.

Run:  cd ingest && .venv/bin/python -I scripts/jharkhand/station_history.py [from_date]        (about 30 minutes; resumable: a sensor already saved is skipped)

Stations: every OpenAQ location in data/jharkhand/processed/openaq_locations.json inside the belt W 86.0, S 23.3, E 87.6, N 24.2 that reported in 2026:
the two Jharkhand stations (Jorapokhar, Sardar Patel Nagar, Dhanbad) and their neighbours at Asansol and Durgapur (West Bengal), which are the test set for
the station checks (working monitors beside the coalfield).
For each location, every PM2.5, PM10, NO2, SO2, CO and O3 sensor OpenAQ lists, retired ones included (a station's history can sit on an older sensor id).
Window: from_date (default 2025-11-01) to now. Hourly values as OpenAQ aggregates them; the hour is the start of the hour, UTC.
Output: ingest/data/history/openaq_belt/<location>_<sensor>.json = {location, sensor, parameter, unit, rows: [[ts_utc, value], ...]} (git-ignored).
Pacing: 1.6 s a call, under the key's limit of 60 a minute; up to 3 tries with a 30 s back-off on a timeout (408), 429, a server error or a network error.
"""
from __future__ import annotations

import json
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from app import openaq  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
LOCS = ROOT / "data" / "jharkhand" / "processed" / "openaq_locations.json"
OUT = ROOT / "ingest" / "data" / "history" / "openaq_belt"
BOX = (86.0, 23.3, 87.6, 24.2)
WANTED = {"pm25", "pm10", "no2", "so2", "co", "o3"}
PACE = 1.6


def paced(fn, *args):
    """One call (a whole sensor's pages count as one), paced; up to 3 tries with a 30 s back-off on a timeout (408), rate limit (429), server error or network error."""
    for attempt in range(3):
        time.sleep(PACE)
        try:
            return fn(*args)
        except httpx.HTTPStatusError as e:
            if attempt < 2 and (e.response.status_code in (408, 429) or e.response.status_code >= 500):
                time.sleep(30)
                continue
            raise
        except httpx.TransportError:
            if attempt < 2:
                time.sleep(30)
                continue
            raise


def main() -> None:
    start = (sys.argv[1] if len(sys.argv) > 1 else "2025-11-01") + "T00:00:00Z"
    end = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    OUT.mkdir(parents=True, exist_ok=True)
    locs = [o for o in json.load(open(LOCS))
            if o.get("lat") and BOX[0] <= o["lng"] <= BOX[2] and BOX[1] <= o["lat"] <= BOX[3] and (o.get("last") or "") >= "2026"]
    print(f"{len(locs)} stations, {start} to {end}", flush=True)
    calls = 0
    for o in locs:
        loc = paced(openaq.get_location, o["id"])
        for sid, param in loc["sensors"].items():
            if param not in WANTED:
                continue
            f = OUT / f"{o['id']}_{sid}.json"
            if f.exists():
                continue
            rows = paced(openaq.get_sensor_hours, sid, start, end)
            f.write_text(json.dumps({"location": o["id"], "name": o["name"], "sensor": sid, "parameter": param,
                                     "unit": (loc.get("units") or {}).get(sid), "from": start, "to": end,
                                     "rows": [[r["ts_utc"], r["value"]] for r in rows]}, separators=(",", ":")))
            calls += 1
            print(f"{o['name'][:38]:38} {param:5} sensor {sid:>9}: {len(rows):5} hours", flush=True)
    print("done", flush=True)


if __name__ == "__main__":
    main()
