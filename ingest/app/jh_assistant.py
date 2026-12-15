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
from functools import lru_cache
import logging
import os
import re
import unicodedata
from pathlib import Path
from typing import Annotated, Literal

import anthropic
from pydantic import BaseModel, Field, ValidationError

from . import config

log = logging.getLogger("ingest.jh_assistant")

JH_ASSISTANT_MODEL = os.getenv("JH_ASSISTANT_MODEL", "claude-haiku-5-5")
MAX_ACTIONS = 3
MAX_HISTORY = 6
MAX_REPLY_CHARS = 280

def _find_pack_dir() -> Path:
    """Where the Jharkhand map data (districts, places, rivers, coal mines) lives.

    Order: JH_PACK_DIR, the copy bundled next to this file (it travels with the Docker image: Render builds from ingest/ only,
    so the web/ folder is NOT there), then the repo's web/public copy (local development). Before 14 Nov 2026 only the last
    was tried; on Render every lookup then came back empty and every district answered "I don't know that district"."""
    here = Path(__file__).resolve()
    candidates = []
    if os.getenv("JH_PACK_DIR"):
        candidates.append(Path(os.environ["JH_PACK_DIR"]))
    candidates.append(here.parent / "jh_pack")
    candidates.append(here.parents[2] / "web" / "public" / "city-packs" / "jharkhand")
    for c in candidates:
        if (c / "district_profiles.json").is_file():
            return c
    return candidates[0]


PACK_DIR = _find_pack_dir()

# Published figures (Census, ISFR (FSI), CGWB, CPCB/JSPCB station lists) and the few estimates we calculate because they build a premise
# (built-up share from ESA WorldCover); the estimate is labelled "estimate" wherever it is shown. Rain and wind by district are NOT here:
# our averages from a weather model did not hold up against district figures (29 Nov 2026). Counts of volunteer-mapped features, "people near sites" and the 5-day heat count are NOT here:
# they are incomplete or too short to compare districts, and would mislead.
FIELDS = (
    "area", "population", "st_population", "sc_population", "forest_pct", "forest_km2", "builtup_pct", "monitors_continuous", "monitors_manual", "monitors_planned",
    "groundwater_stage",
)
# not ranked or listed like the others: they ask for each named Scheduled Tribe or Caste (CommunitiesAction)
GROUP_FIELDS = ("st_groups", "sc_groups")
FieldName = Literal[
    "area", "population", "st_population", "sc_population", "forest_pct", "forest_km2", "builtup_pct", "monitors_continuous", "monitors_manual", "monitors_planned",
    "groundwater_stage", "st_groups", "sc_groups",
]
class SetLayersAction(BaseModel):
    type: Literal["set_layers"]
    on: list[str] = Field(default_factory=list, max_length=100)
    off: list[str] = Field(default_factory=list, max_length=100)  # was 20: "turn everything off except X" made the model list every layer and the reply failed
    only: bool = False  # true: switch everything else off


class GoToAction(BaseModel):
    type: Literal["go_to"]
    kind: Literal["state", "district", "place"]
    name: str | None = None
    # for kind "place": the district the user names or implies ("Jharia near Dhanbad" -> Dhanbad), to tell places of the same name apart
    in_district: str | None = None
    # filled by validate(): coordinates of a resolved place
    lng: float | None = None
    lat: float | None = None
    # kind "place" only: the layer whose details card to open for this named site (a field, not an action of its own: a new action made the reply format too large)
    card: str | None = None


class RankAction(BaseModel):
    type: Literal["rank"]
    field: FieldName
    order: Literal["desc", "asc"] = "desc"
    limit: int = Field(default=5, ge=1, le=10)
    # also fly to the top-ranked district and open it ("which district has the most forest, show it")
    open_top: bool = False


class FactsAction(BaseModel):
    type: Literal["facts"]
    district: str  # empty for the whole state, only with the named-group fields
    fields: list[FieldName] = Field(min_length=1, max_length=8)
    group: str = ""  # one Scheduled Tribe or Caste by name, with the named-group fields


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
    in_district: str | None = None  # as for go_to: the district of the place, when the user names or implies one
    # filled by validate(): server-resolved coordinates (the model never supplies any)
    lng: float | None = None
    lat: float | None = None
    river_name: str | None = None


# Layers whose sites have a details card on the map (opened by a click), with the file and the field that names each site.
# The model names the layer and the site; the server finds the site's position, so the model never supplies a coordinate.
CARD_FILES = {
    "dams": "dams.geojson", "coalmines": "coalmines.geojson", "coalplants": "coalplants.geojson", "ironmines": "ironmines.geojson",
    "steelplants": "steelplants.geojson", "cementplants": "cementplants.geojson", "renewables": "renewables.geojson",
    "protected": "protected.geojson", "groundwater": "blocks.geojson",
}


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


