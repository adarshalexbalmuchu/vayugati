"""Validation tests for the Jharkhand map assistant (app/jh_assistant.py): the server-side gate that sits
between Claude's structured output and the browser. No network: the model call itself is not exercised."""

import json
import sys
import types
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import jh_assistant as ja  # noqa: E402

LAYERS = {"mines", "water", "forest", "fires", "places"}


def resp(reply, *actions):
    return ja.AssistantResponse(reply=reply, actions=list(actions))


def test_pack_data_is_found():
    assert len(ja.district_names()) == 24
    assert len(ja.places()) > 800


def test_unknown_layer_keys_are_dropped():
    r = ja.validate(resp("Showing mines.", ja.SetLayersAction(type="set_layers", on=["mines", "bogus"], off=["nope"])), LAYERS)
    a = r.actions[0]
    assert a.type == "set_layers" and a.on == ["mines"] and a.off == []


def test_all_unknown_layers_become_unsupported():
    r = ja.validate(resp("x", ja.SetLayersAction(type="set_layers", on=["bogus"])), LAYERS)
    assert r.actions[0].type == "unsupported"


def test_layer_not_both_on_and_off():
    r = ja.validate(resp("ok", ja.SetLayersAction(type="set_layers", on=["mines"], off=["mines", "water"])), LAYERS)
    assert r.actions[0].on == ["mines"] and r.actions[0].off == ["water"]


def test_district_spellings_and_typos_resolve():
    """Palamau (the older spelling) and Palamu are the same district; a small typing mistake still finds the district."""
    for said, district in {"Palamau": "Palamu", "palamu": "Palamu", "PALAMAU": "Palamu", "Ranchii": "Ranchi", "Hazribagh": "Hazaribagh",
                           "Dhnbad": "Dhanbad", "Bokaroo": "Bokaro", "Dumkaa": "Dumka", "Girdih": "Giridih", "Deogher": "Deoghar",
                           "Lohardga": "Lohardaga", "Dhanbad district": "Dhanbad", "Dumka zila": "Dumka", "Seraikela": "Saraikela-Kharsawan",
                           "East Singhbum": "Purbi Singhbhum", "Purbi Singbhum": "Purbi Singhbhum", "Sahibgang": "Sahibganj"}.items():
        assert ja.resolve_district(said) == district, said


def test_district_typos_are_not_guessed_when_unclear():
    for said in ("Singhbhum", "Atlantis", "Jharkhand", "Dhan", "Goda", "", " ", None):
        assert ja.resolve_district(said) is None, said


def test_a_long_off_list_is_accepted():
    """"Turn everything off except X": the model may list every other layer. A cap of 20 failed the whole reply ("I couldn't process that")."""
    body = {"reply": "Showing only the tested wells.", "actions": [{"type": "set_layers", "on": ["watertests"], "off": [f"layer{i}" for i in range(46)], "only": True}]}
    assert ja.AssistantResponse.model_validate(body).actions[0].only is True


def test_district_aliases_resolve_to_census_spelling():
    assert ja.resolve_district("Koderma") == "Kodarma"
    assert ja.resolve_district("hazaribag") == "Hazaribagh"
    assert ja.resolve_district("East Singhbhum") == "Purbi Singhbhum"
    assert ja.resolve_district("Seraikela Kharsawan") == "Saraikela-Kharsawan"
    assert ja.resolve_district("Atlantis") is None


def test_go_to_district_must_be_real():
    ok = ja.validate(resp("Going.", ja.GoToAction(type="go_to", kind="district", name="Ranchi")), LAYERS)
    assert ok.actions[0].name == "Ranchi"
    bad = ja.validate(resp("Going.", ja.GoToAction(type="go_to", kind="district", name="Gotham")), LAYERS)
    assert bad.actions[0].type == "unsupported"


