"""Solar and hydro power plants of Jharkhand from Global Energy Monitor's Global Integrated Power Tracker, written to renewables.geojson.

Run:  ingest/.venv/bin/python -I ingest/scripts/jharkhand/gem_power_plants.py

Source: Global Energy Monitor, Global Integrated Power Tracker, September 2026 release, "Distributed under a Creative Commons Attribution 4.0
International License" (About sheet). Downloaded by hand on 9 Nov 2026 to data/jharkhand/sources/gem/gipt_2026-09.xlsx (git-ignored, 34 MB).
Jharkhand rows (160 units): coal 128 (the coal plants layer, from the Global Coal Plant Tracker, already shows them), utility-scale solar 26,
hydropower 5, wind 1. This script keeps the solar and hydro projects that are operating, under construction or planned (announced,
pre-construction) and placed exactly; units that share a plant name and place are one plant (capacities added). Not drawn: shelved, cancelled
and retired projects, the wind farm and any project placed only approximately (floating solar on the Maithon, Panchet, Tilaiya and Getalsud
dams, Jamshedpur solar farm, BCCL and Piparwar solar farms and others, listed in the output). Rooftop and small solar below the tracker's
threshold (1 MW or more, utility scale) are not in it.
Output: web/public/city-packs/jharkhand/renewables.geojson
"""
from __future__ import annotations

import json
import re
from collections import defaultdict
from pathlib import Path

import openpyxl
import os

SLUG = os.environ.get("VG_STATE", "jharkhand")  # another state: VG_STATE=odisha

ROOT = Path(__file__).resolve().parents[3]
SRC = ROOT / "data" / SLUG / "sources" / "gem" / "gipt_2026-09.xlsx"
PACK = ROOT / "web" / "public" / "city-packs" / SLUG
KEEP = {"operating": "Operating", "construction": "Under construction", "announced": "Planned", "pre-construction": "Planned"}
TYPES = {"utility-scale solar": "solar", "hydropower": "hydro"}


def num(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def clean(v):
    s = re.sub(r"\s*\[[\d.]+%\]", "", str(v or "")).strip()
    return s if s and s.lower() not in ("none", "unknown", "n/a") else None


def main() -> None:
    wb = openpyxl.load_workbook(SRC, read_only=True, data_only=True)
    rows = wb["Power facilities"].iter_rows(values_only=True)
    hdr = next(rows)
    ix = {h: i for i, h in enumerate(hdr) if h}
    plants: dict[tuple, dict] = {}
    approx, skipped = [], defaultdict(int)
    for r in rows:
        if r[ix["Country/area"]] != "India" or SLUG.title() not in str(r[ix["Subnational unit (state, province)"]]):
            continue
        kind = TYPES.get(r[ix["Type"]])
        if not kind:
            continue
        status = KEEP.get(str(r[ix["Status"]]).lower())
        name = str(r[ix["Plant / Project name"]])
        if not status:
            skipped[str(r[ix["Status"]])] += 1
            continue
        if str(r[ix["Location accuracy"]]).lower() != "exact":
            approx.append(f"{name} ({kind}, {r[ix['Capacity (MW)']]} MW, {status.lower()})")
            continue
        key = (kind, name, status)
        p = plants.setdefault(key, {"name": name, "kind": kind, "status": status, "mw": 0.0, "lat": float(r[ix["Latitude"]]), "lon": float(r[ix["Longitude"]]),
                                    "owner": clean(r[ix["Owner(s)"]]), "operator": clean(r[ix["Operator(s)"]]), "river": clean(r[ix["River / Watercourse (hydropower only)"]]),
                                    "years": [], "id": r[ix["GEM location ID"]]})
        p["mw"] += num(r[ix["Capacity (MW)"]]) or 0.0
        if num(r[ix["Start year"]]):
            p["years"].append(int(num(r[ix["Start year"]])))
    feats = []
    for p in plants.values():
        props = {"id": p["id"], "name": p["name"], "kind": p["kind"], "status": p["status"], "mw": round(p["mw"], 1), "owner": p["owner"], "operator": p["operator"],
                 "river": p["river"], "opened": min(p["years"]) if p["years"] else None}
        feats.append({"type": "Feature", "geometry": {"type": "Point", "coordinates": [round(p["lon"], 5), round(p["lat"], 5)]},
                      "properties": {k: v for k, v in props.items() if v is not None}})
    doc = {"type": "FeatureCollection", "features": feats, "source": "Global Energy Monitor, Global Integrated Power Tracker, September 2026 release (CC BY 4.0)",
           "built": __import__("datetime").date.today().isoformat()}
    out = PACK / "renewables.geojson"
    out.write_text(json.dumps(doc, separators=(",", ":"), ensure_ascii=False))
    print(f"renewables.geojson: {len(feats)} plants drawn ({sum(1 for f in feats if f['properties']['kind'] == 'solar')} solar, "
          f"{sum(1 for f in feats if f['properties']['kind'] == 'hydro')} hydro); not drawn: {dict(skipped)} by status; {len(approx)} placed only approximately: {'; '.join(approx)}")


if __name__ == "__main__":
    main()