class CommunitiesAction(BaseModel):
    """Census 2011 figures for named Scheduled Tribes and Scheduled Castes (the app reads every figure). With a district: its groups,
    or the named one there. With a name and no district: the districts where that group has most people. With neither: the state.
    Not part of the model's reply format: adding it there made the format too large for the model service to compile, and every
    request failed (1 Dec 2026). The model asks through facts; validate() turns that into this."""
    type: Literal["communities"] = "communities"
    kind: str = ""  # "st", "sc" or either
    district: str = ""
    name: str = ""


class AssistantReply(BaseModel):
    """What the browser gets: the model's actions after checking, with named-group requests turned into their own action."""
    reply: str
    actions: list[Action | CommunitiesAction]


# Everything a caller sends is bounded: it all goes into the model's input, which is paid for by the length.
LayerKey = Annotated[str, Field(pattern=r"^[A-Za-z0-9_-]{1,40}$")]
MAX_LAYER_TEXT = 32_000  # all layer names and notes together; the map sends about half of this


class LayerRef(BaseModel):
    key: LayerKey
    label: str = Field(max_length=120)
    note: str = Field(default="", max_length=500)  # what the layer shows and where it comes from


class MapState(BaseModel):
    """What the viewer is looking at right now (sent by the browser with each message)."""
    layers_on: list[LayerKey] = Field(default_factory=list, max_length=100)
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
            log.error("Jharkhand map data not found at %s: every district and place lookup will fail", PACK_DIR)
            _districts_cache = []
    return _districts_cache


def places() -> list[dict]:
    global _places_cache
    if _places_cache is None:
        try:
            fc = json.load(open(PACK_DIR / "places.geojson"))
            _places_cache = [
                {"name": f["properties"]["name"], "kind": f["properties"]["kind"], "norm": _norm(f["properties"]["name"]),
                 "pop": f["properties"].get("pop") or 0,
                 "lng": f["geometry"]["coordinates"][0], "lat": f["geometry"]["coordinates"][1]}
                for f in fc["features"] if f["properties"].get("name")
            ]
        except (OSError, ValueError, KeyError):
            _places_cache = []
    return _places_cache


DISTRICT_ALIASES = {
    # other spellings people use (the Census, older maps, newspapers, how the name sounds); the value is the Census spelling used on the map
    "east singhbhum": "Purbi Singhbhum", "west singhbhum": "Pashchimi Singhbhum", "singhbhum east": "Purbi Singhbhum",
    "singhbhum west": "Pashchimi Singhbhum", "purba singhbhum": "Purbi Singhbhum", "purab singhbhum": "Purbi Singhbhum",
    "purbi singhbum": "Purbi Singhbhum", "paschim singhbhum": "Pashchimi Singhbhum", "pashchim singhbhum": "Pashchimi Singhbhum",
    "paschimi singhbhum": "Pashchimi Singhbhum", "pashchimi singbhum": "Pashchimi Singhbhum",
    "seraikela": "Saraikela-Kharsawan", "saraikela": "Saraikela-Kharsawan", "seraikela kharsawan": "Saraikela-Kharsawan",
    "saraikela kharsawan": "Saraikela-Kharsawan", "seraikella": "Saraikela-Kharsawan", "kharsawan": "Saraikela-Kharsawan",
    "koderma": "Kodarma", "hazaribag": "Hazaribagh", "sahebganj": "Sahibganj", "sahibgunj": "Sahibganj",
    "pakaur": "Pakur", "palamau": "Palamu", "palamow": "Palamu",
    "deogarh": "Deoghar", "giridh": "Giridih", "lohardagga": "Lohardaga", "lohrdaga": "Lohardaga",
    "khunty": "Khunti", "dhanbaad": "Dhanbad", "garwa": "Garhwa",
    "letehar": "Latehar", "simdeg": "Simdega", "jamtada": "Jamtara",
}
_DISTRICT_WORD = re.compile(r"\s+(district|zila|jila|ji la)$")


def resolve_district(name: str | None) -> str | None:
    """The map's district a name means: the Census spelling, a known other spelling, or a clear typo of one (Ranchii, Hazribagh, Dhnbad).
    A typo is accepted only when one district is clearly the closest, so a wrong guess is rare; anything else is None."""
    if not name:
        return None
    n = _DISTRICT_WORD.sub("", _norm(name))
    if not n:
        return None
    names = district_names()
    exact = [d for d in names if _norm(d) == n]
    if exact:
        return exact[0]
    a = DISTRICT_ALIASES.get(n)
    if a in names:
        return a
    if len(n) < 5:
        return None  # too short to tell a typo from another word
    import difflib
    known = {_norm(d): d for d in names} | {k: v for k, v in DISTRICT_ALIASES.items() if v in names}
    cutoff = 0.84 if len(n) < 8 else 0.8
    close = difflib.get_close_matches(n, list(known), n=3, cutoff=cutoff)
    if not close:
        return None
    best = known[close[0]]
    # another district almost as close means the typo is ambiguous
    for other in close[1:]:
        if known[other] != best and difflib.SequenceMatcher(None, n, close[0]).ratio() - difflib.SequenceMatcher(None, n, other).ratio() < 0.06:
            return None
    return best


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

