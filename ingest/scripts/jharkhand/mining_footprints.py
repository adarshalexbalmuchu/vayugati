"""Mines and quarries of Jharkhand, all minerals: satellite outlines and OpenStreetMap shapes, coloured by mineral where a source states it.

Run:  ingest/.venv/bin/python -I ingest/scripts/jharkhand/mining_footprints.py   (needs osm_mines.py to have run once; see below)

Sources (each outline says which it came from, `seen_in`)
  * Maus, V., Giljum, S., da Silva, D.M., Gutschlhofer, J., et al. (2022), "An update on global mining land use", Scientific Data 9, 433;
    data "Global-scale mining polygons (Version 2)", PANGAEA doi:10.1594/PANGAEA.942325, CC BY-SA 4.0. Outlines drawn on Sentinel-2
    imagery of 2019 within 10 km of mines in the S&P Global Market Intelligence database; overall accuracy 88% in the authors' check; no
    mineral field. Raw cut: data/jharkhand/sources/mining/maus_v2_jharkhand.geojson (246 polygons).
  * OpenStreetMap contributors (ODbL), via osm_mines.py -> data/jharkhand/sources/mining/osm_mines.geojson: quarries, mines and
    `resource`-tagged shapes. The mineral is the mapper's `resource` tag (clay, coal, iron_ore, bauxite, mica, uranium, aggregate...).
  * Global Energy Monitor (CC BY 4.0), Global Coal Mine Tracker (Aug 2026): a satellite outline that contains a tracked coal mine or
    touches a GEM mine boundary is coal. The Global Iron Ore Mines Tracker (Sept 2026, ironmines.geojson) works the same way: an outline
    that holds a tracked iron ore mine is iron ore (and takes its name when no other source names it).

Rules
  * An OSM shape that is at least half inside a satellite outline adds its mineral, name and operator to that outline; any other OSM shape
    is drawn as its own outline. OSM points inside an outline add their name; other points are left out (a fill layer cannot draw them).
  * The mineral of an outline is stated only when OSM or GEM states it; otherwise `unknown`, never a guess from nearness.
  * Dropped: the 150 km2 satellite outline on the Lohardaga and Gumla bauxite plateau (satellite imagery, 9-10 Nov 2026: bare red laterite
    ground and degraded plateau cut by forest valleys with only small pits; any outline over 100 km2 is dropped).
  * Brick yards (industrial=brickyard) and clay pits (resource=clay or bricks, about 1,000) are not here; they are the brick yards layer
    (brick_yards.py), so nothing is drawn twice.
  * No count or total per district is shown anywhere: the sources are partial and a total would read as complete.
Output: web/public/city-packs/jharkhand/mining.geojson
"""
from __future__ import annotations

import json
from collections import Counter, defaultdict
from pathlib import Path

from shapely.geometry import mapping, shape
from shapely.strtree import STRtree
from shapely.validation import make_valid
import os

SLUG = os.environ.get("VG_STATE", "jharkhand")  # another state: VG_STATE=odisha

ROOT = Path(__file__).resolve().parents[3]
SRC = ROOT / "data" / SLUG / "sources" / "mining"
RAW = SRC / f"maus_v2_{SLUG}.geojson"
OSM = SRC / "osm_mines.geojson"
PACK = ROOT / "web" / "public" / "city-packs" / SLUG
MAX_KM2 = 100.0
NEAR_DEG = 3 / 111  # 3 km
KM2 = 110.574 * (104.3 if SLUG == "odisha" else 102.0)  # km2 per square degree around 23.6 N
MIN_OSM_KM2 = 0.0002  # 200 m2: smaller OSM shapes are left out (mapping noise)
CLASS = {"coal": "coal", "iron_ore": "iron_ore", "bauxite": "bauxite", "mica": "mica", "uranium": "uranium", "copper": "uranium",
         "limestone": "limestone", "aggregate": "stone", "stone": "stone", "sand": "stone", "gravel": "stone", "clay": "clay", "bricks": "clay"}


def mineral_of(resource: str) -> str:
    kinds = {CLASS.get(r.strip(), "unknown") for r in (resource or "").split(";") if r.strip()}
    return kinds.pop() if len(kinds) == 1 else "unknown"


def rnd(c):
    return [round(c[0], 5), round(c[1], 5)] if isinstance(c[0], float) else [rnd(x) for x in c]


