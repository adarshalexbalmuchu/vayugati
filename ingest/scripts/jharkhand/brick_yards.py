"""Brick yards of Jharkhand mapped in OpenStreetMap, as points: brickyards.geojson.

Run:  ingest/.venv/bin/python -I ingest/scripts/jharkhand/brick_yards.py   (after osm_mines.py, which reads the OpenStreetMap extract)

Source: OpenStreetMap contributors (ODbL), shapes tagged industrial=brickyard, Geofabrik eastern-zone extract of Nov 2026. 449 shapes, all
without a name or operator, 0.1 to 6 ha (median 1.1 ha), no two within 30 m of each other. Volunteer-mapped: partial. One trade article puts
Jharkhand at over 2,000 kilns (undated), and a 2024 satellite study (arXiv 2406.10723) found 366 in Jharkhand, so this list is far from
complete and may mix working kilns with closed or planned yards. The data does not say the kiln type (fixed chimney or zigzag), fuel or status.
Each shape is reduced to its centre point (a yard is smaller than a screen pixel at state zoom) with its area in hectares and its district.
No count or ranking by district is shown anywhere.
Clay pits: the 1,030 OpenStreetMap shapes with resource=clay or bricks (brick earth), as outlines, in claypits.geojson. They cross-check the
yards (9 Nov 2026 test): 88% of the 449 yards have a clay pit within 300 m, against 4% when the yards are moved 6 km sideways, and 70% of
the pits have a yard within 300 m. Both are OpenStreetMap, probably mapped together by the same volunteers, so this shows the data is
consistent, not independent proof; four of four yards checked on satellite imagery were real. Each yard carries `clay_pit_300m`, each pit `yard_300m`.
Output: web/public/city-packs/jharkhand/brickyards.geojson and claypits.geojson
"""
from __future__ import annotations

import json
from pathlib import Path

from shapely.geometry import mapping, shape
from shapely.strtree import STRtree
from shapely.validation import make_valid
import os

SLUG = os.environ.get("VG_STATE", "jharkhand")  # another state: VG_STATE=odisha

ROOT = Path(__file__).resolve().parents[3]
RAW = ROOT / "data" / SLUG / "sources" / "mining" / "osm_mines.geojson"
PACK = ROOT / "web" / "public" / "city-packs" / SLUG
HA = 110.574 * (104.3 if SLUG == "odisha" else 102.0) * 100  # hectares per square degree around 23.6 N


NEAR = 300 / 111000.0  # 300 m in degrees


def main() -> None:
    districts = [(f["properties"]["name"], shape(f["geometry"])) for f in json.loads((PACK / "districts.geojson").read_text())["features"]]
    tree = STRtree([g for _, g in districts])

    def district_of(c):
        hit = tree.query(c, predicate="within")
        return districts[int(hit[0])][0] if len(hit) else None

    raw = json.loads(RAW.read_text())["features"]
    yards = [(make_valid(shape(f["geometry"]))) for f in raw if f["properties"]["kind"] == "brickyard"]
    pits = []
    for f in raw:
        p = f["properties"]
        if p["kind"] == "mine" and p["resource"] in ("clay", "bricks") and f["geometry"]["type"] in ("Polygon", "MultiPolygon"):
            g = make_valid(shape(f["geometry"]))
            if g.area * HA >= 0.02:  # 200 m2
                pits.append(g.simplify(0.00005, preserve_topology=True))
    ytree, ptree = STRtree(yards), STRtree(pits)

    feats = []
    for g in yards:
        c = g.representative_point()
        near = bool(len(ptree.query(g.buffer(NEAR), predicate="intersects")))
        feats.append({"type": "Feature", "geometry": {"type": "Point", "coordinates": [round(c.x, 5), round(c.y, 5)]},
                      "properties": {"area_ha": round(g.area * HA, 2), "district": district_of(c), "clay_pit_300m": near}})
    src = "OpenStreetMap contributors (ODbL), industrial=brickyard and resource=clay, Nov 2026"
    stamp = __import__("datetime").date.today().isoformat()
    out = PACK / "brickyards.geojson"
    out.write_text(json.dumps({"type": "FeatureCollection", "features": feats, "source": src, "built": stamp}, separators=(",", ":"), ensure_ascii=False))

    def rnd(c):
        return [round(c[0], 5), round(c[1], 5)] if isinstance(c[0], float) else [rnd(x) for x in c]

    pfeats = []
    for g in pits:
        c = g.representative_point()
        geom = json.loads(json.dumps(mapping(g)))
        geom["coordinates"] = rnd(geom["coordinates"])
        pfeats.append({"type": "Feature", "geometry": geom,
                       "properties": {"area_ha": round(g.area * HA, 2), "district": district_of(c), "yard_300m": bool(len(ytree.query(g.buffer(NEAR), predicate="intersects")))}})
    pout = PACK / "claypits.geojson"
    pout.write_text(json.dumps({"type": "FeatureCollection", "features": pfeats, "source": src, "built": stamp}, separators=(",", ":"), ensure_ascii=False))
    with_pit = sum(1 for f in feats if f["properties"]["clay_pit_300m"])
    with_yard = sum(1 for f in pfeats if f["properties"]["yard_300m"])
    print(f"brickyards.geojson: {len(feats)} yards, {out.stat().st_size // 1024} KB; {with_pit} have a clay pit within 300 m")
    print(f"claypits.geojson: {len(pfeats)} pits, {pout.stat().st_size // 1024} KB; {with_yard} have a yard within 300 m")


if __name__ == "__main__":
    main()