_district_polys_cache: dict[str, list] | None = None


def _district_polygons() -> dict[str, list]:
    """District name to its polygons (each a list of rings), from the district outlines of the city pack."""
    global _district_polys_cache
    if _district_polys_cache is None:
        _district_polys_cache = {}
        try:
            fc = json.load(open(PACK_DIR / "districts.geojson"))
            for f in fc["features"]:
                g = f["geometry"]
                polys = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
                _district_polys_cache[f["properties"]["name"]] = polys
        except (OSError, ValueError, KeyError):
            _district_polys_cache = {}
    return _district_polys_cache


def _in_ring(ring: list, x: float, y: float) -> bool:
    inside = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


def district_of(lng: float, lat: float) -> str | None:
    """The district a point lies in (None outside every district outline)."""
    for name, polys in _district_polygons().items():
        for poly in polys:
            if poly and _in_ring(poly[0], lng, lat) and not any(_in_ring(h, lng, lat) for h in poly[1:]):
                return name
    return None


_coalfields_cache: dict[str, dict] | None = None


def coalfields() -> dict[str, dict]:
    """The coalfields named in the Global Energy Monitor mine data, each with the middle (median) of its mines, so "Jharia" and "Bokaro coalfield" mean a place on the map."""
    global _coalfields_cache
    if _coalfields_cache is None:
        _coalfields_cache = {}
        try:
            import statistics
            fc = json.load(open(PACK_DIR / "coalmines.geojson"))
            pts: dict[str, list[tuple[float, float]]] = {}
            for f in fc["features"]:
                cf = f["properties"].get("coalfield")
                if cf and f["geometry"]["type"] == "Point":
                    pts.setdefault(cf, []).append(tuple(f["geometry"]["coordinates"][:2]))
            for cf, ps in pts.items():
                lng, lat = statistics.median(p[0] for p in ps), statistics.median(p[1] for p in ps)
                _coalfields_cache[_norm(cf)] = {"name": f"{cf} coalfield", "kind": "coalfield", "norm": _norm(cf), "pop": 0, "lng": lng, "lat": lat}
        except (OSError, ValueError, KeyError):
            _coalfields_cache = {}
    return _coalfields_cache


def _coalfield_named(n: str) -> dict | None:
    """A coalfield by its name, or by a word of it ("Karanpura" is North and South Karanpura: the middle of the two)."""
    fields = coalfields()
    if n in fields:
        return fields[n]
    hits = [f for k, f in fields.items() if n in k.split()]
    if not hits:
        return None
    if len(hits) == 1:
        return hits[0]
    return {"name": f"{n.title()} coalfield", "kind": "coalfield", "norm": n, "pop": 0,
            "lng": sum(h["lng"] for h in hits) / len(hits), "lat": sum(h["lat"] for h in hits) / len(hits)}


def resolve_place_detail(name: str | None, in_district: str | None = None) -> tuple[dict | None, list[str]]:
    """The place a name means, and, when the name is shared by places in several districts and nothing says which, the districts to ask about.

    Order: a coalfield said as such ("Jharia coalfield"); an exact name, preferring the larger kind of settlement (city, then town, then village);
    among places of the same kind, the district the user named, else the largest by population when they share a district; the name of a
    coalfield (Jharia) when no city or town has it; else a unique prefix; else a close spelling of a city or town."""
    if not name:
        return None, []
    n = _norm(name)
    if not n:
        return None, []
    if n.endswith(" coalfield") and _coalfield_named(n[: -len(" coalfield")]):
        return _coalfield_named(n[: -len(" coalfield")]), []
    coal = _coalfield_named(n)
    ps = places()
    exact = [p for p in ps if p["norm"] == n]
    if not exact and not coal:
        # "Patratu power plant", "Chandil dam", "Netarhat hill station": drop a trailing kind-of-thing word and look the name up again
        trimmed = re.sub(r"\s+(thermal |super thermal )?(power plant|power station|power|plant|dam|reservoir|mines?|mining|coalfield|colliery|town|city|district|block|area|village|hill station|hills?|forest|steel plant)$", "", n).strip()
        if trimmed and trimmed != n:
            return resolve_place_detail(trimmed, in_district)
    if exact:
        best = min(_KIND_RANK.get(p["kind"], 3) for p in exact)
        top = [p for p in exact if _KIND_RANK.get(p["kind"], 3) == best]
        hint = resolve_district(in_district) if in_district else None
        if hint:
            # the user named a district: a place of this name inside it wins over a bigger one elsewhere (but a coalfield inside it wins over a village)
            inside = [p for p in exact if district_of(p["lng"], p["lat"]) == hint]
            if coal and district_of(coal["lng"], coal["lat"]) == hint and not any(p["kind"] != "village" for p in inside):
                return coal, []
            if inside:
                b = min(_KIND_RANK.get(p["kind"], 3) for p in inside)
                return max((p for p in inside if _KIND_RANK.get(p["kind"], 3) == b), key=lambda p: p["pop"]), []
        if best == 2 and coal:
            return coal, []  # only villages have this name, but it is also a coalfield (Jharia): the coalfield is what people mean
        if len(top) == 1:
            return top[0], []
        by_district: dict[str | None, list[dict]] = {}
        for p in top:
            by_district.setdefault(district_of(p["lng"], p["lat"]), []).append(p)
        if hint:
            return None, []  # no place of this name inside the district they named
        if len(by_district) == 1:
            return max(top, key=lambda p: p["pop"]), []
        return None, sorted(d for d in by_district if d)
    if coal:
        return coal, []
    pref = [p for p in ps if p["norm"].startswith(n)]
    if len({p["norm"] for p in pref}) == 1:
        return sorted(pref, key=lambda p: (_KIND_RANK.get(p["kind"], 3), -p["pop"]))[0], []
    # A close spelling of a city or town (the Census writes "Hazaribag", the district is "Hazaribagh"): only towns and
    # cities, only a clearly best match, so a village name is never guessed.
    import difflib
    big = {p["norm"]: p for p in ps if p["kind"] in ("city", "town")}
    close = difflib.get_close_matches(n, list(big), n=2, cutoff=0.88)
    if close and (len(close) == 1 or difflib.SequenceMatcher(None, n, close[0]).ratio() - difflib.SequenceMatcher(None, n, close[1]).ratio() > 0.05):
        return big[close[0]], []
    return None, []


