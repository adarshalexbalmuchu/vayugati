"""Two checks that mark suspect stretches in a station's hourly readings. They flag; they never delete, and they never say a monitor is faulty.

Why flags and not a verdict: the EPA's Best Practices for Review and Validation of Ambient Air Monitoring Data (EPA-454/B-21-007, Aug 2021, Level 0
review) lists "stuck or repeating identical values for more than a few hours/days" as something to flag as suspect and investigate, with no number.
Kaffashzadeh (AMT 16, 3085, 2023) finds no universal threshold and warns that some constant runs are genuine (zeros near the detection limit, a value
at a daily extreme) and that identical values either side of a gap must not be read as one run. So both numbers below are ours, they are stated wherever
a result is shown, and a flag is a prompt to look at the readings, not a finding about the instrument.

Days are Indian calendar days (IST, UTC+5:30), counted from the hour a reading starts.

Check A, "barely moved": a day with at least MIN_HOURS hourly readings whose standard deviation is under STUCK_CV (3%) of its mean. This is the rule the
ward model already uses (stuck_sensors.py), applied to calendar days. At 37 Delhi stations it flagged 0.1% (PM) to 1.9% (SO2) of station-days.
Check B, "same value for hours": a run of REPEAT_HOURS (12) or more consecutive hours with exactly the same non-zero hourly value. A gap breaks a run. Every
day the run touches is flagged. Check A finds a whole day that is flat or jittering, B finds a freeze that lasts part of a day.
Check C, "zero for hours": the same, for a run of exactly 0. Kept apart from B because a zero is not like another value: it can be a placeholder for a feed
that is down, or a reading clipped at the bottom of the range, and Kaffashzadeh finds zero runs are often genuine in some pollutants. C says only that the
reading was exactly zero for hours.
"""

from __future__ import annotations

import numpy as np

from .stuck_sensors import MIN_HOURS, STUCK_CV

REPEAT_HOURS = 12
IST_OFFSET_S = 5 * 3600 + 1800
DAY_S = 86400
HOUR_S = 3600


def ist_day(ts: float) -> int:
    """Day number (days since 1970-01-01, India time) of an epoch second."""
    return int((ts + IST_OFFSET_S) // DAY_S)


def _clean(ts, values) -> tuple[np.ndarray, np.ndarray]:
    """Sorted, one value per hour start (the last one wins), no missing values."""
    t = np.asarray(ts, dtype=float)
    v = np.asarray(values, dtype=float)
    ok = ~np.isnan(v)
    t, v = t[ok], v[ok]
    order = np.argsort(t, kind="stable")
    t, v = t[order], v[order]
    if len(t) > 1:
        keep = np.append(t[1:] != t[:-1], True)
        t, v = t[keep], v[keep]
    return t, v


def flat_days(ts, values, cv: float = STUCK_CV, min_hours: int = MIN_HOURS) -> set[int]:
    """Check A. Day numbers whose hourly values barely moved."""
    t, v = _clean(ts, values)
    days = ((t + IST_OFFSET_S) // DAY_S).astype(int)
    out: set[int] = set()
    for d in np.unique(days):
        x = v[days == d]
        if len(x) >= min_hours and x.mean() > 0 and x.std() < cv * x.mean():
            out.add(int(d))
    return out


def _run_days(ts, values, run: int, zero: bool) -> set[int]:
    """Day numbers touched by a run of `run` or more consecutive hours with the same value; zero runs only if `zero`, else non-zero runs only."""
    t, v = _clean(ts, values)
    out: set[int] = set()
    i, n = 0, len(t)
    while i < n:
        j = i
        while j + 1 < n and t[j + 1] - t[j] == HOUR_S and v[j + 1] == v[i]:
            j += 1
        if j - i + 1 >= run and (v[i] == 0) == zero:
            for k in range(i, j + 1):
                out.add(ist_day(t[k]))
        i = j + 1
    return out


def repeat_run_days(ts, values, run: int = REPEAT_HOURS) -> set[int]:
    """Check B. Day numbers touched by a run of `run` or more consecutive hours with the same non-zero value."""
    return _run_days(ts, values, run, zero=False)


def zero_run_days(ts, values, run: int = REPEAT_HOURS) -> set[int]:
    """Check C. Day numbers touched by a run of `run` or more consecutive hours reading exactly zero."""
    return _run_days(ts, values, run, zero=True)


def daily_hours(ts, values) -> dict[int, int]:
    """How many hourly values each day number has."""
    t, _ = _clean(ts, values)
    days, counts = np.unique(((t + IST_OFFSET_S) // DAY_S).astype(int), return_counts=True)
    return {int(d): int(n) for d, n in zip(days, counts)}


def daily_means(ts, values, min_hours: int = 1) -> dict[int, float]:
    """Mean of the hourly values per day number, for days with at least min_hours values."""
    t, v = _clean(ts, values)
    days = ((t + IST_OFFSET_S) // DAY_S).astype(int)
    return {int(d): float(v[days == d].mean()) for d in np.unique(days) if (days == d).sum() >= min_hours}
