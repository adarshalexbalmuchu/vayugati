"""Scheduled Tribe and Scheduled Caste counts (scripts/jharkhand/caste_tribe.py): reading a district's Census table."""
import sys
from pathlib import Path

import pytest

Workbook = pytest.importorskip("openpyxl").Workbook  # only the build scripts need it
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts" / "jharkhand"))
import caste_tribe as c  # noqa: E402

HEAD = ["State", "District", "Town/Village", "Level", "Name", "TRU", "TOT_P", "P_SC", "P_ST"]


def table(path, rows):
    book = Workbook()
    book.active.append(HEAD)
    for level, code, name, tru, *counts in rows:
        book.active.append(["20", "364", code, level, name, tru, *counts])
    book.save(path)
    return path


ROWS = [
    ("DISTRICT", "000000", "Simdega", "Total", 300, 30, 150),
    ("DISTRICT", "000000", "Simdega", "Rural", 200, 20, 100),
    ("SUB-DISTRICT", "000000", "Bano", "Total", 300, 30, 150),
    ("VILLAGE", "376396", "Hathabhanri", "Rural", 200, 20, 100),
    ("TOWN", "801234", "Simdega (NP)", "Urban", 100, 10, 50),
    ("WARD", "801234", "Simdega WARD NO.-0001", "Urban", 100, 10, 50),
]


def test_takes_villages_and_towns_once_and_not_wards(tmp_path):
    got = c.read_district(table(tmp_path / "a.xlsx", ROWS))
    assert got["counts"] == [300, 30, 150]
    assert got["villages"] == {"376396": [200, 20, 100]}
    assert got["towns"] == [("Simdega (NP)", [100, 10, 50])]


def test_a_town_printed_with_and_without_its_outgrowths_is_added_once_and_both_can_be_matched(tmp_path):
    rows = [*ROWS, ("TOWN", "801234", "Simdega (NP + OG)", "Urban", 100, 10, 50)]
    rows[4] = ("TOWN", "801234", "Simdega (NP)", "Urban", 90, 9, 45)
    got = c.read_district(table(tmp_path / "d.xlsx", rows))
    assert [t[1][0] for t in got["towns"]] == [90, 100]


def test_stops_if_the_parts_do_not_add_up_or_a_row_is_impossible(tmp_path):
    short = [r for r in ROWS if r[0] != "TOWN"]
    with pytest.raises(ValueError, match="add up"):
        c.read_district(table(tmp_path / "b.xlsx", short))
    bad = [*ROWS[:3], ("VILLAGE", "376396", "Hathabhanri", "Rural", 200, 150, 100), *ROWS[4:]]
    with pytest.raises(ValueError, match="more Scheduled"):
        c.read_district(table(tmp_path / "c.xlsx", bad))


def test_towns_are_matched_by_their_total_and_name():
    districts = {"A": {"towns": [("Alpha (NP)", [100, 1, 2]), ("Beta (CT)", [100, 3, 4]), ("Gamma (CT)", [70, 5, 6])]}}
    places = [{"kind": "town", "name": "Beta", "pop": 100, "district": "A"}, {"kind": "town", "name": "Gamma", "pop": 70, "district": "A"},
              {"kind": "town", "name": "Delta", "pop": 5, "district": "A"}, {"kind": "village", "name": "Gamma", "pop": 70}]
    assert c.town_keys(districts, places) == {"Beta|A": [100, 3, 4], "Gamma|A": [70, 5, 6]}
