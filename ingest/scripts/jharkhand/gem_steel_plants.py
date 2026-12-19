"""Iron and steel plants of Jharkhand from Global Energy Monitor's Global Iron and Steel Tracker, written to steelplants.geojson.

Run:  ingest/.venv/bin/python -I ingest/scripts/jharkhand/gem_steel_plants.py

Source: Global Energy Monitor, Global Iron and Steel Tracker, September 2026 (V1) release, "Distributed under a Creative Commons Attribution
4.0 International License" (About sheet). Plant-level workbook downloaded by hand (zip) on 9 Nov 2026, kept in
data/jharkhand/sources/gem/steel_2026-09/ (git-ignored). Sheets used: "Plant data" (place, owner, coordinates, accuracy, start year, coking,
sinter and pellet plant capacity, workforce) and "Plant capacities and status" (one row per group of equipment with its status).
Jharkhand: 12 plants. 8 are placed exactly and drawn; 4 are placed only approximately and left out (Jindal Steel Asanboni, JSW BPSL Potka,
JSW Steel Ranchi, SAIL Ranchi DRI), the rule of the coal and iron ore mine layers.
Plant status: "Operating" when any of its equipment operates (the capacities then sum only the operating equipment); "Planned" when it only
has announced or under-construction equipment (Jindal Patratu); a plant with only cancelled or retired equipment is not drawn. Planned
extra capacity at an operating plant is listed separately. Equipment codes: BF blast furnace, BOF basic oxygen furnace, EAF electric arc furnace,
DRI direct reduced iron, IF induction furnace. "unknown" and "N/A" are left blank, never zero.
Output: web/public/city-packs/jharkhand/steelplants.geojson
"""
from __future__ import annotations

import glob
import json
from collections import defaultdict
from pathlib import Path

import openpyxl
import os

SLUG = os.environ.get("VG_STATE", "jharkhand")  # another state: VG_STATE=odisha

ROOT = Path(__file__).resolve().parents[3]
SRC = glob.glob(str(ROOT / "data" / SLUG / "sources" / "gem" / "steel_2026-09" / "Plant-level*.xlsx"))
PACK = ROOT / "web" / "public" / "city-packs" / SLUG
EQUIP = {"BF": "blast furnace", "BOF": "basic oxygen furnace", "EAF": "electric arc furnace", "DRI": "direct reduced iron", "IF": "induction furnace"}


def num(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def table(ws):
    it = ws.iter_rows(values_only=True)
    hdr = next(it)
    ix = {h: i for i, h in enumerate(hdr) if h}
    return ix, it


def total(vals):
    nums = [v for v in vals if v is not None]
    return round(sum(nums), 1) if nums else None


def main() -> None:
    wb = openpyxl.load_workbook(SRC[0], read_only=True, data_only=True)
    ix, rows = table(wb["Plant data"])
    plants = {}
    approx = []
    for r in rows:
        if r[ix["Country/area"]] != "India" or SLUG.title() not in str(r[ix["Subnational unit"]]):
            continue
        plants[r[ix["GEM plant ID"]]] = r
    jx, rows = table(wb["Plant capacities and status"])
    units = defaultdict(list)
    for r in rows:
        if r[jx["GEM plant ID"]] in plants:
            units[r[jx["GEM plant ID"]]].append({"equip": str(r[jx["Main production equipment"]]), "status": str(r[jx["Status"]]).lower(),
                                                  "crude": num(r[jx["Nominal crude steel capacity (ttpa)"]]), "iron": num(r[jx["Nominal iron capacity (ttpa)"]])})
    feats = []
    for pid, r in plants.items():
        name = str(r[ix["Plant name (English)"]])
        if str(r[ix["Coordinate accuracy"]]).lower() != "exact":
            approx.append(name)
            continue
        us = units[pid]
        op = [u for u in us if u["status"] == "operating"]
        planned = [u for u in us if u["status"] in ("announced", "construction")]
        if not op and not planned:
            continue
        status = "Operating" if op else "Planned"
        now = op or planned
        kinds = sorted({EQUIP.get(e.strip(), e.strip()) for u in now for e in u["equip"].split(";") if e.strip() in EQUIP})
        lat, lon = (float(x) for x in str(r[ix["Coordinates"]]).split(","))
        props = {"id": pid, "name": name, "status": status, "owner": r[ix["Owner"]], "parent": r[ix["Parent (English)"]], "place": r[ix["Municipality"]],
                 "equipment": ", ".join(kinds) or None,
                 "crude_steel_ttpa": total(u["crude"] for u in now), "iron_ttpa": total(u["iron"] for u in now),
                 "planned_crude_ttpa": total(u["crude"] for u in planned) if op else None,
                 "coking_ttpa": num(r[ix["Coking plant capacity (ttpa)"]]), "sinter_ttpa": num(r[ix["Sinter plant capacity (ttpa)"]]),
                 "pellet_ttpa": num(r[ix["Pelletizing plant capacity (ttpa)"]]), "workforce": num(r[ix["Workforce size"]]),
                 "opened": int(r[ix["Start date"]]) if num(r[ix["Start date"]]) else None}
        if props["parent"] == props["owner"]:
            props.pop("parent")
        feats.append({"type": "Feature", "geometry": {"type": "Point", "coordinates": [round(lon, 5), round(lat, 5)]},
                      "properties": {k: v for k, v in props.items() if v is not None}})
    doc = {"type": "FeatureCollection", "features": feats, "source": "Global Energy Monitor, Global Iron and Steel Tracker, September 2026 (V1) release (CC BY 4.0)",
           "built": __import__("datetime").date.today().isoformat()}
    out = PACK / "steelplants.geojson"
    out.write_text(json.dumps(doc, separators=(",", ":"), ensure_ascii=False))
    print(f"steelplants.geojson: {len(feats)} plants drawn ({sum(1 for f in feats if f['properties']['status'] == 'Operating')} operating); "
          f"{len(approx)} placed only approximately and left out: {', '.join(approx)}")
    for f in feats:
        print(" ", {k: v for k, v in f["properties"].items() if k in ("name", "status", "equipment", "crude_steel_ttpa", "coking_ttpa", "sinter_ttpa")})


if __name__ == "__main__":
    main()
