"""The mineral of a mine outline comes only from a stated source tag, never from a guess."""
import importlib.util
from pathlib import Path

SPEC = importlib.util.spec_from_file_location("mining_footprints", Path(__file__).resolve().parents[1] / "scripts" / "jharkhand" / "mining_footprints.py")
mf = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(mf)


def test_stated_minerals_map_to_classes():
    assert mf.mineral_of("iron_ore") == "iron_ore"
    assert mf.mineral_of("aggregate") == "stone"
    assert mf.mineral_of("clay") == "clay"
    assert mf.mineral_of("copper;uranium") == "uranium"  # both belong to one class


def test_missing_or_mixed_is_unknown():
    assert mf.mineral_of("") == "unknown"
    assert mf.mineral_of("coal;clay") == "unknown"
    assert mf.mineral_of("gold") == "unknown"  # a mineral the layer has no class for is not forced into another


def test_the_plateau_outline_is_dropped_by_size():
    assert mf.MAX_KM2 == 100.0  # the 150 km2 Lohardaga/Gumla laterite outline is over it, the next largest (35 km2) is not