def test_place_resolves_with_server_coordinates_and_ignores_model_coordinates():
    r = ja.validate(resp("Going.", ja.GoToAction(type="go_to", kind="place", name="jhumri tilaiya", lng=0.0, lat=0.0)), LAYERS)
    a = r.actions[0]
    assert a.type == "go_to" and a.name.lower().startswith("jhumri")
    assert 85 < a.lng < 86 and 24 < a.lat < 25  # not the model's 0, 0


def test_unknown_place_is_unsupported():
    r = ja.validate(resp("Going.", ja.GoToAction(type="go_to", kind="place", name="Xyzzyville")), LAYERS)
    assert r.actions[0].type == "unsupported"


def _go(name, in_district=None):
    return ja.validate(resp("Going.", ja.GoToAction(type="go_to", kind="place", name=name, in_district=in_district)), LAYERS).actions[0]


def test_coalfield_name_goes_to_the_coalfield_not_a_village_of_that_name():
    # "Jharia coal mines near Dhanbad" flew to a village in another district: only villages carry the name Jharia in the Census list
    for hint in (None, "Dhanbad"):
        a = _go("Jharia", hint)
        assert a.type == "go_to" and "Jharia" in a.name
        assert 86.2 < a.lng < 86.5 and 23.6 < a.lat < 23.9
        assert ja.district_of(a.lng, a.lat) == "Dhanbad"


def test_a_word_of_two_coalfields_goes_to_the_middle_of_them():
    a = _go("Karanpura")
    assert a.type == "go_to" and 84.9 < a.lng < 85.5 and 23.5 < a.lat < 23.9


def test_town_beats_village_of_the_same_name():
    a = _go("Barhi")
    assert a.type == "go_to" and ja.district_of(a.lng, a.lat) == "Hazaribagh"


def test_shared_village_name_uses_the_district_the_user_names():
    names = {}
    for p in ja.places():
        if p["kind"] == "village":
            names.setdefault(p["norm"], set()).add(ja.district_of(p["lng"], p["lat"]))
    shared = next(n for n, d in sorted(names.items()) if len(d) > 1 and None not in d and n not in ja.coalfields())
    district = sorted(names[shared])[0]
    a = _go(shared, district)
    assert a.type == "go_to" and ja.district_of(a.lng, a.lat) == district


def test_shared_village_name_without_a_district_asks_which():
    names = {}
    for p in ja.places():
        if p["kind"] == "village":
            names.setdefault(p["norm"], set()).add(ja.district_of(p["lng"], p["lat"]))
    shared = next(n for n, d in sorted(names.items())
                  if len(d) > 1 and None not in d and n not in ja.coalfields() and not any(q["norm"] == n and q["kind"] != "village" for q in ja.places()))
    a = _go(shared)
    assert a.type == "unsupported" and "Which one" in a.reason


def test_place_not_in_the_named_district_still_goes_to_the_district():
    a = _go("Xyzzyville", "Dhanbad")
    assert a.type == "go_to" and a.kind == "district" and a.name == "Dhanbad"


def test_kind_of_thing_after_a_place_name_is_ignored():
    a = _go("Patratu power plant")
    b = _go("Patratu")
    assert a.type == "go_to" and (a.lng, a.lat) == (b.lng, b.lat)


def test_reply_may_name_the_3d_button():
    r = ja.validate(resp("The 3D button in the toolbar tilts the map.", ja.GoToAction(type="go_to", kind="state")), LAYERS)
    assert r.reply == "The 3D button in the toolbar tilts the map."


def test_district_of_points():
    assert ja.district_of(85.325, 23.367) == "Ranchi"
    assert ja.district_of(0.0, 0.0) is None


def test_reply_with_digits_is_replaced():
    r = ja.validate(resp("Ranchi has 2.9 million people.", ja.FactsAction(type="facts", district="Ranchi", fields=["population"])), LAYERS)
    assert r.reply == "Showing facts for Ranchi from the checked data."
    assert not any(ch.isdigit() for ch in r.reply)


