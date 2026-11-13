"""Schools, colleges and hospitals around the Dhanbad-Jharia coalfield from OpenStreetMap, as points: sensitive.geojson.

Run:  ingest/.venv/bin/python -I ingest/scripts/jharkhand/sensitive_sites.py        (a few minutes: reads the Geofabrik eastern-zone extract)

Why: the Breathe London siting criteria put "sensitive locations, such as primary schools and medical facilities" first, and IS 5182 (Part 14) clause 8.1.1
names hospitals and schools as the places where more vulnerable people are. Source: OpenStreetMap contributors (ODbL), objects tagged amenity=school, college,
university, kindergarten, hospital, clinic or doctors, inside the box W 86.0, S 23.5, E 87.0, N 24.15 (the Dhanbad district and a margin). Volunteer-mapped, so
partial: a place with none listed may still have one. A way is reduced to its first mapped node. Nothing is counted or summed anywhere.
Output: web/public/city-packs/jharkhand/sensitive.geojson
"""
from __future__ import annotations

import json
from pathlib import Path

import osmium

ROOT = Path(__file__).resolve().parents[3]
SRC = ROOT / "ingest" / "data" / "osm" / "eastern-zone-latest.osm.pbf"
OUT = ROOT / "web" / "public" / "city-packs" / "jharkhand" / "sensitive.geojson"
BOX = (86.0, 23.5, 87.0, 24.15)
KINDS = {"school": "school", "kindergarten": "school", "college": "college", "university": "college", "hospital": "hospital", "clinic": "hospital", "doctors": "hospital"}


def main() -> None:
    feats, seen = [], set()
    fp = osmium.FileProcessor(str(SRC), osmium.osm.NODE | osmium.osm.WAY).with_locations().with_filter(osmium.filter.KeyFilter("amenity"))
    for o in fp:
        k = KINDS.get(o.tags.get("amenity", ""))
        if not k:
            continue
        try:
            if o.is_node():
                lon, lat = o.location.lon, o.location.lat
            else:
                n = o.nodes[0]
                lon, lat = n.lon, n.lat
        except Exception:
            continue
        if not (BOX[0] <= lon <= BOX[2] and BOX[1] <= lat <= BOX[3]):
            continue
        key = (round(lon, 4), round(lat, 4), k)
        if key in seen:
            continue
        seen.add(key)
        feats.append({"type": "Feature", "geometry": {"type": "Point", "coordinates": [round(lon, 5), round(lat, 5)]},
                      "properties": {"kind": k, "name": o.tags.get("name") or ""}})
    OUT.write_text(json.dumps({"type": "FeatureCollection", "features": feats}, separators=(",", ":"), ensure_ascii=False))
    import collections
    print(len(feats), dict(collections.Counter(f["properties"]["kind"] for f in feats)), f"{OUT.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
