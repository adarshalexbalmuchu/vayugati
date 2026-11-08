"""Mining footprints of Jharkhand (satellite-detected, 2019) written to mining.geojson.

Run:  ingest/.venv/bin/python -I ingest/scripts/jharkhand/mining_footprints.py

Source: Maus, V., Giljum, S., da Silva, D.M., Gutschlhofer, J., et al. (2022), "An update on global mining land use", Scientific Data 9, 433,
and the data set "Global-scale mining polygons (Version 2)", PANGAEA, doi:10.1594/PANGAEA.942325, licence CC BY-SA 4.0. Outlines drawn
by hand on Sentinel-2 imagery of 2019 around the mines in the S&P Global Market Intelligence database (within 10 km of a listed mine);
overall accuracy 88% in the authors' check; no mineral, status or owner field.
Raw cut: data/jharkhand/sources/mining/maus_v2_jharkhand.geojson (the polygons of the global file that intersect the state; 246).

What is done here
  * One polygon is dropped: the 150 km2 outline on the Lohardaga and Gumla bauxite plateau (84.28 E, 23.31 N). On satellite imagery (Esri World
    Imagery, checked 9 Nov 2026) it is mostly bare red laterite ground and degraded plateau cut by forest valleys, with only small pits, so
    it is not a mining area. Any polygon over 100 km2 is dropped for the same reason (the next largest is 35 km2).
  * District of each polygon (by its representative point) and the nearest Global Energy Monitor coal mine within 3 km, as a pointer only.
  * Geometry simplified to about 11 m and rounded to 5 decimals (about 1 m).
Not here, on purpose: any count or total per district. The source only searched near mines in one company database, so stone, sand and
brick-earth workings elsewhere are missing and a total would read as complete.
"""
from __future__ import annotations

import json
from pathlib import Path

from shapely.geometry import mapping, shape
from shapely.strtree import STRtree
from shapely.validation import make_valid

ROOT = Path(__file__).resolve().parents[3]
RAW = ROOT / "data" / "jharkhand" / "sources" / "mining" / "maus_v2_jharkhand.geojson"
PACK = ROOT / "web" / "public" / "city-packs" / "jharkhand"
MAX_KM2 = 100.0  # larger outlines are not mines (see above)
NEAR_DEG = 3 / 111  # 3 km


def main() -> None:
    raw = json.loads(RAW.read_text())["features"]
    districts = [(f["properties"]["name"], shape(f["geometry"])) for f in json.loads((PACK / "districts.geojson").read_text())["features"]]
    dtree = STRtree([g for _, g in districts])
    mines = [(f["properties"]["name"], shape(f["geometry"])) for f in json.loads((PACK / "coalmines.geojson").read_text())["features"]]
    mtree = STRtree([g for _, g in mines])
    feats, dropped = [], []
    for f in raw:
        area = float(f["properties"]["area_km2"])
        if area > MAX_KM2:
            dropped.append(area)
            continue
        g = make_valid(shape(f["geometry"])).simplify(0.0001, preserve_topology=True)
        rp = g.representative_point()
        di = dtree.query(rp, predicate="within")
        district = districts[int(di[0])][0] if len(di) else None
        near = None
        idx = mtree.query(rp.buffer(NEAR_DEG))
        if len(idx):
            best = min((int(i) for i in idx), key=lambda i: rp.distance(mines[i][1]))
            if rp.distance(mines[best][1]) <= NEAR_DEG:
                near = mines[best][0]
        feats.append({"type": "Feature", "properties": {"area_km2": round(area, 2), "district": district, "coal_mine_nearby": near},
                      "geometry": json.loads(json.dumps(mapping(g), separators=(",", ":")))})
    for f in feats:  # round coordinates
        f["geometry"]["coordinates"] = [[[round(x, 5), round(y, 5)] for x, y in ring] for ring in f["geometry"]["coordinates"]] if f["geometry"]["type"] == "Polygon" else \
            [[[[round(x, 5), round(y, 5)] for x, y in ring] for ring in poly] for poly in f["geometry"]["coordinates"]]
    doc = {"type": "FeatureCollection", "features": feats,
           "source": "Maus et al. 2022, Global-scale mining polygons (Version 2), PANGAEA 10.1594/PANGAEA.942325 (CC BY-SA 4.0); Sentinel-2 2019.",
           "built": __import__("datetime").date.today().isoformat()}
    out = PACK / "mining.geojson"
    out.write_text(json.dumps(doc, separators=(",", ":"), ensure_ascii=False))
    print(f"mining.geojson: {len(feats)} polygons kept, {len(dropped)} dropped ({', '.join(f'{a:.0f} km2' for a in dropped)}); "
          f"{out.stat().st_size // 1024} KB; no district: {sum(1 for f in feats if not f['properties']['district'])}; "
          f"near a GEM coal mine: {sum(1 for f in feats if f['properties']['coal_mine_nearby'])}")


if __name__ == "__main__":
    main()