def test_reply_without_digits_is_kept():
    r = ja.validate(resp("Showing Ranchi's profile.", ja.FactsAction(type="facts", district="Ranchi", fields=["population"])), LAYERS)
    assert r.reply == "Showing Ranchi's profile."


def test_reply_naming_a_district_nobody_asked_about_is_replaced():
    # seen on the live site: Jhumri Tilaiya is in Kodarma, not Hazaribagh
    a = ja.GoToAction(type="go_to", kind="place", name="Jhumri Tilaiya", lng=85.53, lat=24.43)
    r = ja.validate(ja.AssistantResponse(reply="Flying to Jhumri Tilaiya, a town in Hazaribagh district.", actions=[ja.GoToAction(type="go_to", kind="place", name="Jhumri Tilaiya")]), LAYERS)
    assert "Hazaribagh" not in r.reply
    assert ja._names_other_district("a town near Koderma", [a])


def test_reply_may_name_the_districts_it_is_about():
    facts = [ja.FactsAction(type="facts", district="Ranchi", fields=["area"]), ja.FactsAction(type="facts", district="Dhanbad", fields=["area"])]
    assert not ja._names_other_district("Setting up the profiles of Ranchi and Dhanbad.", facts)
    assert not ja._names_other_district("Tracing the water from Bokaro.", [ja.FollowWaterAction(type="follow_water", place="Bokaro", lng=86.1, lat=23.6)])
    assert not ja._names_other_district("Going to Bokaro Steel City.", [ja.GoToAction(type="go_to", kind="place", name="Bokaro Steel City", lng=86.1, lat=23.6)])


def test_overlong_reply_is_replaced():
    r = ja.validate(resp("a" * 400, ja.FactsAction(type="facts", district="Ranchi", fields=["area"])), LAYERS)
    assert r.reply == "Showing facts for Ranchi from the checked data."


def test_facts_district_is_validated_and_fields_deduped():
    r = ja.validate(resp("ok", ja.FactsAction(type="facts", district="Koderma", fields=["area", "area", "population"])), LAYERS)
    a = r.actions[0]
    assert a.district == "Kodarma" and a.fields == ["area", "population"]


def test_unsupported_reply_is_its_reason():
    r = ja.validate(resp("whatever", ja.UnsupportedAction(type="unsupported", reason="No air-quality readings on this map.")), LAYERS)
    assert r.reply == "No air-quality readings on this map."


def test_rank_limit_is_bounded_by_the_schema():
    import pytest
    from pydantic import ValidationError
    with pytest.raises(ValidationError):
        ja.RankAction(type="rank", field="area", limit=50)


def test_no_api_key_gives_an_honest_unsupported(monkeypatch):
    monkeypatch.setattr(ja.config, "ANTHROPIC_API_KEY", "")
    r = ja.ask("hello", [], [ja.LayerRef(key="mines", label="Mines")])
    assert r.actions[0].type == "unsupported"











def test_open_top_is_stripped_unless_the_user_asked_to_see_it():
    r = ja.AssistantResponse(reply="Ranking.", actions=[ja.RankAction(type="rank", field="forest_km2", open_top=True)])
    assert ja.enforce_open_top(r, "Which district has the most brick kilns?").actions[0].open_top is False
    r = ja.AssistantResponse(reply="Ranking.", actions=[ja.RankAction(type="rank", field="forest_km2", open_top=True)])
    assert ja.enforce_open_top(r, "Which district has the most brick kilns? Show it").actions[0].open_top is True


def test_rank_can_open_the_winner():
    r = ja.validate(resp("Ranking.", ja.RankAction(type="rank", field="forest_km2", order="desc", limit=3, open_top=True)), LAYERS)
    assert r.actions[0].open_top is True


