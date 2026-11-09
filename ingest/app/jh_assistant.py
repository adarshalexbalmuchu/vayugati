"""Jharkhand map assistant: a grounded natural-language control for the geospatial map.

Claude only turns a question (and the last few turns) into at most three typed actions. It never states a
figure: every number the user sees is read by the app from the checked district profiles, with its source.
Server-side validation is a second, independent gate:

  * layer keys must be ones the client sent;
  * district names must be one of the 24 districts; place names must resolve to a real place in the map data
    (the server returns its coordinates, so the model never supplies one);
  * the model's own wording must contain no digits (a figure in prose could be wrong and would carry no
    source), otherwise it is replaced by a neutral sentence;
  * anything else becomes an "unsupported" action with an honest reason.

Same pattern as geoai.py (Delhi's query agent): language only, deterministic execution in the browser.
"""

import json
import logging
import os
import re
import unicodedata
from pathlib import Path
from typing import Literal

import anthropic
from pydantic import BaseModel, Field, ValidationError

from . import config

log = logging.getLogger("ingest.jh_assistant")

JH_ASSISTANT_MODEL = os.getenv("JH_ASSISTANT_MODEL", "claude-haiku-5-5")
MAX_ACTIONS = 3
MAX_HISTORY = 6
MAX_REPLY_CHARS = 280

PACK_DIR = Path(os.getenv("JH_PACK_DIR", str(Path(__file__).resolve().parents[2] / "web" / "public" / "city-packs" / "jharkhand")))

# Published figures (Census, ISFR (FSI), CGWB, CPCB/JSPCB station lists) and the few estimates we calculate because they build a premise
# (built-up share from ESA WorldCover, the ERA5 climate fields); the estimates are labelled "estimate" wherever they are shown. Counts of volunteer-mapped features, "people near sites" and the 5-day heat count are NOT here:
# they are incomplete or too short to compare districts, and would mislead.
FIELDS = (
    "area", "population", "forest_pct", "forest_km2", "builtup_pct", "monitors_continuous", "monitors_manual", "monitors_planned",
    "annual_rainfall", "monsoon_rain_pct", "winter_wind_speed", "winter_wind_from", "monsoon_wind_from",
    "groundwater_stage",
)
FieldName = Literal[
    "area", "population", "forest_pct", "forest_km2", "builtup_pct", "monitors_continuous", "monitors_manual", "monitors_planned",
    "annual_rainfall", "monsoon_rain_pct", "winter_wind_speed", "winter_wind_from", "monsoon_wind_from",
    "groundwater_stage",
]
class SetLayersAction(BaseModel):
    type: Literal["set_layers"]
    on: list[str] = Field(default_factory=list, max_length=20)
    off: list[str] = Field(default_factory=list, max_length=20)
    only: bool = False  # true: switch everything else off


class GoToAction(BaseModel):
    type: Literal["go_to"]
    kind: Literal["state", "district", "place"]
    name: str | None = None
    # filled by validate(): coordinates of a resolved place
    lng: float | None = None
    lat: float | None = None


class RankAction(BaseModel):
    type: Literal["rank"]
    field: FieldName
    order: Literal["desc", "asc"] = "desc"
    limit: int = Field(default=5, ge=1, le=10)
    # also fly to the top-ranked district and open it ("which district has the most forest, show it")
    open_top: bool = False


class FactsAction(BaseModel):
    type: Literal["facts"]
    district: str
    fields: list[FieldName] = Field(min_length=1, max_length=8)


class ZoomAction(BaseModel):
    type: Literal["zoom"]
    direction: Literal["in", "out"]


class OverviewAction(BaseModel):
    """A summary of the whole state from the checked district data (the app computes every figure)."""
    type: Literal["overview"]