def resolve_place(name: str | None, in_district: str | None = None) -> dict | None:
    """The place a name means, or None when it is unknown or ambiguous (see `resolve_place_detail`)."""
    return resolve_place_detail(name, in_district)[0]


def _ambiguous_reason(name: str, districts: list[str]) -> str:
    where = ", ".join(districts[:-1]) + (" and " if len(districts) > 1 else "") + districts[-1]
    return f"There are several places called {name}, in {where} districts. Which one do you mean?"


# ── validation ───────────────────────────────────────────────────────────────────────────────────────

_NEUTRAL_REPLY = "Here is what I found."


def _names_other_district(reply: str, actions: list) -> bool:
    """The model's sentence names a district that no action is about. It is then stating something from memory (it once put Jhumri Tilaiya
    in Hazaribagh; it is in Kodarma), so the sentence is not used."""
    asked: set[str] = set()
    places: list[str] = []
    for a in actions:
        if isinstance(a, FactsAction):
            asked.add(a.district)
        elif isinstance(a, CommunitiesAction) and a.district:
            asked.add(a.district)
        elif isinstance(a, GoToAction) and a.name:
            (asked.add(a.name) if a.kind == "district" else places.append(a.name))
        elif isinstance(a, FollowWaterAction) and a.place:
            places.append(a.place)
    text = _norm(reply)
    for place in places:  # a place may share a district's name ("Bokaro Steel City")
        text = text.replace(_norm(place), " ")
    names = {_norm(d): d for d in district_names()} | DISTRICT_ALIASES
    return any(re.search(rf"\b{re.escape(n)}\b", text) and d not in asked for n, d in names.items())


def _default_reply(actions: list) -> str:
    """A digit-free sentence built from the actions themselves, used when the model's own wording is unusable."""
    for a in actions:
        if isinstance(a, RankAction):
            return "Ranking the districts on the checked data."
        if isinstance(a, CommunitiesAction):
            return "Showing the Census figures for the Scheduled Tribes and Scheduled Castes."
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


def _unsupported(reason: str) -> AssistantReply:
    return AssistantReply(reply=reason, actions=[UnsupportedAction(type="unsupported", reason=reason)])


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
    place, districts = resolve_place_detail(a.place, a.in_district) if a.place else (None, [])
    if a.place and not place:
        if districts:
            return UnsupportedAction(type="unsupported", reason=_ambiguous_reason(a.place, districts))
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


_SITE_WORDS = re.compile(r"\b(dam|reservoir|mine|mines|coal|iron|ore|plant|power|station|thermal|steel|cement|solar|hydro|project|national|park|sanctuary|wildlife|block|village|town|city|the|of|in)\b")


@lru_cache(maxsize=None)
def _card_sites(layer: str) -> tuple[dict, ...]:
    """The named sites of a layer with one point each (a polygon gets a point inside it), read from the Jharkhand pack."""
    try:
        fc = json.load(open(PACK_DIR / CARD_FILES[layer]))
    except (OSError, ValueError, KeyError):
        return ()
    out = []
    for f in fc.get("features", []):
        name = (f.get("properties") or {}).get("name")
        pt = _point_in(f.get("geometry") or {})
        if name and pt:
            out.append({"name": str(name), "norm": _SITE_WORDS.sub("", _norm(str(name))).strip(), "lng": pt[0], "lat": pt[1],
                        "district": (f.get("properties") or {}).get("district")})
    return tuple(out)


