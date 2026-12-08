"""Station checks for the continuous stations of the Dhanbad-Jharia belt, from the raw hourly pull (station_history.py).

Run:  cd ingest && .venv/bin/python -I scripts/jharkhand/station_status.py            writes the web file and prints the gate report
      cd ingest && .venv/bin/python -I scripts/jharkhand/station_status.py --samples  also prints hourly values of sample flagged days, to look at by eye

Reads ingest/data/history/openaq_belt/*.json. For each station and pollutant it merges the sensors OpenAQ lists (a retired sensor id and its
replacement can both hold part of the history; the one that reported later wins an hour both have), turns CO into mg/m3 by the platform's existing rule, and
applies the three checks in app/station_checks.py: A "barely moved" (a day whose hourly values vary by under 3% of their mean), B "same value for 12+ hours" and C "zero for 12+ hours".
Output web/public/city-packs/jharkhand/station_status.json, for the two stations inside Jharkhand only (the neighbours at Asansol and Durgapur are the
test set and are not shown on the map): per pollutant, the unit, the first and last day, days with data, the day numbers each check flagged, the hours of
readings each day has (so the card can show the gaps), and the daily
mean (days with 18 or more hours; null otherwise) for the station card's chart. Day 0 is the first day of the window; days are Indian calendar days.
These are our checks of published readings, labelled as such wherever shown. A flag does not say the monitor is faulty.
"""
from __future__ import annotations

import json
import sys
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from app.station_checks import REPEAT_HOURS, daily_hours, daily_means, flat_days, ist_day, repeat_run_days, zero_run_days  # noqa: E402
from app.stuck_sensors import MIN_HOURS, STUCK_CV  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
RAW = ROOT / "ingest" / "data" / "history" / "openaq_belt"
PACK = ROOT / "web" / "public" / "city-packs" / "jharkhand"
LOCS = ROOT / "data" / "jharkhand" / "processed" / "openaq_locations.json"
JH_IDS = {5546, 3409415}  # Jorapokhar, Sardar Patel Nagar (Dhanbad): the stations inside Jharkhand
ORDER = ["pm25", "pm10", "no2", "so2", "co", "o3"]


def to_value(param: str, unit: str | None, v: float) -> float:
    if param == "co":  # same unit rule as app.hourly_readings._co_mg: the feed's "ppb" label on CO is really mg/m3
        if unit == "µg/m³":
            return v / 1000.0
        if unit == "ppm":
            return v * 1.145
    return v


def load() -> dict[tuple[int, str], dict]:
    sensors: dict[tuple[int, str], list[dict]] = defaultdict(list)
    for f in sorted(RAW.glob("*.json")):
        d = json.load(open(f))
        if d["rows"]:
            sensors[(d["location"], d["parameter"])].append(d)
    out = {}
    for key, lst in sensors.items():
        lst.sort(key=lambda d: d["rows"][-1][0])  # the sensor that reported last is applied last, so it wins a shared hour
        merged: dict[float, float] = {}
        for d in lst:
            for ts, v in d["rows"]:
                if v is None:
                    continue
                merged[datetime.fromisoformat(ts.replace("Z", "+00:00")).timestamp()] = to_value(key[1], d.get("unit"), float(v))
        if merged:
            t = np.array(sorted(merged))
            out[key] = {"ts": t, "v": np.array([merged[x] for x in t]), "name": lst[-1]["name"]}
    return out