def main() -> None:
    districts = [(f["properties"]["name"], shape(f["geometry"])) for f in json.loads((PACK / "districts.geojson").read_text())["features"]]
    dtree = STRtree([g for _, g in districts])
    gem_mines = [(f["properties"]["name"], shape(f["geometry"])) for f in json.loads((PACK / "coalmines.geojson").read_text())["features"]]
    gem_bounds = [shape(f["geometry"]) for f in json.loads((PACK / "coalboundaries.geojson").read_text())["features"]]
    mtree = STRtree([g for _, g in gem_mines])
    iron_path = PACK / "ironmines.geojson"  # GEM Global Iron Ore Mines Tracker (gem_iron_mines.py), exact places only
    iron = [(f["properties"]["name"], shape(f["geometry"])) for f in json.loads(iron_path.read_text())["features"]] if iron_path.exists() else []
    itree = STRtree([g for _, g in iron]) if iron else None

    # 1. satellite outlines
    outs: list[dict] = []
    dropped = []
    for f in json.loads(RAW.read_text())["features"]:
        area = float(f["properties"]["area_km2"])
        if area > MAX_KM2:
            dropped.append(area)
            continue
        g = make_valid(shape(f["geometry"])).simplify(0.0001, preserve_topology=True)
        outs.append({"g": g, "area": area, "seen": "satellite 2019", "att": []})
    gtree = STRtree([o["g"] for o in outs])

    # 2. OpenStreetMap shapes
    osm_only = []
    n_osm = n_attached = n_points_used = 0
    if OSM.exists():
        feats = [f for f in json.loads(OSM.read_text())["features"] if f["properties"]["kind"] == "mine"]
        for f in feats:
            p = f["properties"]
            g = make_valid(shape(f["geometry"]))
            if g.geom_type == "Point":
                hit = gtree.query(g, predicate="within")
                if len(hit) and p["name"]:
                    outs[int(hit[0])]["att"].append({"min": mineral_of(p["resource"]), "name": p["name"], "op": p["operator"], "w": 0.0})
                    n_points_used += 1
                continue
            if g.geom_type not in ("Polygon", "MultiPolygon") or mineral_of(p["resource"]) == "clay":
                continue  # clay pits (brick earth) are drawn in the brick yards layer, not here
            g = g.simplify(0.0001, preserve_topology=True)
            a = g.area * KM2
            if a < MIN_OSM_KM2 and not p["name"]:
                continue
            n_osm += 1
            att = {"min": mineral_of(p["resource"]), "name": p["name"], "op": p["operator"]}
            inter = {int(i): g.intersection(outs[int(i)]["g"]).area for i in gtree.query(g)}
            inter = {i: v for i, v in inter.items() if v > 0}
            if inter and sum(inter.values()) >= 0.5 * g.area:
                best = max(inter, key=inter.get)
                att["w"] = inter[best] * KM2
                outs[best]["att"].append(att)
                n_attached += 1
            else:
                osm_only.append({"g": g, "area": a, "seen": "OpenStreetMap", "att": [att]})
    else:
        print("note: osm_mines.geojson not found, run osm_mines.py first; building from the satellite outlines only")

    # 3. one feature per outline
    feats_out = []
    for o in outs + osm_only:
        g = o["g"]
        rp = g.representative_point()
        di = dtree.query(rp, predicate="within")
        district = districts[int(di[0])][0] if len(di) else None
        known = defaultdict(float)
        for a in o["att"]:
            if a["min"] != "unknown":
                known[a["min"]] += a.get("w", 0.0) + 1e-9
        mineral, msrc = ("unknown", None)
        if known:
            mineral, msrc = max(known, key=known.get), "OpenStreetMap"
        name = next((a["name"] for a in sorted(o["att"], key=lambda a: -a.get("w", 0)) if a["name"]), "")
        operator = next((a["op"] for a in sorted(o["att"], key=lambda a: -a.get("w", 0)) if a["op"]), "")
        inside = [gem_mines[int(i)][0] for i in mtree.query(g, predicate="intersects")]
        touches_boundary = any(g.intersects(b) for b in gem_bounds)
        if mineral == "unknown" and (inside or touches_boundary):
            mineral, msrc = "coal", "Global Energy Monitor"
        iron_inside = [iron[int(i)][0] for i in itree.query(g, predicate="intersects")] if itree is not None else []
        if mineral == "unknown" and iron_inside and not inside:
            mineral, msrc = "iron_ore", "Global Energy Monitor"
        if not name and len(inside) == 1 and mineral == "coal":
            name = inside[0]
        if not name and len(iron_inside) == 1 and mineral == "iron_ore":
            name = iron_inside[0]
        near = None
        idx = mtree.query(rp.buffer(NEAR_DEG))
        if len(idx):
            best = min((int(i) for i in idx), key=lambda i: rp.distance(gem_mines[i][1]))
            if rp.distance(gem_mines[best][1]) <= NEAR_DEG:
                near = gem_mines[best][0]
        seen = "satellite 2019 and OpenStreetMap" if o["seen"] == "satellite 2019" and o["att"] else o["seen"]
        props = {"mineral": mineral, "mineral_source": msrc, "name": name or None, "operator": operator or None, "area_km2": round(o["area"], 3),
                 "district": district, "coal_mine_nearby": near, "seen_in": seen}
        geom = json.loads(json.dumps(mapping(g)))
        geom["coordinates"] = rnd(geom["coordinates"])
        feats_out.append({"type": "Feature", "properties": {k: v for k, v in props.items() if v is not None}, "geometry": geom})

    doc = {"type": "FeatureCollection", "features": feats_out,
           "source": "Maus et al. 2022 (PANGAEA 10.1594/PANGAEA.942325, CC BY-SA 4.0), OpenStreetMap contributors (ODbL), Global Energy Monitor (CC BY 4.0)",
           "built": __import__("datetime").date.today().isoformat()}
    out = PACK / "mining.geojson"
    out.write_text(json.dumps(doc, separators=(",", ":"), ensure_ascii=False))
    c = Counter(f["properties"]["mineral"] for f in feats_out)
    print(f"mining.geojson: {len(feats_out)} outlines ({len(outs)} satellite, {len(osm_only)} OpenStreetMap only), {out.stat().st_size // 1024} KB; "
          f"dropped satellite {', '.join(f'{a:.0f} km2' for a in dropped)}; OSM shapes {n_osm} ({n_attached} joined to satellite outlines), points used {n_points_used}")
    print("by mineral:", dict(c.most_common()))
    print("named:", sum(1 for f in feats_out if f["properties"].get("name")), "| no district:", sum(1 for f in feats_out if not f["properties"].get("district")))


if __name__ == "__main__":
    main()