def test_zoom_and_overview_pass_through_and_have_digit_free_fallbacks():
    r = ja.validate(resp("Zooming in 2 steps.", ja.ZoomAction(type="zoom", direction="in")), LAYERS)
    assert r.reply == "Zooming in." and r.actions[0].type == "zoom"
    r = ja.validate(resp("Overview of 24 districts.", ja.OverviewAction(type="overview")), LAYERS)
    assert r.reply == "Here is an overview of Jharkhand from the checked data."


def test_state_block_names_layers_district_and_view():
    layers = [ja.LayerRef(key="mines", label="Mining areas"), ja.LayerRef(key="water", label="Rivers")]
    block = ja._state_block(ja.MapState(layers_on=["mines"], district="Ranchi", zoom=9.0, view3d=True), layers)
    assert "Mining areas" in block and "Ranchi" in block and "a district" in block and "3D" in block
    assert ja._state_block(None, layers) == ""
    assert "whole state" in ja._state_block(ja.MapState(zoom=6.0), layers)


def test_fields_are_only_authoritative_ones():
    """No counts of volunteer-mapped features, no "people near sites", no 5-day heat count."""
    forbidden = ("n_", "near_", "heat")
    assert not [f for f in ja.FIELDS if f.startswith(forbidden)]
    assert not hasattr(ja, "NearAction")


def test_follow_water_resolves_place_and_river_on_the_server():
    r = ja.validate(resp("Tracing the water.", ja.FollowWaterAction(type="follow_water", place="Bokaro", river="Damodar", lng=1.0, lat=2.0)), LAYERS)
    a = r.actions[0]
    assert a.type == "follow_water" and a.river_name == "Damodar" and a.place
    # the model's own coordinates are ignored; the point is a vertex of the river line, near the place
    assert 84 < a.lng < 88 and 21 < a.lat < 26


def test_follow_water_place_only_uses_the_place_coordinates():
    p = ja.resolve_place("Ranchi")
    a = ja.validate(resp("ok", ja.FollowWaterAction(type="follow_water", place="Ranchi")), LAYERS).actions[0]
    assert (a.lng, a.lat) == (p["lng"], p["lat"]) and a.river_name is None


def test_follow_water_unknown_place_or_river_is_refused():
    assert ja.validate(resp("x", ja.FollowWaterAction(type="follow_water", place="Nowhereville")), LAYERS).actions[0].type == "unsupported"
    assert ja.validate(resp("x", ja.FollowWaterAction(type="follow_water", place="Ranchi", river="Amazon")), LAYERS).actions[0].type == "unsupported"


def test_follow_water_with_no_place_lets_the_viewer_pick():
    a = ja.validate(resp("Pick a point.", ja.FollowWaterAction(type="follow_water")), LAYERS).actions[0]
    assert a.type == "follow_water" and a.lng is None and a.lat is None


def test_follow_water_has_a_digit_free_fallback_reply():
    r = ja.validate(resp("It is 5 km.", ja.FollowWaterAction(type="follow_water", place="Ranchi")), LAYERS)
    assert not any(ch.isdigit() for ch in r.reply)


def test_major_rivers_are_listed():
    names = ja.river_names()
    assert "Damodar" in names and len(names) >= 20


def test_a_close_spelling_of_a_town_resolves():
    p = ja.resolve_place("Hazaribagh")
    assert p is not None and p["name"].lower().startswith("hazaribag")


def test_a_made_up_name_is_still_not_guessed():
    assert ja.resolve_place("Nowhereville") is None
    assert ja.resolve_place("Xyzzy") is None


def style(*items, reset=False):
    return ja.StyleLayersAction(type="style_layers", items=list(items), reset=reset)


def item(layer, **kw):
    return ja.LayerStyle(layer=layer, **kw)


def test_style_layers_keeps_known_layers_and_clamps_opacity():
    r = ja.validate(resp("Dimming.", style(item("water", opacity=5), item("bogus", opacity=50), item("fires", move="top"))), LAYERS)
    a = r.actions[0]
    assert a.type == "style_layers"
    assert [(i.layer, i.opacity, i.move) for i in a.items] == [("water", 10, None), ("fires", None, "top")]


