"""Cement plants of Jharkhand from Global Energy Monitor's Global Cement and Concrete Tracker, written to cementplants.geojson.

Run:  ingest/.venv/bin/python -I ingest/scripts/jharkhand/gem_cement_plants.py

Source: Global Energy Monitor, Global Cement and Concrete Tracker, July 2026 (V1) release, plant-level data, "Distributed under a Creative
Commons Attribution 4.0 International License" (About sheet). Downloaded by hand on 9 Nov 2026 to data/jharkhand/sources/gem/gcct_2026-07.xlsx
(git-ignored). Jharkhand: 7 plants (1 integrated, with kilns that make clinker; 6 grinding, which grind clinker brought in); 6 are placed exactly
and drawn, 1 (Ambuja Motia, announced) only approximately and left out. "unknown" and "N/A" are left blank, never zero.
Output: web/public/city-packs/jharkhand/cementplants.geojson
"""
from __future__ import annotations

import json
import re
from pathlib import Path

import openpyxl
import os

SLUG = os.environ.get("VG_STATE", "jharkhand")  # another state: VG_STATE=odisha

ROOT = Path(__file__).resolve().parents[3]
SRC = ROOT / "data" / SLUG / "sources" / "gem" / "gcct_2026-07.xlsx"
PACK = ROOT / "web" / "public" / "city-packs" / SLUG


def num(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def txt(v):
    s = str(v).strip() if v is not None else ""
    return None if s.lower() in ("", "unknown", "n/a", "none") else s


def year_of(v):
    if hasattr(v, "year"):
        return v.year
    m = re.search(r"(1[89]|20)\d\d", str(v or ""))
    return int(m.group(0)) if m else None


def main() -> None:
    wb = openpyxl.load_workbook(SRC, read_only=True, data_only=True)
    rows = wb["Final data"].iter_rows(values_only=True)
    hdr = next(rows)
    ix = {h: i for i, h in enumerate(hdr) if h}
    feats, approx = [], []
    for r in rows:
        if r[ix["Country/area"]] != "India" or SLUG.title() not in str(r[ix["Subnational unit"]]):
            continue
        name = str(r[ix["Plant name (English)"]])
        if str(r[ix["Coordinate accuracy"]]).lower() != "exact":
            approx.append(name)
            continue
        lat, lon = (float(x) for x in str(r[ix["Coordinates"]]).split(","))
        clean = lambda v: re.sub(r"\s*\[[\d.]+%\]", "", v).strip() if v else None  # noqa: E731
        kilns = num(r[ix["Number of existing kilns"]])
        props = {"id": r[ix["GEM plant ID"]], "name": name, "status": str(r[ix["Operating status"]]).capitalize(), "type": r[ix["Plant type"]],
                 "owner": clean(txt(r[ix["Owner (English)"]])), "place": txt(r[ix["Municipality"]]),
                 "cement_mt": num(r[ix["Cement capacity (million metric tonnes per annum)"]]), "clinker_mt": num(r[ix["Clinker capacity (million metric tonnes per annum)"]]),
                 "output_mt": num(r[ix["2024-2025 Cement production (million metric tonnes)"]]), "kilns": int(kilns) if kilns else None,
                 "precalciner": txt(r[ix["Kiln technology - precalciner"]]), "opened": year_of(r[ix["Start date"]])}
        feats.append({"type": "Feature", "geometry": {"type": "Point", "coordinates": [round(lon, 5), round(lat, 5)]},
                      "properties": {k: v for k, v in props.items() if v is not None}})
    doc = {"type": "FeatureCollection", "features": feats, "source": "Global Energy Monitor, Global Cement and Concrete Tracker, July 2026 (V1) release (CC BY 4.0)",
           "built": __import__("datetime").date.today().isoformat()}
    out = PACK / "cementplants.geojson"
    out.write_text(json.dumps(doc, separators=(",", ":"), ensure_ascii=False))
    print(f"cementplants.geojson: {len(feats)} plants drawn; {len(approx)} placed only approximately and left out: {', '.join(approx)}")
    for f in feats:
        print(" ", {k: v for k, v in f["properties"].items() if k in ("name", "type", "status", "cement_mt", "clinker_mt", "kilns", "output_mt")})


if __name__ == "__main__":
    main()