class FollowWaterAction(BaseModel):
    """Trace the water at a point: the area whose water reaches it and the path it takes downstream. The point is a named
    place, optionally moved onto one of the major rivers; with neither, the viewer picks a point on the map."""
    type: Literal["follow_water"]
    place: str | None = None
    river: str | None = None
    # filled by validate(): server-resolved coordinates (the model never supplies any)
    lng: float | None = None
    lat: float | None = None
    river_name: str | None = None


class LayerStyle(BaseModel):
    layer: str = Field(max_length=40)
    # opacity in percent, 10 to 100 (the browser also clamps it)
    opacity: int | None = Field(default=None, ge=0, le=100)
    move: Literal["top", "bottom", "up", "down", "above", "below"] | None = None
    # for move above/below: the layer to put it above or below
    relative_to: str | None = Field(default=None, max_length=40)


class StyleLayersAction(BaseModel):
    """Change how layers are drawn: how see-through each is, and which is drawn on top of which. Names stay on top and a
    full-map picture (satellite, elevation, land cover, night lights) stays at the bottom; the browser enforces both."""
    type: Literal["style_layers"]
    items: list[LayerStyle] = Field(default_factory=list, max_length=8)
    # put every layer back to the default order and full opacity
    reset: bool = False


class UnsupportedAction(BaseModel):
    type: Literal["unsupported"]
    reason: str


Action = SetLayersAction | GoToAction | RankAction | FactsAction | ZoomAction | OverviewAction | FollowWaterAction | StyleLayersAction | UnsupportedAction


class AssistantResponse(BaseModel):
    reply: str
    actions: list[Action] = Field(min_length=1, max_length=MAX_ACTIONS)


class LayerRef(BaseModel):
    key: str = Field(max_length=40)
    label: str = Field(max_length=120)
    note: str = Field(default="", max_length=500)  # what the layer shows and where it comes from


class MapState(BaseModel):
    """What the viewer is looking at right now (sent by the browser with each message)."""
    layers_on: list[str] = Field(default_factory=list, max_length=100)
    district: str | None = Field(default=None, max_length=60)
    zoom: float | None = None
    view3d: bool = False


class Turn(BaseModel):
    role: Literal["user", "assistant"]
    text: str = Field(max_length=600)


# ── data the server resolves names against ───────────────────────────────────────────────────────────


def _norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


_districts_cache: list[str] | None = None
_places_cache: list[dict] | None = None


def district_names() -> list[str]:
    global _districts_cache
    if _districts_cache is None:
        try:
            doc = json.load(open(PACK_DIR / "district_profiles.json"))
            _districts_cache = sorted(doc["districts"])
        except (OSError, ValueError, KeyError):
            _districts_cache = []
    return _districts_cache


def places() -> list[dict]:
    global _places_cache
    if _places_cache is None:
        try:
            fc = json.load(open(PACK_DIR / "places.geojson"))
            _places_cache = [
                {"name": f["properties"]["name"], "kind": f["properties"]["kind"], "norm": _norm(f["properties"]["name"]),
                 "lng": f["geometry"]["coordinates"][0], "lat": f["geometry"]["coordinates"][1]}
                for f in fc["features"] if f["properties"].get("name")
            ]
        except (OSError, ValueError, KeyError):
            _places_cache = []
    return _places_cache


def resolve_district(name: str | None) -> str | None:
    if not name:
        return None
    n = _norm(name)
    names = district_names()
    exact = [d for d in names if _norm(d) == n]
    if exact:
        return exact[0]
    aliases = {"east singhbhum": "Purbi Singhbhum", "west singhbhum": "Pashchimi Singhbhum", "singhbhum east": "Purbi Singhbhum",
               "singhbhum west": "Pashchimi Singhbhum", "seraikela": "Saraikela-Kharsawan", "saraikela": "Saraikela-Kharsawan",
               "seraikela kharsawan": "Saraikela-Kharsawan", "koderma": "Kodarma", "hazaribag": "Hazaribagh", "sahebganj": "Sahibganj",
               "pakaur": "Pakur"}
    a = aliases.get(n)
    return a if a in names else None


_rivers_cache: list[dict] | None = None


