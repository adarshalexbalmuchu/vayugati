import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts" / "jharkhand"))
import geography as g  # noqa: E402


def test_a_quote_must_be_on_its_page_word_for_word():
    text = g.page_text("<nav>The Damodar rises in the sea.</nav><p>The Damodar is the most\n important&nbsp;river.</p><script>var x</script>")
    assert g.quote_on_page("The Damodar is the most important river.", text)
    assert not g.quote_on_page("The Damodar is an important river.", text)
    assert not g.quote_on_page("The Damodar rises in the sea.", text)  # menus are not the page


def test_two_rivers_of_one_name_get_a_page_each_and_a_quote_goes_to_the_one_in_its_district():
    rivers = g.river_entries([({"name": "Karo", "basin": "B"}, ["Khunti"]), ({"name": "Karo", "basin": "B"}, ["Pashchimi Singhbhum"]), ({"name": "Koel"}, ["Gumla"])])
    assert [r["slug"] for r in rivers] == ["karo-khunti", "karo-pashchimi-singhbhum", "koel"]
    assert rivers[2]["label"] == "Koel (South Koel)"
    assert [r["slug"] for r in g.rivers_for_quote({"district": "Khunti"}, "Karo", rivers)] == ["karo-khunti"]
    assert len(g.rivers_for_quote({"district": "Ranchi"}, "Karo", rivers)) == 2
    assert [r["slug"] for r in g.rivers_for_quote({"district": "Ranchi"}, "Koel", rivers)] == ["koel"]


def test_a_block_not_assessed_has_no_stage():
    assert g.ground_water({"name": "A", "gw_class": "Not assessed", "gw_stage_pct": 0})["stage_pct"] is None
    assert g.ground_water({"name": "B", "gw_class": "Safe", "gw_stage_pct": 0})["stage_pct"] == 0


def test_a_quote_can_name_one_of_two_same_named_rivers():
    rivers = g.river_entries([({"name": "Karo"}, ["Khunti", "Pashchimi Singhbhum"]), ({"name": "Karo"}, ["Pashchimi Singhbhum"])])
    assert [r["slug"] for r in g.rivers_for_quote({}, "karo-pashchimi-singhbhum", rivers)] == ["karo-pashchimi-singhbhum"]


def test_forms_are_read_only_on_aspx_pages_whose_content_sits_inside_one():
    raw = b"<form><p>The Karo is perennial.</p></form>"
    assert g.document_text("https://example.gov.in/page.aspx", raw) == "The Karo is perennial."
    assert g.document_text("https://example.gov.in/page/", raw) == ""