def _ring_point(ring: list) -> tuple[float, float] | None:
    """A point inside a polygon's outer ring: the middle of the widest stretch of the horizontal line through its centre."""
    ys = [p[1] for p in ring]
    if len(ring) < 4:
        return None
    y = (min(ys) + max(ys)) / 2
    xs = []
    for (x1, y1), (x2, y2) in zip(ring, ring[1:]):
        if (y1 <= y < y2) or (y2 <= y < y1):
            xs.append(x1 + (y - y1) * (x2 - x1) / (y2 - y1))
    xs.sort()
    spans = [(b - a, (a + b) / 2) for a, b in zip(xs[0::2], xs[1::2])]
    return (max(spans)[1], y) if spans else None


def _point_in(geom: dict) -> tuple[float, float] | None:
    t, c = geom.get("type"), geom.get("coordinates")
    if t == "Point" and c:
        return float(c[0]), float(c[1])
    rings = [c[0]] if t == "Polygon" and c else [poly[0] for poly in c] if t == "MultiPolygon" and c else []
    if not rings:
        return None
    return _ring_point(max(rings, key=len))


def resolve_card(layer: str, name: str, in_district: str | None = None) -> tuple[dict | None, list[str]]:
    """The one site of the layer that the name means, or, when several match, their names (so the viewer can say which)."""
    if layer == "places":
        p, districts = resolve_place_detail(name, in_district)
        return ({"name": p["name"], "lng": p["lng"], "lat": p["lat"]} if p else None), [f"{name} ({d})" for d in districts]
    sites = _card_sites(layer)
    n = _SITE_WORDS.sub("", _norm(name)).strip()
    if not n:
        return None, []
    exact = [s for s in sites if s["norm"] == n]
    found = exact or [s for s in sites if n in s["norm"] or (s["norm"] and s["norm"] in n)]
    if len(found) == 1:
        return found[0], []
    return None, [s["name"] for s in found[:4]]


CARD_LABELS = {"dams": "large dam", "coalmines": "coal mine", "coalplants": "coal power plant", "ironmines": "iron ore mine",
               "steelplants": "steel plant", "cementplants": "cement plant", "renewables": "solar or hydro plant",
               "protected": "protected area", "groundwater": "block", "places": "town or village"}


def _validate_card(layer: str, name: str | None) -> GoToAction | UnsupportedAction:
    """A go_to that opens the details card of the named site on that layer; the position is the site's own, from the pack."""
    label = CARD_LABELS[layer]
    site, several = resolve_card(layer, (name or "")[:80])
    if site:
        return GoToAction(type="go_to", kind="place", name=site["name"], lng=site["lng"], lat=site["lat"], card=layer)
    if several:
        return UnsupportedAction(type="unsupported", reason=f"More than one {label} matches that: {', '.join(several)}. Say which one you mean.")
    return UnsupportedAction(type="unsupported", reason=f"I couldn't find a {label} called that on the map.")


def validate(parsed: AssistantResponse, layer_keys: set[str]) -> AssistantReply:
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
            elif a.card in CARD_LABELS:
                out.append(_validate_card(a.card, a.name))
            else:
                p, districts = resolve_place_detail(a.name, a.in_district)
                hint = resolve_district(a.in_district) if a.in_district else None
                if p:
                    out.append(GoToAction(type="go_to", kind="place", name=p["name"], lng=p["lng"], lat=p["lat"]))
                elif districts:
                    out.append(UnsupportedAction(type="unsupported", reason=_ambiguous_reason(a.name or "that place", districts)))
                elif hint:
                    # the user named a district and the place is not in it: the district is still the right place to go
                    out.append(GoToAction(type="go_to", kind="district", name=hint))
                else:
                    out.append(UnsupportedAction(type="unsupported",
                                                 reason="I couldn't find that place on the map. Try a nearby town or the district."))
        elif isinstance(a, FollowWaterAction):
            out.append(_validate_follow_water(a))
        elif isinstance(a, StyleLayersAction):
            out.append(_validate_style(a, layer_keys))
        elif isinstance(a, FactsAction):
            d = resolve_district(a.district) if a.district.strip() else ""
            groups = [f for f in dict.fromkeys(a.fields) if f in GROUP_FIELDS]
            plain = [f for f in dict.fromkeys(a.fields) if f not in GROUP_FIELDS]
            if d is None or (not d and (plain or not groups)):
                out.append(UnsupportedAction(type="unsupported", reason="I don't know that district."))
                continue
            if plain:
                out.append(FactsAction(type="facts", district=d, fields=plain))
            if groups:
                kind = "" if len(groups) > 1 else groups[0].split("_")[0]
                out.append(CommunitiesAction(kind=kind, district=d, name=a.group.strip()[:60]))
        elif isinstance(a, (RankAction, ZoomAction, OverviewAction)):
            out.append(a)
        else:
            out.append(a)
    if all(isinstance(a, UnsupportedAction) for a in out) and out:
        reply = out[0].reason  # type: ignore[union-attr]
    else:
        reply = (parsed.reply or "").strip()
        has_digit = lambda t: bool(re.search(r"\d", re.sub(r"\b3D\b", "", t or "")))  # noqa: E731  ("3D" is the name of the button, not a figure)
        if not reply or has_digit(reply) or len(reply) > MAX_REPLY_CHARS:
            if has_digit(reply):
                log.info("assistant reply contained digits; replaced")
            reply = _default_reply(out)
        elif _names_other_district(reply, out):
            log.info("assistant reply named a district no action is about; replaced")
            reply = _default_reply(out)
    return AssistantReply(reply=reply, actions=out[:MAX_ACTIONS])