def rivers() -> list[dict]:
    """The India-WRIS major rivers: name, normalised name and every vertex (lng, lat)."""
    global _rivers_cache
    if _rivers_cache is None:
        _rivers_cache = []
        try:
            fc = json.load(open(PACK_DIR / "majorrivers.geojson"))
            by_name: dict[str, dict] = {}
            for f in fc["features"]:
                name = f["properties"].get("name")
                g = f["geometry"]
                parts = g["coordinates"] if g["type"] == "MultiLineString" else [g["coordinates"]]
                if name:
                    r = by_name.setdefault(name, {"name": name, "norm": _norm(name), "points": []})
                    for part in parts:
                        r["points"].extend((x, y) for x, y in part)
            _rivers_cache = list(by_name.values())
        except (OSError, ValueError, KeyError):
            _rivers_cache = []
    return _rivers_cache


def river_names() -> list[str]:
    return sorted(r["name"] for r in rivers())


def resolve_river(name: str | None) -> dict | None:
    if not name:
        return None
    n = _norm(name)
    exact = [r for r in rivers() if r["norm"] == n]
    return exact[0] if exact else None


def nearest_vertex(points: list[tuple[float, float]], lng: float, lat: float) -> tuple[float, float]:
    """The vertex of a river line nearest to a point (planar distance, fine at this scale)."""
    import math
    k = math.cos(math.radians(lat))
    return min(points, key=lambda p: ((p[0] - lng) * k) ** 2 + (p[1] - lat) ** 2)


_KIND_RANK = {"city": 0, "town": 1, "village": 2}


def resolve_place(name: str | None) -> dict | None:
    """Exact (accent- and case-insensitive) name, preferring the larger settlement; else a unique prefix match."""
    if not name:
        return None
    n = _norm(name)
    if not n:
        return None
    ps = places()
    exact = sorted((p for p in ps if p["norm"] == n), key=lambda p: _KIND_RANK.get(p["kind"], 3))
    if exact:
        return exact[0]
    pref = [p for p in ps if p["norm"].startswith(n)]
    if len({p["norm"] for p in pref}) == 1:
        return sorted(pref, key=lambda p: _KIND_RANK.get(p["kind"], 3))[0]
    # A close spelling of a city or town (the Census writes "Hazaribag", the district is "Hazaribagh"): only towns and
    # cities, only a clearly best match, so a village name is never guessed.
    import difflib
    big = {p["norm"]: p for p in ps if p["kind"] in ("city", "town")}
    close = difflib.get_close_matches(n, list(big), n=2, cutoff=0.88)
    if close and (len(close) == 1 or difflib.SequenceMatcher(None, n, close[0]).ratio() - difflib.SequenceMatcher(None, n, close[1]).ratio() > 0.05):
        return big[close[0]]
    return None


# ── validation ───────────────────────────────────────────────────────────────────────────────────────

_NEUTRAL_REPLY = "Here is what I found."


def _default_reply(actions: list) -> str:
    """A digit-free sentence built from the actions themselves, used when the model's own wording is unusable."""
    for a in actions:
        if isinstance(a, RankAction):
            return "Ranking the districts on the checked data."
        if isinstance(a, FactsAction):
            return f"Showing facts for {a.district} from the checked data."
        if isinstance(a, OverviewAction):
            return "Here is an overview of Jharkhand from the checked data."
        if isinstance(a, FollowWaterAction):
            return "Tracing where the water comes from and where it goes."
        if isinstance(a, StyleLayersAction):
            return "Resetting how the layers are drawn." if a.reset else "Adjusting how the layers are drawn."
        if isinstance(a, ZoomAction):
            return f"Zooming {a.direction}."
        if isinstance(a, GoToAction) and a.name:
            return f"Showing {a.name}."
    return _NEUTRAL_REPLY


def _unsupported(reason: str) -> AssistantResponse:
    return AssistantResponse(reply=reason, actions=[UnsupportedAction(type="unsupported", reason=reason)])


