"""Draw power, steel and cement plants and brick yards as ground outlines instead of dots, where OpenStreetMap has mapped one.

    ingest/.venv/bin/python ingest/scripts/jharkhand/plant_outlines.py

Reads the OpenStreetMap extract (ingest/data/osm/eastern-zone-latest.osm.pbf), the plant points in web/public/city-packs/jharkhand
(coalplants, steelplants, cementplants, renewables: Global Energy Monitor) and the mapped brick yard shapes (osm_mines.geojson).
Run it again after any of those is rebuilt. Writes <name>outlines.geojson beside the points, and sets has_outline on each plant shown by one.

Rules (a plant that fits none keeps a small ring on the map):
  coal power   the smallest area tagged power=plant that holds the point (or is within NEAR_M); otherwise the smallest industrial area holding it
               (captive plants stand inside their works)
  steel, cement   the smallest industrial area or works that holds the point
  solar, hydro    only an area tagged power=plant of at least MIN_POWER_KM2 holding the point or within NEAR_M (a rooftop panel inside an
                  industrial estate says nothing about the estate)
  planned plants are never matched.
An outline is the mapped industrial ground the tracker places the plant on; it does not say all of that ground is the plant.
Brick yards are drawn as OpenStreetMap mapped them (the points file reduced each to its centre).
"""
from __future__ import annotations

import json
import math
from pathlib import Path

import osmium
from osmium.geom import GeoJSONFactory
from shapely.affinity import scale
from shapely.geometry import Point, mapping, shape
from shapely.validation import make_valid
import os

SLUG = os.environ.get("VG_STATE", "jharkhand")  # another state: VG_STATE=odisha

ROOT = Path(__file__).resolve().parents[3]
PACK = ROOT / "web" / "public" / "city-packs" / SLUG
PBF = ROOT / "ingest" / "data" / "osm" / "eastern-zone-latest.osm.pbf"
MINES = ROOT / "data" / SLUG / "sources" / "mining" / "osm_mines.geojson"
BOX = (81.2, 17.6, 87.7, 22.8) if SLUG == "odisha" else (83.0, 21.8, 88.2, 25.6)
NEAR_M = 50
MIN_POWER_KM2 = 0.01
PLANNED = {"planned", "proposed", "shelved", "announced", "construction"}
LAYERS = {"coalplants": "coal", "steelplants": "works", "cementplants": "works", "renewables": "renewable"}


def km2(g) -> float:
    return g.area * 111.32 * math.cos(math.radians(g.centroid.y)) * 110.574


def metres(pt: Point, g) -> float:
    kx = 111320 * math.cos(math.radians(pt.y))
    return Point(pt.x * kx, pt.y * 110574).distance(scale(g, xfact=kx, yfact=110574, origin=(0, 0)))


def rounded(geom: dict) -> dict:
    def rnd(c):
        return [round(c[0], 5), round(c[1], 5)] if isinstance(c[0], (int, float)) else [rnd(x) for x in c]

    return {"type": geom["type"], "coordinates": rnd(geom["coordinates"])}


def industrial_areas() -> list[dict]:
    fac, areas = GeoJSONFactory(), []

    class H(osmium.SimpleHandler):
        def area(self, a) -> None:
            t = a.tags
            kind = "power" if t.get("power") == "plant" else "works" if t.get("man_made") == "works" or t.get("landuse") == "industrial" else None
            if not kind:
                return
            try:
                g = make_valid(shape(json.loads(fac.create_multipolygon(a))))
            except Exception:  # a broken relation in the extract
                return
            c = g.representative_point()
            if BOX[0] < c.x < BOX[2] and BOX[1] < c.y < BOX[3]:
                areas.append({"g": g, "kind": kind, "km2": km2(g), "name": t.get("name:en") or t.get("name") or None,
                              "osm": f"{'way' if a.from_way() else 'relation'}/{a.orig_id()}"})

    H().apply_file(str(PBF), locations=True)
    return areas


def choose(pt: Point, rule: str, areas: list[dict]) -> dict | None:
    close = [a for a in areas if a["g"].distance(pt) < 0.01]
    holding = [a for a in close if a["g"].contains(pt)]
    power = [a for a in close if a["kind"] == "power" and metres(pt, a["g"]) <= NEAR_M]
    if rule == "renewable":
        found = [a for a in power if a["km2"] >= MIN_POWER_KM2]
    elif rule == "coal":
        found = power or [a for a in holding if a["kind"] == "works"]
    else:
        found = [a for a in holding if a["kind"] == "works"]
    return min(found, key=lambda a: a["km2"]) if found else None


def write(name: str, data: dict) -> None:
    (PACK / name).write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))


def plants(areas: list[dict]) -> None:
    for layer, rule in LAYERS.items():
        points = json.loads((PACK / f"{layer}.geojson").read_text())
        found: dict[str, dict] = {}
        for f in points["features"]:
            p = f["properties"]
            p.pop("has_outline", None)
            if str(p.get("status", "")).lower() in PLANNED:
                continue
            area = choose(Point(f["geometry"]["coordinates"]), rule, areas)
            if not area:
                continue
            entry = found.setdefault(area["osm"], {"area": area, "plants": []})
            entry["plants"].append(dict(p))
            p["has_outline"] = True
        write(f"{layer}.geojson", points)
        feats = [{"type": "Feature", "geometry": rounded(mapping(e["area"]["g"])), "properties": {
            "osm": e["area"]["osm"], "osm_name": e["area"]["name"], "area_km2": round(e["area"]["km2"], 3),
            "type": e["plants"][0].get("type"), "kind": e["plants"][0].get("kind"), "plants": e["plants"]}} for e in found.values()]
        write(f"{layer[:-1] if layer != 'renewables' else 'renewable'}outlines.geojson", {"type": "FeatureCollection", "features": feats})
        shown = sum(len(e["plants"]) for e in found.values())
        print(f"{layer}: {shown} of {len(points['features'])} shown by {len(feats)} outlines, {len(points['features']) - shown} by a marker")


def brick_yards() -> None:
    points = {tuple(f["geometry"]["coordinates"]): f["properties"] for f in json.loads((PACK / "brickyards.geojson").read_text())["features"]}
    feats = []
    for f in json.loads(MINES.read_text())["features"]:
        if f["properties"]["kind"] != "brickyard":
            continue
        g = make_valid(shape(f["geometry"]))
        c = g.representative_point()
        props = points[(round(c.x, 5), round(c.y, 5))]  # the same centre brick_yards.py made
        feats.append({"type": "Feature", "geometry": rounded(mapping(g)), "properties": props})
    assert len(feats) == len(points), "brickyards.geojson and the mapped shapes differ: run brick_yards.py first"
    write("brickyardoutlines.geojson", {"type": "FeatureCollection", "features": feats})
    print(f"brick yards: {len(feats)} outlines")


if __name__ == "__main__":
    plants(industrial_areas())
    brick_yards()