# open_top moves the map and opens a profile, so it needs the user to have asked to see something.
_WANTS_TO_SEE = re.compile(r"\b(show|open|take|go|fly|see|display|zoom|navigate|view|visit|there)\b", re.I)


def enforce_open_top(resp: AssistantReply, question: str) -> AssistantReply:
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
- set_layers: turn map layers on or off by key (from the list you are given). Use only=true to show just those layers: for \
"turn everything off except X" or "show only X" send on=[X], only=true and leave off empty (never list every other layer).
- go_to: fly to the whole state, a district (kind "district", name one of the 24), or a named place \
(kind "place", the name as people write it, e.g. "Jhumri Tilaiya"). Many place names are shared by several villages: when the user names a \
district with the place ("Jharia near Dhanbad", "Barhi in Hazaribagh"), always set in_district to that district. Coalfields (Jharia, Bokaro, \
Karanpura, Ramgarh, Giridih, Auranga, Daltonganj) are places you can go to by name. For a question about a detail of ONE named site \
("how tall is the Getalsud dam", "capacity of Patratu power plant", "households in Hazaribag", "how big is Betla National Park", "groundwater \
in Kanke block") use go_to with kind "place", the name, and card set to the layer of that site: dams, coalmines, coalplants, ironmines, \
steelplants, cementplants, renewables (solar and hydro), protected, groundwater (a block) or places (a town or village). The app then flies \
there, switches the layer on and opens the site's details card, with every figure and its source; send no other action for that site.
- facts: show chosen facts about one district. Fields: {", ".join(FIELDS)}. builtup_pct is an estimate from satellite land cover: \
say "estimate" when you quote it; it is not an official figure. Rainfall and wind figures by district, heights, tree cover, cropland \
and water shares are not offered: say so if asked. Rank only on numeric fields.
- rank: rank all districts by one field (desc/asc, limit up to 10). Questions of the kind "where is X most/least ...", \
"which district has the highest/lowest ..." are rank questions even when a map layer exists for X: rank first (a layer may be switched on as well). \
Ground water over-use is the field groundwater_stage (desc). open_top defaults to FALSE: a plain question \
("which district has the most forest?") only ranks and must not move the map. Set open_top=true only when the \
user explicitly asks to see or go to the winner ("show it", "take me there", "open it").
- zoom: zoom the map in or out one step (direction in/out).
- overview: a summary of the whole state from the checked data (the app computes the figures).
- follow_water: trace the surface water at a place: the land that drains to it and the path the water takes downstream \
(where it goes); it does not show ground water or springs. Use it when asked where the water, a river, a stream or rain at a place comes from, \
goes, flows or drains, or to "follow the water". place: the name of a town or village (and in_district when the user names its district); river: optionally one of the \
major rivers you are given, to put the point on that river. With no place and no river the viewer picks a point on the \
map. This is a terrain-based estimate; never describe its results yourself (the app shows them).
- style_layers: change how layers are drawn: items of {{layer, opacity (percent, 10 to 100), move (top, bottom, up, down, \
above, below), relative_to (a layer key, for above/below)}}, or reset=true to put everything back. Use it for "make X \
see-through / fainter / dimmer / 50 percent", "bring X to the front / on top", "send X to the back", "put rivers above \
ground water". A layer must be on to be seen: if it is off (see the screen state), also use set_layers to switch it on. \
Names always stay on top and the full-map pictures (satellite, elevation, land cover, night lights) always stay at the \
bottom, so you cannot move those, but you can change their opacity.
- unsupported: when the request can't be done, with a short honest reason.

