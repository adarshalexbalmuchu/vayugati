"""The Topographic Wetness Index pipeline on small made-up landscapes whose answer is known."""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pytest

pytest.importorskip("numba")
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts" / "jharkhand"))
import terrain_wetness as tw  # noqa: E402

NORTH = 24.0  # a grid near Ranchi; cells are 3 arc-seconds


def grid_m(dem):
    h, w = dem.shape
    lat = NORTH - (np.arange(h) + 0.5) * tw.tsa.STEP
    dx = tw.tsa.STEP * tw.tsa.M_PER_DEG_LON_EQ * np.cos(np.radians(lat))
    return dx, tw.tsa.STEP * tw.tsa.M_PER_DEG_LAT


def test_depressions_are_filled_so_every_inner_cell_has_a_way_down():
    dem = np.full((9, 9), 10.0)
    dem[4, 4] = 2.0  # a pit
    out = tw.fill_epsilon(dem, 1e-5)
    assert out[4, 4] >= 10.0
    assert (out >= dem).all()
    facet, _, _ = tw.dinf_direction(out, *grid_m(out))
    assert (facet[1:-1, 1:-1] >= 0).all()


def test_ground_falling_south_sends_all_its_water_south_and_the_area_adds_up():
    h, w = 40, 40
    dem = np.repeat((100.0 - np.arange(h) * 0.5)[:, None], w, axis=1)  # falls to the south at 0.5 m per cell
    twi, acc, slope = tw.wetness_index(dem, NORTH)
    dx, dy = grid_m(dem)
    # a column mid-grid: the area grows by one cell's area per row (no spreading on a plane)
    col = acc[:, 20]
    assert col[30] > col[10] > 0
    assert col[30] / col[10] == pytest.approx(31 / 11, rel=0.02)
    assert slope[20, 20] == pytest.approx(0.5 / dy, rel=0.01)
    # the index rises down the slope, as more water arrives over the same gradient
    assert twi[30, 20] > twi[10, 20]


def test_a_valley_collects_and_a_ridge_does_not():
    h, w = 41, 41
    x = np.abs(np.arange(w) - 20)[None, :]
    dem = 100.0 + 2.0 * x - 0.3 * np.arange(h)[:, None]  # a V-shaped valley along column 20, falling south
    twi, _, _ = tw.wetness_index(dem, NORTH)
    assert twi[30, 20] > twi[30, 28] + 1.0  # floor wetter than the hillside by more than one index unit
    ridge = 100.0 - 2.0 * x - 0.3 * np.arange(h)[:, None]  # the same shape upside down: a ridge
    twi_r, _, _ = tw.wetness_index(ridge, NORTH)
    assert twi_r[30, 20] < twi[30, 20]


def test_dinf_spreads_water_from_a_diagonal_slope_over_two_neighbours():
    h = w = 31
    r, c = np.mgrid[0:h, 0:w]
    dem = 100.0 - 0.4 * (r + c) * 0.5 - 0.1 * r  # falls to the south-east, not exactly on the diagonal
    dx, dy = grid_m(dem)
    facet, share, _ = tw.dinf_direction(tw.fill_epsilon(dem, 1e-5), dx, dy)
    assert 0.0 < share[15, 15] < 1.0  # between two neighbours: this is what D8 cannot do


def test_classes_are_equal_steps_with_open_ends():
    twi = np.array([3.0, 5.99, 6.0, 7.9, 8.0, 15.9, 16.0, 25.0])
    assert tw.wetness_class(twi).tolist() == [0, 0, 1, 1, 2, 5, 6, 6]
    assert len(tw.WETNESS_CLASSES) == 7
