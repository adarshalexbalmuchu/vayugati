"""Outlines of the Census 2011 towns, written to web/public/city-packs/jharkhand/townareas.geojson.

Run:  ingest/.venv/bin/python -I ingest/scripts/jharkhand/town_areas.py

Source: India-WRIS, Admin/Administrative_Data, layer 8 "Village_Boundary_SOI" (Survey of India village boundaries, towns included).
The Census town list the platform already shows (places.geojson) has points only.

A town gets an outline only where the boundary's name is clearly its own:
  1. the boundary under the town's point has the same name (ignoring "CT", "Nagar Parishad", "Part" and the like);
  2. or a boundary of that name stands within 5 km of the point;
  3. or the two names under the point are the same word spelt differently (SPELT below, each read by eye).
Pieces named "X Part" are taken together. A town with no such boundary gets none: the map rings its point instead and the list says so.
Each outline carries its town's own properties, and the town in places.geojson is marked "outline": 1 so the list and the map know it has one.
Run this again after anything that rebuilds places.geojson.
"""
from __future__ import annotations

import concurrent.futures as cf
import json
import re
import urllib.parse
import urllib.request
from pathlib import Path

from shapely.geometry import Point, mapping, shape
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[3]
PACK = ROOT / "web" / "public" / "city-packs" / "jharkhand"
LAYER = "https://arc.indiawris.gov.in/server/rest/services/Admin/Administrative_Data/FeatureServer/8/query"

# town name in the Census list -> the boundary's spelling of the same name
SPELT = {
    "Seraikela": "Seraikella", "Chakardharpur": "Chakradharpur", "Pakaur": "Pakur", "Gobindpur": "Govindpur Part",
    "Jhumri Tilaiya": "Jhumri Telaiya", "Danguwapasi": "Danguaposi", "Balkundra": "Balkudra", "Saunda": "Saunda Basti",
    "Majhion": "Manjhiaon", "Sahnidih": "Sinidih CT", "Egarkunr": "Agarkund Part", "Siuliban": "Siwalibari Part",
    "Mera": "Merha", "Bursera": "Budhsera", "Rajbhita Alias Rajganj": "Rajganj Alias Rajbhita CT",
}
DROP = r"\b(CT|NP|NAC|OG|CB|M Corp\.?|M Cl|Municipal Corporation|Nagar Parishad|Nagar Panchayat|Cantonment|Part)\b"


def plain(name: str) -> str:
    return re.sub(r"[^a-z]", "", re.sub(DROP, "", re.sub(r"\([^)]*\)", "", name or ""), flags=re.I).lower())


def ask(**q) -> list[dict]:
    q.update(f="geojson", outSR=4326, outFields="village,district", maxAllowableOffset=0.0004, geometryPrecision=5)
    url = f"{LAYER}?{urllib.parse.urlencode(q)}"
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "town-boundary-check/1.0"}), timeout=90) as r:
                return json.load(r)["features"]
        except Exception:
            if attempt == 3:
                raise
    return []


def outline(town: dict):
    p = town["properties"]
    lon, lat = town["geometry"]["coordinates"]
    here = Point(lon, lat)
    wanted = {plain(p["name"]), plain(SPELT.get(p["name"], p["name"]))}
    point = dict(geometry=f"{lon},{lat}", geometryType="esriGeometryPoint", inSR=4326, spatialRel="esriSpatialRelIntersects")
    under = [f for f in ask(**point) if plain(f["properties"]["village"]) in wanted]
    # every boundary of that name around the point: the other pieces of a town in parts, or the town where the point is just outside it
    near = ask(**{**point, "distance": 5000, "units": "esriSRUnit_Meter"})
    named = [f for f in near if plain(f["properties"]["village"]) in wanted]
    pieces = [shape(f["geometry"]) for f in named]
    if not under and pieces:
        closest = min(pieces, key=here.distance)
        pieces = [g for g in pieces if g.distance(closest) < 0.002]
    if not pieces:
        return None
    return unary_union([g.buffer(0) for g in pieces])


def main() -> None:
    places = json.loads((PACK / "places.geojson").read_text())["features"]
    towns = [f for f in places if f["properties"]["kind"] != "village" and f["properties"].get("pop")]
    with cf.ThreadPoolExecutor(4) as pool:
        found = list(pool.map(outline, towns))
    out, without = [], []
    for town, g in zip(towns, found):
        p = town["properties"]
        p.pop("outline", None)
        if g is None:
            without.append(f"{p['name']} ({p['district']})")
            continue
        out.append({"type": "Feature", "geometry": mapping(g), "properties": dict(p)})
        p["outline"] = 1
    (PACK / "townareas.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": out}, separators=(",", ":"), ensure_ascii=False))
    text = json.dumps({"type": "FeatureCollection", "features": places}, separators=(",", ":"), ensure_ascii=False)
    for path in (PACK / "places.geojson", ROOT / "ingest" / "app" / "jh_pack" / "places.geojson"):  # the assistant's copy stays identical
        path.write_text(text)
    print(f"towns {len(towns)}: outlines {len(out)}, none for {len(without)}")
    print("no outline:", "; ".join(without))


if __name__ == "__main__":
    main()
