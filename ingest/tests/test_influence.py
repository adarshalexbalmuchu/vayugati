import numpy as np

from app.influence import MIN_X, class_table, kernel, offsets_m, rank_agreement, wind_classes


def _pair(east_m: float, north_m: float):
    src = np.array([[86.0, 23.0]])
    rec = np.array([[86.0 + east_m / (111320.0 * np.cos(np.radians(23.0))), 23.0 + north_m / 111320.0]])
    return offsets_m(src, rec)


def test_only_a_downwind_place_gets_influence():
    dx, dy = _pair(10_000, 0)  # receptor 10 km east
    assert kernel(dx, dy, 90.0, 3.0)[0, 0] > 0        # wind toward east
    assert kernel(dx, dy, 270.0, 3.0)[0, 0] == 0      # wind toward west: upwind
    assert kernel(dx, dy, 0.0, 3.0)[0, 0] < 1e-12 * kernel(dx, dy, 90.0, 3.0)[0, 0]  # toward north: far off the plume axis


def test_wind_speed_halves_influence_and_floor_applies():
    dx, dy = _pair(5_000, 0)
    assert np.isclose(kernel(dx, dy, 90.0, 2.0)[0, 0] * 2, kernel(dx, dy, 90.0, 1.0)[0, 0])
    assert kernel(dx, dy, 90.0, 0.2)[0, 0] == kernel(dx, dy, 90.0, 1.0)[0, 0]  # 1 m/s floor


def test_decays_with_distance_on_the_axis_and_clamps_near_the_source():
    near, far = _pair(2_000, 0), _pair(20_000, 0)
    assert kernel(*near, 90.0, 3.0)[0, 0] > kernel(*far, 90.0, 3.0)[0, 0]
    tiny = _pair(50, 0)
    assert np.isfinite(kernel(*tiny, 90.0, 3.0)[0, 0])
    assert kernel(*tiny, 90.0, 3.0)[0, 0] < 1e-3  # clamped to MIN_X, not infinite
    assert MIN_X == 500.0


def test_beyond_150_km_is_zero():
    assert kernel(*_pair(160_000, 0), 90.0, 3.0)[0, 0] == 0.0


def test_a_rotation_of_wind_and_geometry_gives_the_same_value():
    a = kernel(*_pair(8_000, 0), 90.0, 3.0)[0, 0]
    b = kernel(*_pair(0, 8_000), 0.0, 3.0)[0, 0]
    assert np.isclose(a, b, rtol=2e-3)


def test_class_table_matches_direct_sum():
    src = np.array([[86.0, 23.0], [86.1, 23.05]])
    rec = np.array([[86.2, 23.0], [86.0, 23.2]])
    dx, dy = offsets_m(src, rec)
    keys, inv = wind_classes(np.array([270.0, 270.0, 180.0]), np.array([3.0, 3.0, 2.0]))
    t = class_table(keys, dx, dy, {"all": np.ones(2)})["all"]
    direct = kernel(dx, dy, 90.0, 3.0).sum(axis=0)
    assert np.allclose(t[inv[0]], direct)
    assert inv[0] == inv[1] != inv[2]


def test_rank_agreement():
    assert rank_agreement(np.array([1, 2, 3, 4.0]), np.array([10, 20, 30, 40.0])) == 1.0
    assert rank_agreement(np.array([1, 2, 3, 4.0]), np.array([4, 3, 2, 1.0])) == -1.0
    assert rank_agreement(np.array([1, 2, 3.0]), np.array([1, 2, 3.0])) is None
    assert rank_agreement(np.array([1, 2, 3, np.nan, 5.0]), np.array([1, 2, 3, 4, 5.0])) == 1.0
