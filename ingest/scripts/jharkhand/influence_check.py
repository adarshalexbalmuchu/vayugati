"""Does the wind-based influence rank the belt's monitors the way their PM readings do? (the Phase 2 gate; no map output)

Run:  cd ingest && .venv/bin/python -I scripts/jharkhand/influence_check.py

Pre-declared primary setting (fixed before looking at any result): Briggs open-country curves, neutral class D, wind floor 1 m/s, every operating coal mine
and coal plant in the box weighted equally. Test: for each day on which at least 6 of the 9 continuous stations have a trustworthy daily PM2.5 mean (18 or
more hourly values and not flagged by the Phase 1 checks A, B or C), take the rank correlation (Spearman) across stations between the observed daily mean
and the model's daily mean influence at the stations. The score is the median of those daily correlations. Null: the same observed day paired with the model
of 200 random other days (same calendar year window), which keeps the stations' fixed positions but breaks the wind link. If the real median is not above
the null's top 5%, the model has no skill at this test. Variants (urban curves, day/night C/E, floor 0.5, size weights, mines only, plants only, PM10) are
shown after the primary result and do not change the verdict.
"""
from __future__ import annotations

import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parents[1]))
import belt_wind  # noqa: E402
import station_status  # noqa: E402
from app.influence import class_table, offsets_m, rank_agreement, wind_classes  # noqa: E402
from app.station_checks import flat_days, ist_day, repeat_run_days, zero_run_days  # noqa: E402

ROOT = HERE.parents[2]
SOURCES = json.load(open(ROOT / "ingest" / "data" / "influence" / "sources_belt.json"))
IST = 19800


def wind_hours():
    rows = belt_wind.load(2025)
    t = np.array([datetime.fromisoformat(r[0]).replace(tzinfo=timezone(timedelta(hours=5, minutes=30))).timestamp() for r in rows])
    return t, np.array([r[1] for r in rows], dtype=float), np.array([r[2] for r in rows], dtype=float)


def stations():
    locs = {o["id"]: o for o in json.load(open(station_status.LOCS))}
    series = station_status.load()
    ids = sorted({k[0] for k in series})
    return ids, locs, series


def daily_obs(series, loc, pol, day0, n_days):
    """Daily means (days with 18+ hourly values, none of the Phase 1 flags) as an array of length n_days, NaN elsewhere."""
    s = series.get((loc, pol))
    out = np.full(n_days, np.nan)
    if not s:
        return out
    t, v = s["ts"], s["v"]
    bad = flat_days(t, v) | repeat_run_days(t, v) | zero_run_days(t, v)
    days = np.array([ist_day(x) for x in t])
    for d in np.unique(days):
        if d in bad or not (0 <= d - day0 < n_days):
            continue
        m = days == d
        if m.sum() >= 18:
            out[d - day0] = v[m].mean()
    return out


