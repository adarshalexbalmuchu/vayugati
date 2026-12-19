"""Iron ore mines of Jharkhand from Global Energy Monitor's Global Iron Ore Mines Tracker, written to ironmines.geojson.

Run:  ingest/.venv/bin/python -I ingest/scripts/jharkhand/gem_iron_mines.py

Source: Global Energy Monitor, Global Iron Ore Mines Tracker, September 2026 (V1) release, "Distributed under a Creative Commons Attribution
4.0 International License" (stated on the About sheet). Downloaded by hand from globalenergymonitor.org (form) on 9 Nov 2026 to
data/jharkhand/sources/gem/giomt_2026-09.xlsx (git-ignored). The tracker lists iron ore mines of all sizes that are operating, proposed,
shelved, retired or mothballed since 2023.
Jharkhand: 18 mines, all in West Singhbhum; 13 are placed exactly and drawn, 5 are placed only approximately and left out (the rule of the
coal mine layer). "unknown" and "N/A" values are left blank, never shown as zero. Tonnes are thousand tonnes a year (ttpa) as in the tracker.
Chiria: GEM lists it under SAIL Manoharpur (Dhobil); OpenStreetMap names the same site "Dhobil Mines, Chiria".
Output: web/public/city-packs/jharkhand/ironmines.geojson
"""
from __future__ import annotations

import json
import re
from pathlib import Path

import openpyxl
import os

SLUG = os.environ.get("VG_STATE", "jharkhand")  # another state: VG_STATE=odisha

ROOT = Path(__file__).resolve().parents[3]
SRC = ROOT / "data" / SLUG / "sources" / "gem" / "giomt_2026-09.xlsx"
PACK = ROOT / "web" / "public" / "city-packs" / SLUG


def num(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None  # "unknown", "N/A" or empty


def year_of(v):
    if hasattr(v, "year"):
        return v.year
    m = re.search(r"(1[89]|20)\d\d", str(v or ""))
    return int(m.group(0)) if m else None


def clean_owner(v) -> str | None:
    if not v or str(v).strip().lower() in ("unknown", "n/a"):
        return None
    return re.sub(r"\s*\[[\d.]+%\]", "", str(v)).replace("natural person(s)", "private owner(s)").strip()


def main() -> None:
    wb = openpyxl.load_workbook(SRC, read_only=True, data_only=True)
    rows = wb["Main Data"].iter_rows(values_only=True)
    hdr = next(rows)
    ix = {h: i for i, h in enumerate(hdr) if h}
    feats, approx = [], []
    for r in rows:
        if r[ix["Country/area"]] != "India" or SLUG.title() not in str(r[ix["Subnational unit"]]):
            continue
        name = str(r[ix["Asset name (English)"]])
        if str(r[ix["Coordinate accuracy"]]).lower() != "exact":
            approx.append(name)
            continue
        lat, lon = (float(x) for x in str(r[ix["Coordinates"]]).split(","))
        props = {"id": r[ix["GEM asset ID"]], "name": name, "status": str(r[ix["Operating status"]]).capitalize(), "owner": clean_owner(r[ix["Owner (English)"]]),
                 "parent": clean_owner(r[ix["Parent (English)"]]), "place": r[ix["Municipality"]],
                 "capacity_ttpa": num(r[ix["Design capacity (ttpa)"]]), "output_ttpa": num(r[ix["Production 2025 (ttpa)"]]),
                 "reserves_kt": num(r[ix["Total reserves (proven and probable, thousand metric tonnes)"]]),
                 "opened": year_of(r[ix["Start date"]])}
        if "output_ttpa" in {k for k, v in props.items() if v is not None}:
            props["output_year"] = 2025
        feats.append({"type": "Feature", "geometry": {"type": "Point", "coordinates": [round(lon, 5), round(lat, 5)]},
                      "properties": {k: v for k, v in props.items() if v is not None}})
    doc = {"type": "FeatureCollection", "features": feats, "source": "Global Energy Monitor, Global Iron Ore Mines Tracker, September 2026 (V1) release (CC BY 4.0)",
           "built": __import__("datetime").date.today().isoformat()}
    out = PACK / "ironmines.geojson"
    out.write_text(json.dumps(doc, separators=(",", ":"), ensure_ascii=False))
    print(f"ironmines.geojson: {len(feats)} mines drawn; {len(approx)} placed only approximately and left out: {', '.join(approx)}")


if __name__ == "__main__":
    main()
