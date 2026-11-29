"""The figures we are not sure of stay out of what is published (ingest/scripts/jharkhand/doubtful.py)."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "ingest" / "scripts" / "jharkhand"))
import doubtful  # noqa: E402

PACKS = [ROOT / "web" / "public" / "city-packs" / "jharkhand", ROOT / "ingest" / "app" / "jh_pack"]


def places(pack):
    return json.loads((pack / "places.geojson").read_text())["features"]


def test_towns_carry_no_area_density_or_2001_count_and_spell_districts_as_the_map_does():
    for pack in PACKS:
        for f in places(pack):
            p = f["properties"]
            if p["kind"] != "village":
                assert not set(doubtful.TOWN_FIELDS) & set(p), p["name"]
                assert p["district"] not in doubtful.DISTRICT_SPELLINGS, p["name"]
                assert (p["name"], p["district"]) not in doubtful.MISPLACED_TOWNS


def test_no_village_lists_more_land_than_it_has():
    web = PACKS[0]
    details = json.loads((web / "village_details.json").read_text())
    columns = [details["fields"].index(f) for f in doubtful.LAND_PARTS]
    for f in places(web):
        p = f["properties"]
        row = details["villages"].get(str(p.get("code"))) if p["kind"] == "village" else None
        if row:
            assert not doubtful.land_exceeds_area(p.get("km2"), [row[i] for i in columns]), p["name"]


def test_the_rule_for_land_that_does_not_add_up():
    assert doubtful.land_exceeds_area(1.0, [90, 40])
    assert not doubtful.land_exceeds_area(1.0, [60, 50])  # within the slack for rounding
    assert not doubtful.land_exceeds_area(None, [90, 40])


def test_no_rain_or_wind_by_district_is_published():
    for pack in PACKS:
        text = (pack / "district_profiles.json").read_text()
        assert "rain_annual_mm" not in text and "wind_from" not in text and '"climate"' not in text