def model_daily(wt, ws, wd, rec, weights, terrain="rural", stab="D", floor_note=None):
    src = np.array([[s["lon"], s["lat"]] for s in SOURCES])
    dx, dy = offsets_m(src, rec)
    night = None
    if stab == "CE":
        hr = ((wt + IST) // 3600 % 24).astype(int)  # hour of IST day
        night = (hr < 6) | (hr >= 18)
    keys, inv = wind_classes(wd, ws, night)
    tab = class_table(keys, dx, dy, weights, terrain, stab)
    return {n: tab[n][inv] for n in weights}  # hourly [H, R]


def to_daily(wt, hourly, day0, n_days):
    days = (wt + IST) // 86400 - day0
    out = np.full((n_days, hourly.shape[1]), np.nan)
    for d in range(n_days):
        m = days == d
        if m.sum() >= 18:
            out[d] = hourly[m].mean(axis=0)
    return out


def score(obs, mod, rng, n_null=200, min_st=6):
    """obs, mod: [days, stations]. Returns median daily Spearman, share of days positive, n days, and the null's 95th percentile of that median."""
    days = [d for d in range(obs.shape[0]) if (~np.isnan(obs[d]) & ~np.isnan(mod[d])).sum() >= min_st]
    real = [rank_agreement(obs[d], mod[d]) for d in days]
    real = [r for r in real if r is not None]
    valid = [d for d in range(mod.shape[0]) if not np.isnan(mod[d]).all()]
    nulls = []
    for _ in range(n_null):
        rs = []
        for d in days:
            o = rng.choice(valid)
            r = rank_agreement(obs[d], mod[o])
            if r is not None:
                rs.append(r)
        nulls.append(np.median(rs))
    return float(np.median(real)), float(np.mean(np.array(real) > 0)), len(real), float(np.percentile(nulls, 95)), float(np.mean(nulls))


def direction_test(wt, ws, wd, rec, ids, locs, series, w_unit, rng):
    """Per station: Spearman between (a) the model's direction factor, log(model influence x wind speed), and (b) the hourly log PM2.5 after removing
    its mean for each month and hour of day and its linear dependence on log wind speed. Null: the direction factor shifted by a random whole number
    of days (7 to 300), keeping its own daily cycle but breaking the link to the observed hours."""
    mh = model_daily(wt, ws, wd, rec, {"all": w_unit})["all"]
    fac = np.log(np.maximum(mh, 1e-30)) + np.log(np.maximum(ws, 1.0))[:, None]
    fac[mh <= 0] = np.nan
    idx_of = {int(t // 3600): i for i, t in enumerate(wt)}
    out = []
    for j, loc in enumerate(ids):
        s = series.get((loc, "pm25"))
        if not s:
            continue
        hi, y = [], []
        for ts, v in zip(s["ts"], s["v"]):
            k = idx_of.get(int(round((ts + 1800 + IST) / 3600.0)) - 0)  # ERA5 hour nearest the middle of the observed hour (wt are IST epoch seconds = UTC epoch)
            if k is not None and v > 0:
                hi.append(k)
                y.append(np.log(v))
        hi, y = np.array(hi), np.array(y)
        if len(y) < 500:
            continue
        month = np.array([datetime.fromtimestamp(wt[k], timezone.utc).month for k in hi])
        hour = ((wt[hi] + IST) // 3600 % 24).astype(int)
        grp = month * 24 + hour
        for g in np.unique(grp):
            m = grp == g
            y[m] -= y[m].mean()
        lu = np.log(np.maximum(ws[hi], 1.0))
        b = np.polyfit(lu, y, 1)
        y = y - np.polyval(b, lu)
        f = fac[hi, j]
        ok = ~np.isnan(f)
        r = rank_agreement(y[ok], f[ok])
        nulls = []
        for _ in range(100):
            sh = int(rng.integers(7, 300)) * 24
            f2 = fac[(hi + sh) % len(wt), j]
            ok2 = ~np.isnan(f2)
            rr = rank_agreement(y[ok2], f2[ok2])
            if rr is not None:
                nulls.append(rr)
        out.append((locs[loc]["name"][:30], r, float(np.percentile(nulls, 5)), float(np.percentile(nulls, 95)), len(y)))
        print(f"  {locs[loc]['name'][:30]:30} hours {len(y):5d}  rho {r:+.3f}   null 5-95%: [{out[-1][2]:+.3f}, {out[-1][3]:+.3f}]  {'ABOVE' if r > out[-1][3] else ('BELOW' if r < out[-1][2] else 'inside')}")
    print(f"  stations above null: {sum(1 for o in out if o[1] > o[3])} of {len(out)}; below: {sum(1 for o in out if o[1] < o[2])}")


def main() -> None:
    wt, ws, wd = wind_hours()
    ids, locs, series = stations()
    rec = np.array([[locs[i]["lng"], locs[i]["lat"]] for i in ids])
    day0 = ist_day(datetime(2025, 11, 1, tzinfo=timezone.utc).timestamp())
    n_days = int((wt[-1] + IST) // 86400 - day0) + 1
    print(f"{len(ids)} stations, {n_days} days from 2025-11-01, wind to {datetime.fromtimestamp(wt[-1], timezone.utc):%Y-%m-%d}, {len(SOURCES)} sources")
    print("stations:", "; ".join(f"{locs[i]['name'][:28]} ({locs[i]['lat']:.3f},{locs[i]['lng']:.3f})" for i in ids))
    w_unit = np.ones(len(SOURCES))
    is_mine = np.array([s["kind"] == "coal_mine" for s in SOURCES])
    size = np.array([float(s.get("output_mt") or s.get("capacity_mtpa") or 1.0) if s["kind"] == "coal_mine" else float(s["operating_mw"]) for s in SOURCES])
    rng = np.random.default_rng(7)

    def run(label, pol="pm25", terrain="rural", stab="D", weights=None, **kw):
        wts = weights if weights is not None else {"all": w_unit}
        mh = model_daily(wt, ws, wd, rec, wts, terrain, stab)
        n = list(wts)[0]
        md = to_daily(wt, mh[n], day0, n_days)
        ob = np.column_stack([daily_obs(series, i, pol, day0, n_days) for i in ids])
        r = score(ob, md, rng)
        print(f"{label:46} {pol:5} median rho {r[0]:+.3f}  days rho>0 {r[1]:.0%}  days {r[2]:4d}  null mean {r[4]:+.3f}  null 95th {r[3]:+.3f}  {'ABOVE null' if r[0] > r[3] else 'not above null'}")
        return r

    print("\nPRIMARY (fixed in advance)")
    run("rural D, floor 1, all sources equal")
    print("\nVARIANTS (do not change the verdict)")
    run("urban D", terrain="urban")
    run("rural C day / E night", stab="CE")
    run("mines only", weights={"m": is_mine.astype(float)})
    run("plants only", weights={"p": (~is_mine).astype(float)})
    run("sized weights, mines only (output Mt)", weights={"m": np.where(is_mine, size, 0.0)})
    run("sized weights, plants only (MW)", weights={"p": np.where(~is_mine, size, 0.0)})
    run("rural D, PM10", pol="pm10")
    print("\nPOWER: can this test see a real signal? Synthetic 'observed' = model x lognormal noise (sigma s) x a fixed offset per station")
    mh = model_daily(wt, ws, wd, rec, {"all": w_unit})["all"]
    md = to_daily(wt, mh, day0, n_days)
    real_ob = np.column_stack([daily_obs(series, i, "pm25", day0, n_days) for i in ids])
    for s in (0.25, 0.5, 1.0, 1.5):
        off = rng.normal(0, 0.3, len(ids))
        fake = np.where(np.isnan(real_ob), np.nan, md * np.exp(rng.normal(0, s, md.shape) + off))
        r = score(fake, md, rng, n_null=100)
        print(f"  noise sigma {s:4.2f} (real PM2.5 day-to-day spread differs): median rho {r[0]:+.3f}, null 95th {r[3]:+.3f}")
    print("\nDIRECTION TEST (hourly, per station): does the wind-direction factor of the model explain PM2.5 beyond wind speed and time of day?")
    direction_test(wt, ws, wd, rec, ids, locs, series, w_unit, rng)


if __name__ == "__main__":
    main()
