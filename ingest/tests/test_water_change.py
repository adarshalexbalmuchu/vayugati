"""The surface water comparison pictures: block counting, and (when the JRC tile is downloaded) the checks against the Dams register that justify using permanent water."""
import importlib.util
import json
from pathlib import Path

import numpy as np
import pytest

SPEC = importlib.util.spec_from_file_location("water_change", Path(__file__).resolve().parents[1] / "scripts" / "jharkhand" / "water_change.py")
wc = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(wc)
ROOT = Path(__file__).resolve().parents[2]


def test_blocks_count_pixels_of_a_class_in_3_by_3_blocks():
    a = np.zeros((6, 6), dtype=np.uint8)
    a[0:2, 0:2] = 1  # 4 pixels in the first block
    a[5, 5] = 1      # 1 pixel in the last block
    b = wc.blocks(a == 1)
    assert b.shape == (2, 2)
    assert b[0, 0] == 4 and b[1, 1] == 1 and b[0, 1] == 0


TIF = wc.SRC


@pytest.mark.skipif(not TIF.exists(), reason="JRC transitions tile not downloaded")
def test_dams_completed_since_1992_show_new_permanent_water_and_older_ones_do_not():
    import rasterio
    from rasterio.windows import Window
    dams = {f["properties"]["name"]: f for f in json.loads((ROOT / "web" / "public" / "city-packs" / "jharkhand" / "dams.geojson").read_text())["features"]}
    half = int(3000 / (0.00025 * 111320))
    with rasterio.open(TIF) as ds:
        def count(name, cls):
            x, y = dams[name]["geometry"]["coordinates"]
            r = ds.index(x, y)
            a = ds.read(1, window=Window(r[1] - half, r[0] - half, 2 * half, 2 * half))
            return int((a == cls).sum())
        for new in ("Chandil", "Kansjore", "Panchkhero", "Dhansingtoli"):
            assert count(new, 2) > 1000, new  # new permanent water
        for old in ("Tilaiya", "Konar", "Maithon"):
            assert count(old, 1) > 5000 and count(old, 2) < 200, old  # permanent water at both ends, nothing new
