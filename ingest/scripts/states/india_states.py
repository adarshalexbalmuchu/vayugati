"""The whole-India view: the states and union territories, into web/public/city-packs/india/.

Run (from the repo root):  python ingest/scripts/states/india_states.py

Source: the state boundary layer of India-WRIS (Ministry of Jal Shakti), which draws India's borders as India shows them. This must stay an
official source: most open world maps draw the northern borders differently.

The map treats this view like a state whose "districts" are the states, so the files have the same names as a state's.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import shapely
from shapely.geometry import shape
from shapely.ops import unary_union
from shapely.validation import make_valid

sys.path.insert(0, str(Path(__file__).resolve().parent))
from odisha_boundaries import REPO, _cached, _round  # noqa: E402

OUT = REPO / "web" / "public" / "city-packs" / "india"
RAW = REPO / "data" / "india" / "sources" / "wris_states.geojson"
URL = "https://arc.indiawris.gov.in/server/rest/services/Admin/Administrative_Data/FeatureServer/4/query"
NAMES = {
    "AN": "Andaman and Nicobar Islands", "AP": "Andhra Pradesh", "AR": "Arunachal Pradesh", "AS": "Assam", "BR": "Bihar",
    "CG": "Chhattisgarh", "CH": "Chandigarh", "DL": "Delhi", "GA": "Goa", "GJ": "Gujarat", "HP": "Himachal Pradesh", "HR": "Haryana",
    "JH": "Jharkhand", "JK": "Jammu and Kashmir", "KA": "Karnataka", "KL": "Kerala", "LD": "Lakshadweep", "LK": "Ladakh",
    "MH": "Maharashtra", "ML": "Meghalaya", "MN": "Manipur", "MP": "Madhya Pradesh", "MZ": "Mizoram", "NL": "Nagaland", "OD": "Odisha",
    "PB": "Punjab", "PY": "Puducherry", "RJ": "Rajasthan", "SK": "Sikkim", "TN": "Tamil Nadu", "TR": "Tripura", "TS": "Telangana",
    "UK": "Uttarakhand", "UP": "Uttar Pradesh", "WB": "West Bengal",
    # one union territory since 2020; the layer still has the two
    "DD": "Dadra and Nagar Haveli and Daman and Diu", "DN": "Dadra and Nagar Haveli and Daman and Diu",
}


def _save(name: str, features: list[dict]) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / name).write_text(json.dumps({"type": "FeatureCollection", "features": features}, separators=(",", ":")))


def _feature(g, name: str) -> dict:
    m = shapely.geometry.mapping(g)
    return {"type": "Feature", "properties": {"name": name}, "geometry": {"type": m["type"], "coordinates": _round(m["coordinates"])}}


def _areas(g):
    return unary_union([x for x in g.geoms if x.geom_type in ("Polygon", "MultiPolygon")]) if g.geom_type == "GeometryCollection" else g


def main() -> None:
    path = _cached(RAW, URL, {"where": "1=1", "outFields": "state", "returnGeometry": "true", "outSR": "4326",
                              "maxAllowableOffset": "0.01", "geometryPrecision": "4", "f": "geojson"})
    parts: dict[str, list] = {}
    for f in json.loads(path.read_text())["features"]:
        parts.setdefault(NAMES[f["properties"]["state"]], []).append(make_valid(shape(f["geometry"])))
    states = {n: _areas(make_valid(unary_union(g))) for n, g in parts.items()}
    assert len(states) == 36, len(states)
    india = _areas(make_valid(unary_union([g.buffer(0.005) for g in states.values()]).buffer(-0.005)))
    _save("state.geojson", [_feature(india, "India")])
    _save("districts.geojson", [_feature(g, n) for n, g in sorted(states.items())])
    _save("basins.geojson", [])
    print(f"{len(states)} states and union territories; bounds {[round(v, 2) for v in india.bounds]}")


if __name__ == "__main__":
    main()
