"""The raster images of the Jharkhand map must be re-spaced to Web Mercator rows (MapLibre stretches an image source linearly in Mercator y)."""
import importlib.util
from pathlib import Path

import numpy as np

SPEC = importlib.util.spec_from_file_location("open_rasters", Path(__file__).resolve().parents[1] / "scripts" / "jharkhand" / "open_rasters.py")
raster = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(raster)


def test_rows_follow_web_mercator():
    h = 4504
    lat = raster.N - (np.arange(h) + 0.5) / h * (raster.N - raster.S)  # the latitude each source row stands for
    out = raster.to_web_mercator(lat[:, None].copy())[:, 0]  # each output row now holds the latitude of the row it was taken from
    yn, ys = raster.merc_y(raster.N), raster.merc_y(raster.S)
    for frac in (0.1, 0.5, 0.9):  # where MapLibre draws output row r: a fraction of the way down in Mercator y
        r = int(frac * h)
        shown_lat = np.degrees(2 * np.arctan(np.exp(yn - (r + 0.5) / h * (yn - ys))) - np.pi / 2)
        assert abs(out[r] - shown_lat) < 0.0008  # within one 90 m row, where the unfixed image was off by up to 0.011 degrees


def test_without_the_fix_the_middle_is_far_off():
    h = 4504
    lat = raster.N - (np.arange(h) + 0.5) / h * (raster.N - raster.S)
    yn, ys = raster.merc_y(raster.N), raster.merc_y(raster.S)
    r = h // 2
    shown_lat = np.degrees(2 * np.arctan(np.exp(yn - (r + 0.5) / h * (yn - ys))) - np.pi / 2)
    assert abs(lat[r] - shown_lat) > 0.008  # about a kilometre: the bug the fix removes
