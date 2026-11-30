"""Ground water tested for fluoride and nitrate (scripts/jharkhand/water_quality.py): reading the tables, and the published file."""
import json
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "ingest" / "scripts" / "jharkhand"))
import water_quality as w  # noqa: E402

PUBLISHED = json.loads((ROOT / "web" / "public" / "city-packs" / "jharkhand" / "waterquality.geojson").read_text())


def row(n, **values):
    base = {"n": n, "name": "A", "well": "DW", "lat": 23.5, "lon": 85.3, "ec": 1000.0, "th": 249.7 + 41.18, "ca": 100.0, "mg": 10.0,
            "no3": 10.0, "f": 0.5, "tds": 650.0}
    return {**base, **values}


# two samples in each season, laid out as pdftotext gives them: latitude first in one table, longitude first in the other
BOOK = """
ANNEXURE 8
 1   Latehar   Manika    Manika     HP   23.8503   84.34.58  7.45 1000 291 100 10 56 4 0 378 202 47.5 50 0.96 650
 2   Hazaribagh  Barkagaon  Urimari   DW  24.6948  85.3096   7.4 1000 291 100 10 56 4 0 378 202 5.9 50 1.02 0.08 650
 1   Latehar   Manika    Manika    84.3458   23.8503   HP    7.45 1000 291 100 10 56 4 0 378 202 20 50 1.60 650
 2   Hazaribagh  Barkagaon  Mani Tola (Doranda) DW   85.3096   23.6948   7.4 1000 291 100 10 56 4 0 378 202 21.9 50 0.83 650
"""


def test_reads_both_tables_and_corrects_the_two_printed_slips():
    tables = w.parse_tables(BOOK)
    assert [len(tables["pre"]), len(tables["post"])] == [2, 2]
    first, second = tables["pre"]
    assert (first["lat"], first["lon"], first["no3"], first["f"]) == (23.8503, 84.3458, 47.5, 0.96)
    assert (second["lat"], second["f"]) == (23.6948, 1.02)  # one table has a phosphate column, the value for fluoride stays put
    assert (tables["post"][1]["name"], tables["post"][1]["well"]) == ("Mani Tola (Doranda)", "DW")


def test_stops_if_a_slip_is_no_longer_there():
    with pytest.raises(ValueError, match="reissued"):
        w.parse_tables(BOOK.replace("84.34.58", "84.3458"))


def test_a_shifted_column_or_a_missing_sample_cannot_pass():
    full = {"pre": [row(i) for i in range(1, 139)], "post": [row(i) for i in range(1, 151)]}
    w.check_rows(full)
    with pytest.raises(ValueError, match="TDS"):
        w.check_rows({**full, "pre": [row(1, tds=47.5), *full["pre"][1:]]})
    with pytest.raises(ValueError, match="hardness"):
        w.check_rows({**full, "pre": [row(1, th=10.0), *full["pre"][1:]]})
    with pytest.raises(ValueError, match="expected 1 to 150"):
        w.check_rows({**full, "post": full["post"][:-1]})


def test_a_well_takes_both_seasons_and_is_over_if_either_is():
    pre = row(1, f=1.0, no3=60.0)
    post = row(1, f=1.6, no3=30.0, lat=23.5005)  # about 55 m away: the same well
    far = row(2, lat=23.9)
    got = w.wells({"pre": [pre], "post": [post, far]})
    assert [(x["pre"] is not None, x["post"] is not None) for x in got] == [(True, True), (False, True)]
    props = w.feature(got[0], "Ranchi")["properties"]
    assert (props["over"], props["pre_no3"], props["post_f"]) == ("both", 60.0, 1.6)
    assert w.feature(got[1], "Ranchi")["properties"].get("pre_f") is None
    # the limit itself is not over it
    assert w.feature({"pre": row(1, f=1.5, no3=45.0), "post": None}, "Ranchi")["properties"]["over"] == "none"


def test_the_national_report_must_agree():
    pre = [row(1, f=2.0), row(2, lat=24.0)]
    nitrate = [(25.0, 85.0, 60.0)]
    with pytest.raises(ValueError, match="nitrate|no3"):
        w.check_against_national(pre, {"f": [(23.5, 85.3, 2.0)], "no3": nitrate})
    with pytest.raises(ValueError, match="national report is not in the book"):
        w.check_against_national(pre, {"f": [(23.5, 85.3, 4.0)], "no3": nitrate})


def test_the_published_file():
    features = PUBLISHED["features"]
    assert PUBLISHED["samples"] == {"pre": 138, "post": 150}
    assert PUBLISHED["limits_mg_per_l"] == {"fluoride": 1.5, "nitrate": 45.0}
    assert len(features) == 150
    assert sum("pre_f" in f["properties"] for f in features) == 138
    assert sum("post_f" in f["properties"] for f in features) == 150
    for f in features:
        p = f["properties"]
        lon, lat = f["geometry"]["coordinates"]
        assert 83.3 < lon < 88.0 and 21.9 < lat < 25.4, p["name"]
        fl = any(p.get(k, 0) > 1.5 for k in ("pre_f", "post_f"))
        ni = any(p.get(k, 0) > 45 for k in ("pre_no3", "post_no3"))
        assert p["over"] == ("both" if fl and ni else "fluoride" if fl else "nitrate" if ni else "none"), p["name"]
    names = {f["properties"]["name"] for f in features}
    assert {"Urimari", "Manika"} <= names
    assert not any(n.endswith((" DW", " HP")) for n in names)
