"""PMGSY rural facilities of Jharkhand: download, clean, and write the layer file.

Run:  ingest/.venv/bin/python -I ingest/scripts/jharkhand/pmgsy_facilities.py [--refresh]

Source: PMGSY Rural Facilities Dataset, Ministry of Rural Development (surveyed 2019-2021 to choose rural roads under PMGSY-III),
published on omms.nic.in under the Government Open Data License - India. The official site did not resolve from the build machine
(7 Nov 2026), so the file is read from a public copy of the Ministry's Jharkhand file:
https://github.com/pratapvardhan/rural-facilities-pmgsy (pmgsy_facilities_jharkhand.csv). Replace with the official download
when it is reachable. Licence deferred for the MVP (owner, 8 Nov 2026): re-check before public launch.

What it is NOT: a complete list of facilities. It holds the facility types the survey needed (secondary and higher secondary
schools, colleges, ITIs, primary and community health centres, hospitals, veterinary hospitals, banks, fuel stations, bus stands,
markets, storage, panchayat and block headquarters); it has no primary schools. So the map shows them as places, never as counts or
rankings.

Cleaning (nothing else is edited): points outside the state outline are dropped (106), exact repeats are dropped (100), values are
trimmed. Output: web/public/city-packs/jharkhand/facilities.geojson, one point per facility with a `group` property:
education, health, services, localgov. Raw file: data/jharkhand/sources/pmgsy/ (kept out of git if large).
"""
from __future__ import annotations

import csv
import datetime as dt
import json
import sys
import urllib.request
from pathlib import Path

from shapely.geometry import Point, shape

ROOT = Path(__file__).resolve().parents[3]
RAW = ROOT / "data" / "jharkhand" / "sources" / "pmgsy" / "pmgsy_facilities_jharkhand.csv"
PACK = ROOT / "web" / "public" / "city-packs" / "jharkhand"
URL = "https://raw.githubusercontent.com/pratapvardhan/rural-facilities-pmgsy/master/pmgsy_facilities_jharkhand.csv"

# facility subcategory -> (group, short label shown in the popup)
GROUPS: dict[str, tuple[str, str]] = {
    "High School - General": ("education", "High school"),
    "High School - Girls": ("education", "High school (girls)"),
    "Higher Secondary School": ("education", "Higher secondary school"),
    "Degree College": ("education", "Degree college"),
    "ITI": ("education", "Industrial training institute (ITI)"),
    "Primary Health Centre": ("health", "Primary health centre"),
    "Community Health Centre": ("health", "Community health centre"),
    "Bedded Hospital": ("health", "Hospital"),
    "Veterinary Hospital": ("health", "Veterinary hospital"),
    "Bank": ("services", "Bank"),
    "Fuel Station": ("services", "Fuel station"),
    "Bus Stand": ("services", "Bus stand"),
    "Mandi (Notified)": ("services", "Notified market (mandi)"),
    "GRaM (Notified)": ("services", "Rural agricultural market (GrAM)"),
    "Collection Centre or Pack House": ("services", "Collection centre or pack house"),
    "Warehouse": ("services", "Warehouse"),
    "Cold Storage": ("services", "Cold storage"),
    "Agro Industry": ("services", "Agro industry"),
    "Sugar Mills": ("services", "Sugar mill"),
    "Panchayat Headquarter": ("localgov", "Panchayat headquarters"),
    "Block Headquarter": ("localgov", "Block headquarters"),
}


def main() -> None:
    RAW.parent.mkdir(parents=True, exist_ok=True)
    if "--refresh" in sys.argv or not RAW.exists():
        with urllib.request.urlopen(urllib.request.Request(URL, headers={"User-Agent": "vayugati data build"}), timeout=180) as r:
            RAW.write_bytes(r.read())
    state = shape(json.loads((PACK / "state.geojson").read_text())["features"][0]["geometry"])
    seen: set[tuple] = set()
    feats, outside, dups, unknown = [], 0, 0, 0
    with RAW.open(encoding="utf-8", errors="ignore", newline="") as f:
        for row in csv.DictReader(f):
            sub = row["Facility Subcategory"].strip()
            if sub not in GROUPS:
                unknown += 1
                continue
            try:
                lat, lng = float(row["Lattitude"]), float(row["Longitude"])
            except ValueError:
                continue
            if not state.contains(Point(lng, lat)):
                outside += 1
                continue
            name = " ".join(row["Facility Name"].split())
            key = (round(lat, 5), round(lng, 5), name.lower(), sub)
            if key in seen:
                dups += 1
                continue
            seen.add(key)
            group, label = GROUPS[sub]
            feats.append({
                "type": "Feature",
                "properties": {
                    "group": group, "type": label, "name": name, "block": row["Block"].strip(),
                    "habitation": row["Habitation Name"].strip(), "year": row["File Upload Date"][:4],
                },
                "geometry": {"type": "Point", "coordinates": [round(lng, 5), round(lat, 5)]},
            })
    fc = {"type": "FeatureCollection", "features": feats,
          "source": "PMGSY Rural Facilities Dataset, Ministry of Rural Development (2019-2021 survey); cleaned by Vayu Gati",
          "built": dt.date.today().isoformat()}
    (PACK / "facilities.geojson").write_text(json.dumps(fc, separators=(",", ":"), ensure_ascii=False))
    by = {}
    for x in feats:
        by[x["properties"]["group"]] = by.get(x["properties"]["group"], 0) + 1
    print(f"{len(feats)} facilities kept ({by}); dropped {outside} outside the state, {dups} repeats, {unknown} of unlisted types")


if __name__ == "__main__":
    main()
