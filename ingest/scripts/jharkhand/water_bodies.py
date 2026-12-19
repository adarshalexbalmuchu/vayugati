"""Water bodies of Jharkhand by block, from the First Census of Water Bodies.

Run (after datagov_fetch.py water_bodies 1f0c45f0-5ab2-4173-9eb6-caa2834fd835):
    ingest/.venv/bin/python -I ingest/scripts/jharkhand/water_bodies.py

Source: First Census of Water Bodies (census year 2018-19, report released April 2023), Department of Water Resources, River
Development and Ganga Rejuvenation, Ministry of Jal Shakti; the Jharkhand file as listed on data.gov.in (updated 10 Feb 2026).
Licence deferred for the MVP (owner, 8 Nov 2026): re-check before public launch.

Why by block and not as points (owner decision, 9 Nov 2026): the census positions are not good enough to place one pond on a
satellite image. Checked 9 Nov 2026 against satellite-seen water (JRC), even ponds of 2 hectares and more mostly sit 300 to 500 m
from the water, and 23% of the records share exact coordinates with another water body (one reference point per place). Counts are a
different matter: the census counted every water body it found, so the numbers by block stand even when a position is rough.

Each record is counted in the block whose outline contains its position (a record within about 1 km of a block outline but outside
all of them goes to the nearest block; the rest are dropped and reported). A few records beside a border can therefore fall in the
neighbouring block.

Cleaning: records without coordinates or outside the state outline are dropped. Nothing else is edited or estimated.

Output: web/public/city-packs/jharkhand/waterbodies_blocks.json
  blocks["<district>|<block>"] = {n total, t [counts by type], u in use, m natural, o [counts by owner], km2 block area, d per km2}
"""
from __future__ import annotations

import datetime as dt
import json
import math
from pathlib import Path

from shapely.geometry import Point, shape
from shapely.prepared import prep
from shapely.strtree import STRtree
import os

SLUG = os.environ.get("VG_STATE", "jharkhand")  # another state: VG_STATE=odisha

ROOT = Path(__file__).resolve().parents[3]
RAW = ROOT / "data" / SLUG / "sources" / "datagov" / "water_bodies.json"
PACK = ROOT / "web" / "public" / "city-packs" / SLUG

TYPES = {  # raw type -> index (the order of `types` in the output)
    "Ponds": 0,
    "Water consv schemes/percolation tanks/check-dams": 1,
    "Tank": 2,
    "Reservoirs": 3,
    "Lakes": 4,
    "Others": 5,
}
TYPE_NAMES = ["Ponds", "Check-dams and percolation tanks", "Tanks", "Reservoirs", "Lakes", "Other"]
OWNERS = {
    "Individual": 0, "Group of Individuals": 1, "Panchayat": 2, "Muncipal authority": 3, "State WRD/State Irrigation": 4,
    "Other Govt.Agency": 5, "Co-operative": 6, "Other private body": 7,
}
OWNER_NAMES = ["Individual", "Group of individuals", "Panchayat", "Municipal authority", "State water resources or irrigation department",
               "Other government agency", "Co-operative", "Other private body"]
NEAREST_LIMIT_DEG = 0.01  # about 1.1 km


def num(x):
    try:
        v = float(x)
    except (TypeError, ValueError):
        return None
    return v if v == v else None


def area_km2(poly) -> float:
    """Area of a lon/lat polygon in km2 (local scale at its centre: good to a fraction of a percent at block size)."""
    lat = poly.centroid.y
    return poly.area * 110.574 * (111.320 * math.cos(math.radians(lat)))


def main() -> None:
    rows = json.loads(RAW.read_text())
    state = prep(shape(json.loads((PACK / "state.geojson").read_text())["features"][0]["geometry"]))
    blocks = json.loads((PACK / "blocks.geojson").read_text())["features"]
    keys = [f'{f["properties"]["district"]}|{f["properties"]["name"]}' for f in blocks]
    assert len(set(keys)) == len(keys), "block keys (district|name) must be unique"
    polys = [shape(f["geometry"]) for f in blocks]
    tree = STRtree(polys)
    out = {k: {"n": 0, "t": [0] * 6, "u": 0, "m": 0, "o": [0] * 8, "km2": round(area_km2(p), 1)} for k, p in zip(keys, polys)}
    no_xy = outside = unassigned = nearest = 0
    for a in rows:
        lat, lng = num(a["latitude_dec"]), num(a["longitude_dec"])
        if not lat or not lng:
            no_xy += 1
            continue
        pt = Point(lng, lat)
        if not state.contains(pt):
            outside += 1
            continue
        hit = tree.query(pt, predicate="within")
        if len(hit):
            i = int(hit[0])
        else:
            j = int(tree.nearest(pt))
            if polys[j].distance(pt) > NEAREST_LIMIT_DEG:
                unassigned += 1
                continue
            i = j
            nearest += 1
        b = out[keys[i]]
        b["n"] += 1
        b["t"][TYPES[a["ref_water_body_type_id_name"]]] += 1
        b["o"][OWNERS[a["water_body_ownership_name"]]] += 1
        b["u"] += a["ref_water_body_in_use_id_name"] == "Yes"
        b["m"] += a["water_body_nature_name"] == "Natural"
    for b in out.values():
        b["d"] = round(b["n"] / b["km2"], 3) if b["km2"] else 0
    counted = sum(b["n"] for b in out.values())
    doc = {
        "types": TYPE_NAMES, "owners": OWNER_NAMES, "blocks": out, "counted": counted,
        "source": "First Census of Water Bodies (2018-19), Ministry of Jal Shakti, via data.gov.in; counted by block by Vayu Gati",
        "built": dt.date.today().isoformat(),
    }
    (PACK / "waterbodies_blocks.json").write_text(json.dumps(doc, separators=(",", ":")))
    dens = sorted(b["d"] for b in out.values())
    q = lambda p: dens[int(p * (len(dens) - 1))]
    print(f"{counted} water bodies counted in {len(out)} blocks of {len(rows)} records; dropped {no_xy} without coordinates, "
          f"{outside} outside the state, {unassigned} beyond 1 km of any block; {nearest} placed in the nearest block")
    print("density per km2 by block: min %.2f, 10%% %.2f, 25%% %.2f, median %.2f, 75%% %.2f, 90%% %.2f, max %.2f"
          % (dens[0], q(.1), q(.25), q(.5), q(.75), q(.9), dens[-1]))


if __name__ == "__main__":
    main()