def main() -> None:
    samples = "--samples" in sys.argv
    series = load()
    if not series:
        sys.exit("no raw files yet: run station_history.py first")
    start = datetime(2025, 11, 1, tzinfo=timezone.utc).timestamp()
    day0 = ist_day(start)
    last_ts = max(float(s["ts"][-1]) for s in series.values())
    n_days = ist_day(last_ts) - day0 + 1
    names = {o["id"]: o["name"] for o in json.load(open(LOCS))}

    print(f"window: day 0 = {datetime.fromtimestamp(day0 * 86400, timezone.utc).date()} (IST), {n_days} days; rules: A <{STUCK_CV:.0%} of mean over >={MIN_HOURS} h, B >={REPEAT_HOURS} identical hours\n")
    print(f"{'station':42} {'pol':5} {'days':>9} {'>=18h':>5} {'A flat':>7} {'B repeat':>9} {'C zero':>7} {'A%':>6} {'B%':>6} {'C%':>6}  last reading (UTC)  (% of days with any reading)")
    web = []
    for loc in sorted({k[0] for k in series}):
        pol_out, last_any = {}, 0.0
        for p in ORDER:
            s = series.get((loc, p))
            if not s:
                continue
            t, v = s["ts"], s["v"]
            a, b, z = flat_days(t, v), repeat_run_days(t, v), zero_run_days(t, v)
            means = daily_means(t, v, min_hours=18)
            days18 = len(means)
            hours = daily_hours(t, v)
            days_any = len(daily_means(t, v, min_hours=1))
            last_any = max(last_any, float(t[-1]))
            print(f"{names.get(loc, str(loc))[:42]:42} {p:5} {days_any:9d} {days18:5d} {len(a):7d} {len(b):9d} {len(z):7d} {100 * len(a) / max(days_any, 1):5.1f}% {100 * len(b) / max(days_any, 1):5.1f}% {100 * len(z) / max(days_any, 1):5.1f}%  {datetime.fromtimestamp(float(t[-1]), timezone.utc):%Y-%m-%d %H:%M}")
            pol_out[p] = {
                "unit": "mg/m³" if p == "co" else "µg/m³",
                "first_day": datetime.fromtimestamp(float(t[0]), timezone.utc).astimezone(timezone(timedelta(hours=5, minutes=30))).strftime("%Y-%m-%d"),
                "last_day": datetime.fromtimestamp(float(t[-1]), timezone.utc).astimezone(timezone(timedelta(hours=5, minutes=30))).strftime("%Y-%m-%d"),
                "days_with_data": days_any,
                "hours": [hours.get(day0 + i, 0) for i in range(n_days)],
                "flat": sorted(d - day0 for d in a),
                "repeat": sorted(d - day0 for d in b),
                "zero": sorted(d - day0 for d in z),
                "mean": [round(means[day0 + i], 2) if (day0 + i) in means else None for i in range(n_days)],
            }
            if samples and (a or b or z):
                for label, days in (("A", sorted(a)), ("B only", sorted(b - a)), ("C only", sorted(z - a))):
                    for d in days[:2]:
                        m = (np.array([ist_day(x) for x in t]) == d)
                        print(f"      sample {label} day {datetime.fromtimestamp(d * 86400, timezone.utc).date()}: " + " ".join(f"{x:g}" for x in v[m]))
        if loc in JH_IDS:
            web.append({"openaq_id": loc, "name": names.get(loc, ""), "last_reading_utc": datetime.fromtimestamp(last_any, timezone.utc).strftime("%Y-%m-%dT%H:%MZ"), "pollutants": pol_out})
        print()
    # days on which no station in the whole pull has a single reading: the gap is then in the feed or the archive, not one monitor's
    seen = {ist_day(float(x)) for s in series.values() for x in s["ts"]}
    doc = {
        "generated": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "start_day": datetime.fromtimestamp(day0 * 86400, timezone.utc).strftime("%Y-%m-%d"),
        "n_days": n_days,
        "stations_read": len({k[0] for k in series}),
        "days_no_station": [i for i in range(n_days) if (day0 + i) not in seen],
        "source": "CPCB real-time feed via OpenAQ (hourly values), read by ingest/scripts/jharkhand/station_history.py",
        "rules": {
            "A": f"barely moved: a day with {MIN_HOURS} or more hourly readings whose spread is under {STUCK_CV:.0%} of their average",
            "B": f"same value for hours: {REPEAT_HOURS} or more hours in a row with exactly the same hourly value that is not zero",
            "C": f"zero for hours: {REPEAT_HOURS} or more hours in a row reading exactly zero",
        },
        "stations": web,
    }
    (PACK / "station_status.json").write_text(json.dumps(doc, separators=(",", ":"), ensure_ascii=False))
    print(f"wrote station_status.json for {len(web)} stations ({(PACK / 'station_status.json').stat().st_size / 1024:.0f} KB)")


if __name__ == "__main__":
    main()
