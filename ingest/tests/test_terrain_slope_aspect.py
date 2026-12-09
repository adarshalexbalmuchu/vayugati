"""Slope and aspect from an elevation grid: the classes follow FAO (2006) Table 7 and the compass; a tilted plane gives its own slope and facing."""
import importlib.util
import sys
from pathlib import Path

import numpy as np

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "jharkhand" / "terrain_slope_aspect.py"
spec = importlib.util.spec_from_file_location("terrain_slope_aspect", SCRIPT)
t = importlib.util.module_from_spec(spec)
sys.modules["terrain_slope_aspect"] = t
spec.loader.exec_module(t)


def plane(rise_east=0.0, rise_north=0.0, n=9, lat=23.5):
    """An elevation grid that climbs by `rise_east` metres per metre eastwards and `rise_north` northwards (row 0 is north)."""
    dx = t.STEP * t.M_PER_DEG_LON_EQ * np.cos(np.radians(lat))
    dy = t.STEP * t.M_PER_DEG_LAT
    cols, rows = np.meshgrid(np.arange(n), np.arange(n))
    return (rise_east * cols * dx - rise_north * rows * dy + 500).astype(np.float64), lat + n * t.STEP / 2


def test_steepness_classes_use_the_fao_boundaries_with_the_flattest_four_combined():
    pct = np.array([0.0, 1.9, 2.0, 4.9, 5.0, 9.9, 10.0, 14.9, 15.0, 29.9, 30.0, 59.9, 60.0, 400.0])
    assert list(t.slope_class(pct)) == [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6]
    assert t.SLOPE_BREAKS == [2.0, 5.0, 10.0, 15.0, 30.0, 60.0]
    assert len(t.SLOPE_CLASSES) == 7


def test_aspect_is_the_compass_direction_in_45_degree_sectors():
    az = np.array([0, 22.4, 22.6, 90, 135, 180, 225, 270, 315, 337.4, 337.6, 359.9])
    assert list(t.aspect_index(az)) == [0, 0, 1, 2, 3, 4, 5, 6, 7, 7, 0, 0]
    assert [n for n, _ in t.ASPECT_CLASSES] == ["North", "North-east", "East", "South-east", "South", "South-west", "West", "North-west"]


def test_ground_that_falls_towards_the_east_faces_east_with_the_right_slope():
    dem, north = plane(rise_east=-0.10)  # falls 10 m per 100 m going east
    slope, az = t.horn(dem, north)
    mid = (4, 4)
    assert abs(slope[mid] - 10.0) < 0.05
    assert abs(az[mid] - 90.0) < 0.5


def test_ground_that_falls_towards_the_south_faces_south_and_the_north_slope_faces_north():
    dem, north = plane(rise_north=0.08)  # climbs northwards, so it falls southwards
    slope, az = t.horn(dem, north)
    assert abs(slope[4, 4] - 8.0) < 0.05 and abs(az[4, 4] - 180.0) < 0.5
    dem, north = plane(rise_north=-0.08)
    slope, az = t.horn(dem, north)
    assert abs(az[4, 4] - 0.0) < 0.5 or abs(az[4, 4] - 360.0) < 0.5


def test_a_diagonal_fall_faces_the_diagonal_direction():
    dem, north = plane(rise_east=-0.05, rise_north=0.05)  # falls towards the south-east
    slope, az = t.horn(dem, north)
    assert abs(az[4, 4] - 135.0) < 1.0


def test_level_ground_has_no_slope():
    dem, north = plane()
    slope, _ = t.horn(dem, north)
    assert float(slope[4, 4]) == 0.0
