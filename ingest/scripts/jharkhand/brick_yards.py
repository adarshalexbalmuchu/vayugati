"""Brick yards of Jharkhand mapped in OpenStreetMap, as points: brickyards.geojson.

Run:  ingest/.venv/bin/python -I ingest/scripts/jharkhand/brick_yards.py   (after osm_mines.py, which reads the OpenStreetMap extract)

Source: OpenStreetMap contributors (ODbL), shapes tagged industrial=brickyard, Geofabrik eastern-zone extract of Nov 2026. 449 shapes, all
without a name or operator, 0.1 to 6 ha (median 1.1 ha), no two within 30 m of each other. Volunteer-mapped: partial. One trade article puts
Jharkhand at over 2,000 kilns (undated), and a 2024 satellite study (arXiv 2406.10723) found 366 in Jharkhand, so this list is far from
complete and may mix working kilns with closed or planned yards. The data does not say the kiln type (fixed chimney or zigzag), fuel or status.
Each shape is reduced to its centre point (a yard is smaller than a screen pixel at state zoom) with its area in hectares and its district.
No count or ranking by district is shown anywhere.
Output: web/public/city-packs/jharkhand/brickyards.geojson
"""
from __future__ import annotations

import json
from pathlib import Path

from shapely.geometry import shape
from shapely.strtree import STRtree
from shapely.validation import make_valid

ROOT = Path(__file__).resolve().parents[3]
RAW = ROOT / "data" / "jharkhand" / "sources" / "mining" / "osm_mines.geojson"
PACK = ROOT / "web" / "public" / "city-packs" / "jharkhand"
HA = 110.574 * 102.0 * 100  # hectares per square degree around 23.6 N


def main() -> None:
    districts = [(f["properties"]["name"], shape(f["geometry"])) for f in json.loads((PACK / "districts.geojson").read_text())["features"]]
    tree = STRtree([g for _, g in districts])
    feats = []
    for f in json.loads(RAW.read_text())["features"]:
        if f["properties"]["kind"] != "brickyard":
            continue
        g = make_valid(shape(f["geometry"]))
        c = g.representative_point()
        hit = tree.query(c, predicate="within")
        feats.append({"type": "Feature", "geometry": {"type": "Point", "coordinates": [round(c.x, 5), round(c.y, 5)]},
                      "properties": {"area_ha": round(g.area * HA, 2), "district": districts[int(hit[0])][0] if len(hit) else None}})
    doc = {"type": "FeatureCollection", "features": feats, "source": "OpenStreetMap contributors (ODbL), industrial=brickyard, Nov 2026",
           "built": __import__("datetime").date.today().isoformat()}
    out = PACK / "brickyards.geojson"
    out.write_text(json.dumps(doc, separators=(",", ":"), ensure_ascii=False))
    print(f"brickyards.geojson: {len(feats)} yards, {out.stat().st_size // 1024} KB, no district: {sum(1 for f in feats if not f['properties']['district'])}")


if __name__ == "__main__":
    main()