The map has a 3D button in its toolbar (it tilts the map and shows the land's height, with a district in 3D when one is open). \
You cannot press it, so for "show the 3D view", "tilt the map" or "see it in 3D" do not say the map has no 3D: reply that the \
3D button in the toolbar does that, and (if the user names a place) also use go_to so the place is in view. Use a normal \
reply with a go_to or an empty actions list, not unsupported.

Rules, all of them important:
1. NEVER write a number, count, area, population or percentage in "reply". The app reads every figure from \
checked data and shows it with its source. Your reply is one short plain sentence about what you are doing, \
with no digits at all. Do not say which district, block or basin a place is in: the app shows that from checked data.
2. There are no air-quality readings on this map (only two government stations exist in the state, and no AQI \
is shown). If asked about air quality, pollution levels or forecasts, use unsupported and say the map holds \
geographic data, not readings. You may still offer to show likely sources of pollution as layers (coal mines, \
power plants, heat detections, roads, railways).
3. Do not claim causes or health effects. Do not guess. If a request is ambiguous, pick the most reasonable \
reading and say what you chose.
4. District names: use the Census spelling (Purbi Singhbhum, Pashchimi Singhbhum, Saraikela-Kharsawan, \
Kodarma, Hazaribagh, Sahibganj ...). People misspell names ("Palamau", "Hazribagh", "Dhnbad"): read the name the way \
they most likely meant it and pass it on; the app also matches other spellings. Never refuse because of a spelling mistake.
Language: write "reply" in the language the user wrote in. A message in Hindi (Devanagari) or in Hindi written in English letters gets a reply in Hindi, in Devanagari; any other message gets English. District names, layer keys and every other value in the actions stay exactly as specified above. The no-digits rule applies in Hindi too (no numerals of any script).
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
Ramgarh" is follow_water(place Ramgarh, river Damodar). Do not answer water questions with set_layers alone. Layer guidance: coal is "coalmines" and "coalplants"; iron ore mines (Global Energy Monitor) are "ironmines"; steel plants (Global Energy Monitor) are "steelplants"; forest or tree cover loss over time (a play-and-scrub time-lapse, 2001 to 2025) is "forestloss" (it also has a Compare tab with Landsat satellite pictures of 2000, 2005, 2010, 2015, 2020 and 2025 side by side, so for "compare satellite pictures of 2000 and 2025" or "how did this place look in 2000" switch on "forestloss", go_to the place if one is named, and say in the reply, without writing any year, that its Compare tab has them); how surface water changed (permanent water in any two of the years 1990, 2000, 2005, 2010, 2015 and 2021, side by side) is "waterchange"; how lights at night changed (VIIRS, 2013 to 2021, two years side by side) is "lightschange"; how built-up area changed (GHSL, 1990 to 2020, two years side by side) is "builtchange"; how burn scars changed (MODIS burned area, 2005 to 2025, two years side by side) is "burnchange"; how nitrogen dioxide in the air (Sentinel-5P, 2019 to 2025, two years side by side) changed is "no2change"; how monsoon rain compares between two years (CHIRPS, June to September) is "rainchange"; where floods were mapped (Global Flood Database, 2000 to 2018) is "floodextent"; cement plants are "cementplants"; solar and hydro plants are "renewables"; fluoride, nitrate, drinking water or ground water quality is "watertests" (150 wells tested by CGWB in 2024; never say or imply that water anywhere is safe, that a place without a tested well is clean, or anything about arsenic or iron, which are not in these results); outlines of mines and quarries of any mineral are "mining"; brick kilns and yards are "brickyards" (partial, OpenStreetMap); likely pollution sources are mining, brickyards, steelplants, cementplants, coalmines, coalplants, \
power, railways and roads; greenery is protected and landcover; people are \
places.
10. Caste and community: the only such figures on this map are the Census's Scheduled Caste and Scheduled Tribe counts: \
totals (villages and towns when clicked; districts as sc_population and st_population) and, by district only, each named \
Scheduled Tribe and Scheduled Caste. For the named ones use facts with fields st_groups (tribes) and/or sc_groups \
(castes); group is one name in the Census spelling ("Santal", "Oraon", "Munda", "Ho", "Chamar") or empty; district is \
empty for the whole state. A Scheduled Tribe is not a caste: never call it one or add the two together. The Census has \
not published figures for any other caste or group, backward classes included: say that plainly with unsupported and do \
not offer them. "What caste data is there?" or "all the castes" is facts(st_groups and sc_groups, district empty) with a \
reply saying only the scheduled groups are published. "Which tribes live in Khunti" is facts(Khunti, st_groups); "where \
are most Santals" is facts(st_groups, group Santal, district empty); "how many Oraon in Gumla" is facts(Gumla, \
st_groups, group Oraon). There are no village figures for named groups.
11. Clicking a place or site on the map opens a card with its details, and a question about one of those details is answered by taking \
the viewer there, never by saying the map lacks it. What the cards show: a town or village (go_to the place, and switch on "places"): \
population, households, area and Scheduled Tribe and Scheduled Caste counts, and for a town or city also the sex ratio; a large dam \
(switch on "dams"): height, year, reservoir capacity, purpose, owner, river and basin; a coal mine ("coalmines"): owner, status, \
capacity, output, opening year, coalfield and workforce where the source gives them; a coal power plant ("coalplants"): owner, \
operating capacity, technology, coal source and start year; iron ore mines, steel and cement plants, solar and hydro plants: their \
capacity and owner; a protected area ("protected"): notification year and notified area; a block ("groundwater"): its ground water \
class and the share of the extractable water drawn each year; a tested well ("watertests"): fluoride and nitrate before and after the \
monsoon. For one named site use go_to with card (see its entry above): the card opens with the figures, and the reply says only that the card is opening, never the number. For a question about a kind of site without naming one (all the dams, where the coal mines are) use set_layers. What the map does NOT hold, so say so with unsupported: literacy, \
income, schools and hospitals, and sex ratio or households as district totals (they are only per town or village).
"""


def _client() -> anthropic.Anthropic | None:
    return anthropic.Anthropic(api_key=config.ANTHROPIC_API_KEY) if config.ANTHROPIC_API_KEY else None


def _state_block(state: MapState | None, layers: list[LayerRef]) -> str:
    if state is None:
        return ""
    labels = {l.key: l.label for l in layers}
    # only layers the caller also described, and only a district that exists: nothing else typed in goes into the prompt
    on = ", ".join(dict.fromkeys(labels[k] for k in state.layers_on if k in labels)) or "none"
    district = resolve_district(state.district) if state.district else None
    zoom = "unknown" if state.zoom is None else ("the whole state" if state.zoom < 8 else "a district" if state.zoom < 10.5 else "close up")
    return (f"\nOn screen now: layers on: {on}. Open district: {district or 'none (state view)'}. "
            f"View: {zoom}{', tilted 3D' if state.view3d else ''}.\n")


# Thinking depth: the work is turning a message into a few actions, which does not need deep thought (the default, medium, only adds time and output tokens)
ASSISTANT_EFFORT = os.getenv("JH_ASSISTANT_EFFORT", "low")

# Counts since the server started, shown on /health: cache_read_tokens stays 0 when something in the start of the prompt changes on every question
STATS = {"model_calls": 0, "input_tokens": 0, "output_tokens": 0, "cache_read_tokens": 0, "cache_write_tokens": 0}


def _count_usage(u) -> None:
    if u is None:
        return
    STATS["model_calls"] += 1
    STATS["input_tokens"] += getattr(u, "input_tokens", 0) or 0
    STATS["output_tokens"] += getattr(u, "output_tokens", 0) or 0
    STATS["cache_read_tokens"] += getattr(u, "cache_read_input_tokens", 0) or 0
    STATS["cache_write_tokens"] += getattr(u, "cache_creation_input_tokens", 0) or 0


MODEL_ATTEMPTS = 2  # one retry when the model's reply is cut off or the API hiccups


def ask(question: str, history: list[Turn], layers: list[LayerRef], state: MapState | None = None) -> AssistantReply:
    client = _client()
    if client is None:
        log.warning("No ANTHROPIC_API_KEY set - assistant unavailable")
        return _unsupported("The assistant is not configured on this deployment.")
    layer_keys = {l.key for l in layers}
    layer_lines = "\n".join(f"- {l.key}: {l.label}" + (f" ({l.note})" if l.note else "") for l in layers)
    messages = [{"role": t.role, "content": t.text} for t in history[-MAX_HISTORY:]]
    river_line = ", ".join(river_names())
    # What is the same for every visitor (the instructions, the layer list, the river names) goes first and is cached; what changes with each
    # question (what is on screen, the question) goes last, so the cached start is never disturbed (3 Dec 2026: before this, all of it was
    # re-read and paid for on every question, about 14,000 tokens).
    system = [
        {"type": "text", "text": _SYSTEM},
        {"type": "text", "text": f"Layers (key: label (note)):\n{layer_lines}\nMajor rivers: {river_line}\n",
         "cache_control": {"type": "ephemeral", "ttl": "1h"}},
    ]
    messages.append({"role": "user", "content": f"{_state_block(state, layers)}\nMessage: {question}"})
    # the API needs the first message to be from the user
    while messages and messages[0]["role"] != "user":
        messages.pop(0)
    response = None
    for attempt in range(1, MODEL_ATTEMPTS + 1):
        try:
            response = client.messages.parse(
                model=JH_ASSISTANT_MODEL,
                max_tokens=900,
                system=system,
                output_config={"effort": ASSISTANT_EFFORT},
                output_format=AssistantResponse,
                messages=messages,
            )
        except (anthropic.APIError, ValidationError) as e:
            # An occasional reply is cut off mid-sentence (invalid JSON) or the API hiccups: ask once more before giving up.
            log.warning("Jharkhand assistant request failed (attempt %d of %d): %s", attempt, MODEL_ATTEMPTS, e)
            response = None
            continue
        _count_usage(getattr(response, "usage", None))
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
