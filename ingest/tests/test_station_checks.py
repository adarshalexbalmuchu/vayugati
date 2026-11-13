from datetime import datetime, timedelta, timezone

from app.station_checks import REPEAT_HOURS, daily_means, flat_days, ist_day, repeat_run_days, zero_run_days

IST = timezone(timedelta(hours=5, minutes=30))


def hours(day: tuple[int, int, int], values: list[float], start_hour: int = 0):
    """(epoch seconds, value) for consecutive hours of an IST day, starting at start_hour."""
    t0 = datetime(*day, start_hour, tzinfo=IST)
    return [((t0 + timedelta(hours=i)).timestamp(), v) for i, v in enumerate(values)]


def split(rows):
    return [r[0] for r in rows], [r[1] for r in rows]


def test_ist_day_rolls_over_at_indian_midnight_not_utc():
    # 18:29 UTC is 23:59 IST (same day); 18:30 UTC is 00:00 IST (next day)
    a = datetime(2026, 11, 1, 18, 29, tzinfo=timezone.utc).timestamp()
    b = datetime(2026, 11, 1, 18, 30, tzinfo=timezone.utc).timestamp()
    assert ist_day(b) == ist_day(a) + 1


def test_a_flat_day_is_flagged_and_a_varying_day_is_not():
    flat = hours((2026, 11, 1), [100.0 + (i % 2) * 0.5 for i in range(24)])  # jitters by 0.5 on 100
    varying = hours((2026, 11, 2), [80 + 40 * (i / 23) for i in range(24)])
    ts, vs = split(flat + varying)
    assert flat_days(ts, vs) == {ist_day(flat[0][0])}


def test_too_few_hours_is_not_enough_to_flag():
    ts, vs = split(hours((2026, 11, 1), [50.0] * 10))
    assert flat_days(ts, vs) == set()


def test_a_run_of_identical_hours_is_flagged_on_every_day_it_touches():
    rows = hours((2026, 11, 1), [30.0 + i for i in range(10)])  # 0-9 h varying
    rows += hours((2026, 11, 1), [55.0] * 20, start_hour=10)  # 10 h on day 1 to 05 h on day 2: 20 identical hours
    rows += hours((2026, 11, 2), [20.0 + i for i in range(10)], start_hour=6)
    ts, vs = split(rows)
    assert repeat_run_days(ts, vs) == {ist_day(rows[0][0]), ist_day(rows[0][0]) + 1}


def test_a_run_shorter_than_the_limit_is_not_flagged():
    rows = hours((2026, 11, 1), [10.0, 20.0] + [40.0] * (REPEAT_HOURS - 1) + [70.0, 90.0])
    ts, vs = split(rows)
    assert repeat_run_days(ts, vs) == set()


def test_identical_values_either_side_of_a_gap_are_not_one_run():
    rows = hours((2026, 11, 1), [40.0] * 8) + hours((2026, 11, 1), [40.0] * 8, start_hour=12)  # 4 h missing between
    ts, vs = split(rows)
    assert repeat_run_days(ts, vs) == set()


def test_duplicates_and_missing_values_are_ignored():
    rows = hours((2026, 11, 1), [60.0 + i for i in range(24)])
    ts, vs = split(rows + [rows[3]])
    vs[5] = float("nan")
    means = daily_means(ts, vs)
    assert list(means) == [ist_day(rows[0][0])]
    assert abs(means[ist_day(rows[0][0])] - (sum(60.0 + i for i in range(24) if i != 5) / 23)) < 1e-9


def test_a_run_of_zeros_is_check_c_not_check_b():
    rows = hours((2026, 11, 1), [30.0 + i for i in range(6)] + [0.0] * 14 + [41.0, 52.0, 63.0, 74.0])
    ts, vs = split(rows)
    assert zero_run_days(ts, vs) == {ist_day(rows[0][0])}
    assert repeat_run_days(ts, vs) == set()


def test_a_run_of_one_non_zero_value_is_check_b_not_check_c():
    rows = hours((2026, 11, 1), [30.0 + i for i in range(6)] + [7.5] * 14 + [41.0, 52.0, 63.0, 74.0])
    ts, vs = split(rows)
    assert repeat_run_days(ts, vs) == {ist_day(rows[0][0])}
    assert zero_run_days(ts, vs) == set()