# these have no stacking position or opacity of their own: the water tool draws itself, and the districts toggle carries the
# state outline, which always shows
_NOT_STYLABLE = {"waterflow"}


def _validate_style(a: StyleLayersAction, layer_keys: set[str]) -> Action:
    """Keep only items about layers the client sent; a move needs a known reference layer when it says above or below."""
    if a.reset:
        return StyleLayersAction(type="style_layers", reset=True)
    items: list[LayerStyle] = []
    for it in a.items:
        if it.layer not in layer_keys or it.layer in _NOT_STYLABLE:
            continue
        move, ref = it.move, it.relative_to
        if move in ("above", "below"):
            if not ref or ref not in layer_keys or ref in _NOT_STYLABLE or ref == it.layer:
                move, ref = None, None
        else:
            ref = None
        opacity = None if it.opacity is None else max(10, min(100, it.opacity))
        if opacity is None and move is None:
            continue
        items.append(LayerStyle(layer=it.layer, opacity=opacity, move=move, relative_to=ref))
    if not items:
        return UnsupportedAction(type="unsupported", reason="I couldn't match that to a layer I can restyle.")
    return StyleLayersAction(type="style_layers", items=items)


def _validate_follow_water(a: FollowWaterAction) -> Action:
    """Resolve the place and river on the server. A named place that cannot be found is refused; no place and no river
    means the viewer picks the point on the map."""
    place = resolve_place(a.place) if a.place else None
    if a.place and not place:
        return UnsupportedAction(type="unsupported", reason="I couldn't find that place on the map. Try a nearby town.")
    river = resolve_river(a.river) if a.river else None
    if a.river and not river:
        return UnsupportedAction(type="unsupported", reason="I don't have that river among the major rivers on the map.")
    if river and place:
        lng, lat = nearest_vertex(river["points"], place["lng"], place["lat"])
    elif river:
        pts = river["points"]
        lng, lat = pts[len(pts) // 2]  # no place named: the middle of the river's mapped line
    elif place:
        lng, lat = place["lng"], place["lat"]
    else:
        return FollowWaterAction(type="follow_water")
    return FollowWaterAction(type="follow_water", place=place["name"] if place else None,
                             river_name=river["name"] if river else None, lng=lng, lat=lat)


def validate(parsed: AssistantResponse, layer_keys: set[str]) -> AssistantResponse:
    out: list[Action] = []
    for a in parsed.actions:
        if isinstance(a, SetLayersAction):
            on = [k for k in dict.fromkeys(a.on) if k in layer_keys]
            off = [k for k in dict.fromkeys(a.off) if k in layer_keys and k not in on]
            if not on and not off and not a.only:
                out.append(UnsupportedAction(type="unsupported", reason="I couldn't match that to any map layer."))
            else:
                out.append(SetLayersAction(type="set_layers", on=on, off=off, only=a.only and bool(on)))
        elif isinstance(a, GoToAction):
            if a.kind == "state":
                out.append(GoToAction(type="go_to", kind="state"))
            elif a.kind == "district":
                d = resolve_district(a.name)
                out.append(GoToAction(type="go_to", kind="district", name=d) if d else
                           UnsupportedAction(type="unsupported", reason="I don't know that district."))
            else:
                p = resolve_place(a.name)
                out.append(GoToAction(type="go_to", kind="place", name=p["name"], lng=p["lng"], lat=p["lat"]) if p else
                           UnsupportedAction(type="unsupported",
                                             reason="I couldn't find that place on the map. Try a nearby town or the district."))
        elif isinstance(a, FollowWaterAction):
            out.append(_validate_follow_water(a))
        elif isinstance(a, StyleLayersAction):
            out.append(_validate_style(a, layer_keys))
        elif isinstance(a, FactsAction):
            d = resolve_district(a.district)
            out.append(FactsAction(type="facts", district=d, fields=list(dict.fromkeys(a.fields))) if d else
                       UnsupportedAction(type="unsupported", reason="I don't know that district."))
        elif isinstance(a, (RankAction, ZoomAction, OverviewAction)):
            out.append(a)
        else:
            out.append(a)
    if all(isinstance(a, UnsupportedAction) for a in out) and out:
        reply = out[0].reason  # type: ignore[union-attr]
    else:
        reply = (parsed.reply or "").strip()
        if not reply or re.search(r"\d", reply) or len(reply) > MAX_REPLY_CHARS:
            if re.search(r"\d", reply or ""):
                log.info("assistant reply contained digits; replaced")
            reply = _default_reply(out)
    return AssistantResponse(reply=reply, actions=out[:MAX_ACTIONS])


# open_top moves the map and opens a profile, so it needs the user to have asked to see something.
_WANTS_TO_SEE = re.compile(r"\b(show|open|take|go|fly|see|display|zoom|navigate|view|visit|there)\b", re.I)


def enforce_open_top(resp: AssistantResponse, question: str) -> AssistantResponse:
    """Strip open_top unless the question asks to see/go somewhere (the model overused it)."""
    if _WANTS_TO_SEE.search(question):
        return resp
    for a in resp.actions:
        if isinstance(a, RankAction) and a.open_top:
            a.open_top = False
    return resp


# ── the model call ───────────────────────────────────────────────────────────────────────────────────

_SYSTEM = f"""\
You are the assistant for the Vayu Gati Jharkhand geospatial map: a public map of Jharkhand's 24 districts \
with layers for boundaries, imagery, land cover, protected areas, water, towns, transport, power, coal mines and plants, and \
satellite heat detections, and a profile for every district.

Turn the user's message (and the short conversation so far) into up to {MAX_ACTIONS} actions from this fixed set:
- set_layers: turn map layers on or off by key (from the list you are given). Use only=true to show just those layers.
- go_to: fly to the whole state, a district (kind "district", name one of the 24), or a named place \
(kind "place", the name as people write it, e.g. "Jhumri Tilaiya").
- facts: show chosen facts about one district. Fields: {", ".join(FIELDS)}. annual_rainfall, monsoon_rain_pct, \
winter_wind_speed, winter_wind_from and monsoon_wind_from (a compass direction the wind blows FROM) are ESTIMATES \
that Vayu Gati calculates from ERA5 area climate (not a town's weather), and builtup_pct is an estimate from satellite land cover: \
say "estimate" when you quote them; they are not official figures. Heights, tree cover, cropland and water shares are not offered. Rank only on numeric fields; the wind-direction fields are for facts.
- rank: rank all districts by one field (desc/asc, limit up to 10). open_top defaults to FALSE: a plain question \
("which district has the most forest?") only ranks and must not move the map. Set open_top=true only when the \
user explicitly asks to see or go to the winner ("show it", "take me there", "open it").
- zoom: zoom the map in or out one step (direction in/out).
- overview: a summary of the whole state from the checked data (the app computes the figures).
- follow_water: trace the surface water at a place: the land that drains to it and the path the water takes downstream \
(where it goes); it does not show ground water or springs. Use it when asked where the water, a river, a stream or rain at a place comes from, \
goes, flows or drains, or to "follow the water". place: the name of a town or village; river: optionally one of the \
major rivers you are given, to put the point on that river. With no place and no river the viewer picks a point on the \
map. This is a terrain-based estimate; never describe its results yourself (the app shows them).
- style_layers: change how layers are drawn: items of {{layer, opacity (percent, 10 to 100), move (top, bottom, up, down, \
above, below), relative_to (a layer key, for above/below)}}, or reset=true to put everything back. Use it for "make X \
see-through / fainter / dimmer / 50 percent", "bring X to the front / on top", "send X to the back", "put rivers above \
ground water". A layer must be on to be seen: if it is off (see the screen state), also use set_layers to switch it on. \
Names always stay on top and the full-map pictures (satellite, elevation, land cover, night lights) always stay at the \
bottom, so you cannot move those, but you can change their opacity.
- unsupported: when the request can't be done, with a short honest reason.

Rules, all of them important:
1. NEVER write a number, count, area, population or percentage in "reply". The app reads every figure from \
checked data and shows it with its source. Your reply is one short plain sentence about what you are doing, \
with no digits at all.
2. There are no air-quality readings on this map (only two government stations exist in the state, and no AQI \
is shown). If asked about air quality, pollution levels or forecasts, use unsupported and say the map holds \
geographic data, not readings. You may still offer to show likely sources of pollution as layers (coal mines, \
power plants, heat detections, roads, railways).
3. Do not claim causes or health effects. Do not guess. If a request is ambiguous, pick the most reasonable \
reading and say what you chose.
4. District names: use the Census spelling (Purbi Singhbhum, Pashchimi Singhbhum, Saraikela-Kharsawan, \
Kodarma, Hazaribagh, Sahibganj ...).
5. Combine actions when natural: e.g. "show coal mines and rivers in Hazaribagh" is go_to(district Hazaribagh) then \
set_layers(on coalmines, majorrivers). "Which district has the most forest?" is rank(forest_km2 desc). "Tell me about \
Ranchi" is go_to(district) plus facts(area, population, forest_pct, forest_km2).
6. The facilities layers (services, localgov: banks, fuel, bus stands, markets, block and panchayat headquarters) are the Ministry of \
Rural Development's roads-programme survey: a partial list, so you have NO counts or rankings for them. There is NO layer or data for \
schools or health facilities (removed: no complete official source): use unsupported for questions about them. Heat detections \
(fires) are also not available. The coal mine and coal plant layers are a partial research list (only mines placed exactly), and the streams and \
roads come from OpenStreetMap volunteers. Both are incomplete, so you have NO counts, rankings or "how many" for \
them: if asked how many coal mines or plants there are, or which district has the most, use unsupported and \
explain that these are partial lists, then offer to show the layer. Likewise there is no "people near a mine" or \
"what is within N km of a place" figure, and no ranking on the five-day heat detections.
7. You are told what is on the screen right now (layers on, open district, zoom). Use it. "I can't see it" or \
"where is it" usually means the layer is off, or it is too small at this zoom: switch it on and, for small things \
(peaks, kilns, schools, villages, substations, heat detections), also use zoom in; mention in the reply what the \
layer looks like (small dots, areas, lines). "Do it again", "that", "this" and "here" refer to the previous turn or \
the open district. "Tell me about this" with a district open is facts for that district; with none open it is an \
overview of the state. "Give me some info", "what is this map", "what can you do" is an overview action plus a \
short plain description of what the map holds and how to use it.
8. Explain layers from the layer notes you are given (what it shows, source, caveats) in plain words, without \
digits. The notes are the only truth about a layer: do not add facts beyond them.
9. With a district open, every layer shows inside that district only (the rest of the state is covered). So "use / show / \
turn on <layer> for / in / of <district>" is two actions: go_to(district) then set_layers(on that layer); do not leave \
the state view. "Show <layer> for the whole state" is go_to(state) then set_layers. Height, hills, low and high ground, relief: the layer "elevation" (colours by height, stretched across the open \
district) and "relief" (shaded relief and contours). The layer "waterflow" is the same water-tracing tool as a switch in the layers card: switching it on lets the viewer click \
any point. For a named place use follow_water instead. Water questions: "where does the water from Bokaro go?" is follow_water(place Bokaro). "Follow the Damodar at \
Ramgarh" is follow_water(place Ramgarh, river Damodar). Do not answer water questions with set_layers alone. Layer guidance: coal is "coalmines" and "coalplants"; iron ore mines (Global Energy Monitor) are "ironmines"; steel plants (Global Energy Monitor) are "steelplants"; forest or tree cover loss over time (a play-and-scrub time-lapse, 2001 to 2025) is "forestloss"; how surface water changed (permanent water in any two of the years 1990, 2000, 2005, 2010, 2015 and 2021, side by side) is "waterchange"; how lights at night changed (VIIRS, 2013 to 2021, two years side by side) is "lightschange"; how built-up area changed (GHSL, 1990 to 2020, two years side by side) is "builtchange"; how burn scars changed (MODIS burned area, 2005 to 2025, two years side by side) is "burnchange"; how nitrogen dioxide in the air (Sentinel-5P, 2019 to 2025, two years side by side) changed is "no2change"; how monsoon rain compares between two years (CHIRPS, June to September) is "rainchange"; where floods were mapped (Global Flood Database, 2000 to 2018) is "floodextent"; cement plants are "cementplants"; solar and hydro plants are "renewables"; outlines of mines and quarries of any mineral are "mining"; brick kilns and yards are "brickyards" (partial, OpenStreetMap); likely pollution sources are mining, brickyards, steelplants, cementplants, coalmines, coalplants, \
power, railways and roads; greenery is protected and landcover; people are \
places.
"""


def _client() -> anthropic.Anthropic | None:
    return anthropic.Anthropic(api_key=config.ANTHROPIC_API_KEY) if config.ANTHROPIC_API_KEY else None


def _state_block(state: MapState | None, layers: list[LayerRef]) -> str:
    if state is None:
        return ""
    labels = {l.key: l.label for l in layers}
    on = ", ".join(labels.get(k, k) for k in state.layers_on) or "none"
    zoom = "unknown" if state.zoom is None else ("the whole state" if state.zoom < 8 else "a district" if state.zoom < 10.5 else "close up")
    return (f"\nOn screen now: layers on: {on}. Open district: {state.district or 'none (state view)'}. "
            f"View: {zoom}{', tilted 3D' if state.view3d else ''}.\n")


MODEL_ATTEMPTS = 2  # one retry when the model's reply is cut off or the API hiccups


def ask(question: str, history: list[Turn], layers: list[LayerRef], state: MapState | None = None) -> AssistantResponse:
    client = _client()
    if client is None:
        log.warning("No ANTHROPIC_API_KEY set - assistant unavailable")
        return _unsupported("The assistant is not configured on this deployment.")
    layer_keys = {l.key for l in layers}
    layer_lines = "\n".join(f"- {l.key}: {l.label}" + (f" ({l.note})" if l.note else "") for l in layers)
    messages = [{"role": t.role, "content": t.text} for t in history[-MAX_HISTORY:]]
    river_line = ", ".join(river_names())
    messages.append({"role": "user", "content": f"Layers (key: label (note)):\n{layer_lines}\nMajor rivers: {river_line}\n{_state_block(state, layers)}\nMessage: {question}"})
    # the API needs the first message to be from the user
    while messages and messages[0]["role"] != "user":
        messages.pop(0)
    response = None
    for attempt in range(1, MODEL_ATTEMPTS + 1):
        try:
            response = client.messages.parse(
                model=JH_ASSISTANT_MODEL,
                max_tokens=900,
                system=_SYSTEM,
                output_format=AssistantResponse,
                messages=messages,
            )
        except (anthropic.APIError, ValidationError) as e:
            # An occasional reply is cut off mid-sentence (invalid JSON) or the API hiccups: ask once more before giving up.
            log.warning("Jharkhand assistant request failed (attempt %d of %d): %s", attempt, MODEL_ATTEMPTS, e)
            response = None
            continue
        if response.stop_reason == "max_tokens" and response.parsed_output is None:
            log.warning("Jharkhand assistant reply hit the token limit (attempt %d of %d)", attempt, MODEL_ATTEMPTS)
            continue
        break
    if response is None:
        return _unsupported("I couldn't process that right now. Please try again.")
    if response.stop_reason == "refusal":
        return _unsupported("I can't help with that request.")
    if response.parsed_output is None:
        return _unsupported("I couldn't understand that. Try rephrasing.")
    return enforce_open_top(validate(response.parsed_output, layer_keys), question)
