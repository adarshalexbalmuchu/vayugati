"""Operating coal mines and coal power plants around the Dhanbad-Jharia-Bokaro coalfield, for the influence engine.

Run:  ingest/.venv/bin/python -I ingest/scripts/jharkhand/influence_sources.py

Source: Global Energy Monitor, Global Coal Mine Tracker (Aug 2026) and Global Coal Plant Tracker (Jul 2026), CC BY 4.0, read from the hand-downloaded
files in data/jharkhand/sources/gem/. The box is wider than Jharkhand on purpose: the Raniganj coalfield and the Durgapur plants of West Bengal sit next
to the Asansol-Durgapur monitors used to check the engine. Only rows GEM rates 'Exact' in position are kept (same rule as the map layers); operating
mines and operating plant units only. Nothing is estimated here: each source is a point with the published name, state and (for plants) operating MW.
Output: ingest/data/influence/sources_belt.json (git-ignored with the other ingest data).
"""
from __future__ import annotations

import json
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parents[3]
GEM = ROOT / "data" / "jharkhand" / "sources" / "gem"
OUT = ROOT / "ingest" / "data" / "influence" / "sources_belt.json"
BOX = (84.5, 22.5, 88.0, 25.0)  # W, S, E, N


def table(wb, sheet):
    rows = list(wb[sheet].iter_rows(values_only=True))
    head = [str(h).replace("\n", " ") if h else "" for h in rows[0]]
    return [dict(zip(head, r)) for r in rows[1:]]


def inside(lon, lat):
    return lon is not None and lat is not None and BOX[0] <= lon <= BOX[2] and BOX[1] <= lat <= BOX[3]


def main() -> None:
    out = []
    wb = openpyxl.load_workbook(GEM / "gcmt_2026-08.xlsx", read_only=True, data_only=True)
    seen = set()
    for r in table(wb, "Non-closed mines"):
        if r.get("Country / Area") != "India" or r.get("Status") != "Operating" or r.get("Location Accuracy") != "Exact":
            continue
        try:
            lon, lat = float(r["Longitude"]), float(r["Latitude"])
        except (TypeError, ValueError):
            continue
        if not inside(lon, lat) or r["GEM Mine ID"] in seen:
            continue
        seen.add(r["GEM Mine ID"])
        out.append({"kind": "coal_mine", "id": r["GEM Mine ID"], "name": str(r["Mine Name"]).strip(), "state": r.get("State, Province"),
                    "lon": lon, "lat": lat, "output_mt": r.get("Production (Mtpa)"), "capacity_mtpa": r.get("Capacity (Mtpa)"),
                    "method": r.get("Mining Method")})
    wbp = openpyxl.load_workbook(GEM / "gcpt_2026-07.xlsx", read_only=True, data_only=True)
    plants: dict[str, dict] = {}
    for u in table(wbp, "Units"):
        if u.get("Country/Area") != "India" or u.get("Status") != "operating" or str(u.get("Location accuracy")).lower() != "exact":
            continue
        try:
            lon, lat = float(u["Longitude"]), float(u["Latitude"])
        except (TypeError, ValueError):
            continue
        if not inside(lon, lat):
            continue
        p = plants.setdefault(u["GEM location ID"], {"kind": "coal_plant", "id": u["GEM location ID"], "name": str(u["Plant name"]).strip(),
                                                     "state": u.get("Subnational unit (province, state)"), "lon": lon, "lat": lat, "operating_mw": 0.0})
        p["operating_mw"] += float(u.get("Capacity (MW)") or 0)
    out.extend(plants.values())
    OUT.parent.mkdir(parents=True, exist_ok=True)
    json.dump(out, open(OUT, "w"), indent=1)
    by = {}
    for s in out:
        by.setdefault((s["kind"], s["state"]), 0)
        by[(s["kind"], s["state"])] += 1
    print(len(out), "sources", by)


if __name__ == "__main__":
    main()