def test_style_layers_above_needs_a_known_reference_layer():
    ok = ja.validate(resp("ok", style(item("water", move="above", relative_to="fires"))), LAYERS).actions[0]
    assert ok.items[0].move == "above" and ok.items[0].relative_to == "fires"
    bad = ja.validate(resp("ok", style(item("water", opacity=40, move="above", relative_to="nope"))), LAYERS).actions[0]
    assert bad.items[0].move is None and bad.items[0].opacity == 40
    same = ja.validate(resp("ok", style(item("water", move="below", relative_to="water"))), LAYERS).actions[0]
    assert same.type == "unsupported"


def test_style_layers_with_nothing_usable_is_unsupported_and_reset_passes():
    assert ja.validate(resp("x", style(item("bogus", opacity=50))), LAYERS).actions[0].type == "unsupported"
    assert ja.validate(resp("x", style(item("water"))), LAYERS).actions[0].type == "unsupported"
    assert ja.validate(resp("Resetting.", style(reset=True)), LAYERS).actions[0].reset is True


def test_the_water_tool_cannot_be_restyled():
    layers = LAYERS | {"waterflow"}
    assert ja.validate(resp("x", style(item("waterflow", opacity=40))), layers).actions[0].type == "unsupported"


def test_style_layers_reply_with_digits_is_replaced():
    r = ja.validate(resp("Set to 40 percent.", style(item("water", opacity=40))), LAYERS)
    assert not any(ch.isdigit() for ch in r.reply)


class _FakeMessages:
    """Stands in for client.messages: fails the first `fail` times (a cut-off reply, as in the log of 9 Nov 2026), then answers."""
    def __init__(self, fail, answer):
        self.fail, self.answer, self.calls, self.last = fail, answer, 0, {}

    def parse(self, **kw):
        self.calls += 1
        self.last = kw
        if self.calls <= self.fail:
            ja.AssistantResponse.model_validate_json('{"reply":"I cannot measure the pollution of Jamshedpur with')  # raises ValidationError
        usage = types.SimpleNamespace(input_tokens=20, output_tokens=50, cache_read_input_tokens=9000, cache_creation_input_tokens=0)
        return types.SimpleNamespace(stop_reason="end_turn", parsed_output=self.answer, usage=usage)


def _fake_client(monkeypatch, fail):
    msgs = _FakeMessages(fail, ja.AssistantResponse(reply="Showing the coal mines.", actions=[ja.SetLayersAction(type="set_layers", on=["mines"], off=[], only=False)]))
    monkeypatch.setattr(ja, "_client", lambda: types.SimpleNamespace(messages=msgs))
    return msgs


def test_a_cut_off_reply_is_retried_once(monkeypatch):
    msgs = _fake_client(monkeypatch, fail=1)
    r = ja.ask("show mines", [], [ja.LayerRef(key="mines", label="Mines")])
    assert msgs.calls == 2
    assert r.actions[0].type == "set_layers"


def test_the_start_of_the_prompt_is_the_same_for_every_question_and_cached(monkeypatch):
    """Instructions, layer list and river names come first and are cached; the screen state and the question come last. If the question
    or the state crept into the cached part, the cache would never be reused and every question would pay for ~14,000 tokens again."""
    msgs = _fake_client(monkeypatch, fail=0)
    layers = [ja.LayerRef(key="mines", label="Mines", note="Where mines are")]
    ja.ask("show mines in Ranchi", [], layers, ja.MapState(layers_on=["mines"], district="Ranchi", zoom=8))
    first = msgs.last
    ja.ask("zoom in please", [], layers, ja.MapState(layers_on=[], district=None, zoom=12))
    second = msgs.last
    assert first["system"] == second["system"]
    assert first["system"][-1]["cache_control"]["type"] == "ephemeral"
    assert "mines: Mines" in first["system"][-1]["text"]
    assert "show mines in Ranchi" in first["messages"][-1]["content"] and "show mines in Ranchi" not in str(first["system"])
    assert first["output_config"] == {"effort": "low"}
    assert ja.STATS["cache_read_tokens"] >= 18000  # the usage numbers are counted for /health


def test_two_cut_off_replies_give_an_honest_message_not_a_crash(monkeypatch):
    msgs = _fake_client(monkeypatch, fail=5)
    r = ja.ask("show mines", [], [ja.LayerRef(key="mines", label="Mines")])
    assert msgs.calls == ja.MODEL_ATTEMPTS
    assert r.actions[0].type == "unsupported"


def test_the_request_takes_more_layers_than_the_map_has_today():
    """The map had 39 layers when the cap was 40; the next layer would have made every question fail with a 422."""
    from app.main import JhAssistantRequest
    layers = [{"key": f"layer{i}", "label": f"Layer {i}", "note": "x" * 480} for i in range(60)]
    req = JhAssistantRequest(question="show mines", layers=layers, state={"layers_on": [f"layer{i}" for i in range(60)], "district": None, "zoom": 7, "view3d": False})
    assert len(req.layers) == 60


def test_a_dev_server_on_another_localhost_port_is_allowed_to_call_the_assistant():
    """When port 5173 is busy Vite moves to another port; the browser then refused every call because the preflight got a 400."""
    from fastapi.testclient import TestClient
    from app.main import app
    c = TestClient(app)
    ok = c.options("/jharkhand/ask", headers={"Origin": "http://localhost:5199", "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type"})
    assert ok.status_code == 200 and ok.headers.get("access-control-allow-origin") == "http://localhost:5199"
    other = c.options("/jharkhand/ask", headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "POST"})
    assert other.status_code == 400



BUNDLED = Path(__file__).resolve().parent.parent / "app" / "jh_pack"
WEB_PACK = Path(__file__).resolve().parents[2] / "web" / "public" / "city-packs" / "jharkhand"
PACK_FILES = ["district_profiles.json", "places.geojson", "majorrivers.geojson", "districts.geojson", "coalmines.geojson",
              "dams.geojson", "coalplants.geojson", "ironmines.geojson", "steelplants.geojson", "cementplants.geojson", "renewables.geojson",
              "protected.geojson", "blocks.geojson"]  # the last eight are for open_card


def test_bundled_pack_has_every_file_the_assistant_reads():
    """Render builds from ingest/ only (no web/ folder), so the assistant must carry its own copy of the data."""
    for f in PACK_FILES:
        assert (BUNDLED / f).is_file(), f"missing {f} in ingest/app/jh_pack"


def test_assistant_resolves_districts_from_the_bundled_copy_alone(monkeypatch):
    """The 14 Nov 2026 bug: with no web/ folder every district answered 'I don't know that district'."""
    monkeypatch.setattr(ja, "PACK_DIR", BUNDLED)
    monkeypatch.setattr(ja, "_districts_cache", None)
    monkeypatch.setattr(ja, "_places_cache", None)
    assert ja.resolve_district("Ranchi") == "Ranchi"
    assert ja.resolve_district("take me to dhanbad".split()[-1]) == "Dhanbad"
    assert len(ja.district_names()) == 24


def test_pack_dir_falls_back_to_the_bundled_copy(monkeypatch):
    monkeypatch.delenv("JH_PACK_DIR", raising=False)
    assert (ja._find_pack_dir() / "district_profiles.json").is_file()


def test_bundled_copy_matches_the_web_copy():
    """Keep the two in step: after changing web/public/city-packs/jharkhand/<file>, copy it to ingest/app/jh_pack/."""
    if not WEB_PACK.exists():
        return
    for f in PACK_FILES:
        assert (BUNDLED / f).read_bytes() == (WEB_PACK / f).read_bytes(), f"ingest/app/jh_pack/{f} differs from the web copy; copy it over"


def test_the_models_reply_format_does_not_grow_unnoticed():
    """The model service compiles the reply format and rejects one that is too large: then EVERY question fails, and no other test
    sees it, because they do not call the service. On 1 Dec 2026 one small extra action did that. This size is known to work (5948 on 15 Dec 2026, when go_to gained the card field; a separate action for it made the format too large). If you
    change the format on purpose, ask the real assistant a question first, then raise the number."""
    size = len(json.dumps(ja.AssistantResponse.model_json_schema()))
    assert size <= 5960, f"the reply format grew to {size}: check a real question before accepting it"
    assert "CommunitiesAction" not in json.dumps(ja.AssistantResponse.model_json_schema())


def test_named_groups_are_asked_through_facts_and_sent_on_as_their_own_action():
    ask = lambda **kw: ja.validate(resp("Showing them.", ja.FactsAction(type="facts", **kw)), LAYERS).actions
    [a] = ask(district="Khunti", fields=["st_groups"])
    assert (a.type, a.kind, a.district, a.name) == ("communities", "st", "Khunti", "")
    [a] = ask(district="", fields=["st_groups", "sc_groups"], group="Santal")
    assert (a.kind, a.district, a.name) == ("", "", "Santal")
    plain, named = ask(district="Gumla", fields=["population", "sc_groups"])
    assert (plain.type, plain.fields, named.type, named.kind) == ("facts", ["population"], "communities", "sc")
    # without a district only the named groups can be shown
    assert ask(district="", fields=["population"])[0].type == "unsupported"
    assert ask(district="Nowhere", fields=["st_groups"])[0].type == "unsupported"


def test_the_prompt_asks_for_the_reply_in_the_users_language():
    # a Hindi question gets a Hindi reply (4 Dec 2026); the actions keep the Census spellings and layer keys
    assert "Language:" in ja._SYSTEM and "Devanagari" in ja._SYSTEM


def test_the_prompt_tells_the_model_what_the_click_cards_hold():
    """The assistant must send people to a card for a detail the map holds (dam height, plant capacity, mine output, town households) and
    not claim the map lacks it; found on 15 Dec 2026, when it said coal plant capacity and mine output were not on the map."""
    for needle in ("reservoir capacity", "operating capacity", "households", "output", "notified area", "never by saying the map lacks it"):
        assert needle in ja._SYSTEM


@pytest.mark.parametrize("layer,name,title", [
    ("dams", "Getalsud", "Getalsud"), ("dams", "Panchet dam", "Panchet Hill"), ("coalplants", "Patratu power plant", "Patratu JSEB power station"),
    ("protected", "Betla National Park", "Betla"), ("groundwater", "Namkum block", "Namkum"), ("places", "Hazaribag", "Hazaribag"),
    ("cementplants", "ACC Sindri", "ACC Sindri Cement Plant"), ("coalmines", "Jharia", "Jharia Coal Mine"),
])
def test_a_named_site_is_found_with_its_own_position(layer, name, title):
    a = ja._validate_card(layer, name)
    assert a.type == "go_to" and a.name == title and a.card == layer and a.lng and a.lat
    assert 83 < a.lng < 88 and 21 < a.lat < 25.5  # inside Jharkhand


def test_a_name_shared_by_two_sites_asks_which_and_an_unknown_one_says_so():
    two = ja._validate_card("ironmines", "Ghatkuri")
    assert two.type == "unsupported" and "Ghatkuri" in two.reason and "Say which" in two.reason
    none = ja._validate_card("dams", "Atlantis")
    assert none.type == "unsupported" and "large dam" in none.reason


def test_a_polygon_gets_a_point_inside_it():
    ring = [[0, 0], [4, 0], [4, 4], [3, 4], [3, 1], [0, 1], [0, 0]]  # an L: the box centre (2, 2) is outside it
    x, y = ja._ring_point(ring)
    assert 0 < y < 4 and ((0 <= x <= 3 and y < 1) or (3 <= x <= 4))
