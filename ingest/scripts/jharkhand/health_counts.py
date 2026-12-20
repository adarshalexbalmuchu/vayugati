"""web/public/city-packs/jharkhand/healthcounts.geojson: the government health centres functioning in each district on
31 March 2025, from the district table of the Health Ministry's "Health Dynamics of India 2024-25". The district outlines are
the map's own, with the report's figures attached; nothing is added up or worked out.

The report has no positions, and no list of Jharkhand's centres with trustworthy positions was found, so counts are all that
is shown. Needs pdftotext (poppler). The report (4.5 MB) is kept in data/jharkhand/sources/mohfw/ (not committed).
  python3 ingest/scripts/jharkhand/health_counts.py
"""
from __future__ import annotations

import json
import re
import subprocess
import urllib.request
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
PACK = REPO / "web" / "public" / "city-packs" / "jharkhand"
PDF = REPO / "data" / "jharkhand" / "sources" / "mohfw" / "health_dynamics_2024-25.pdf"
URL = "https://www.mohfw-dohfw.gov.in/static/uploads/2026/10/ad371537b4765ba9d19b44c338e099d6.pdf"
# the table's columns, in its order
COLUMNS = ["sc_rural", "sc_urban", "phc_rural", "phc_urban", "chc_rural", "chc_urban", "sdh", "sdh_college", "dh", "dh_college", "college"]
# the report's spellings -> the names on the map
NAMES = {"East Singhbum": "Purbi Singhbhum", "West Singhbhum": "Pashchimi Singhbhum", "Sahebganj": "Sahibganj", "Koderma": "Kodarma",
         "Saraikela Kharsawan": "Saraikela-Kharsawan"}


def read_table() -> dict[str, list[int]]:
    if not PDF.exists():
        PDF.parent.mkdir(parents=True, exist_ok=True)
        request = urllib.request.Request(URL, headers={"User-Agent": "open-data-client/1.0"})
        PDF.write_bytes(urllib.request.urlopen(request, timeout=300).read())
    pages = subprocess.run(["pdftotext", "-layout", str(PDF), "-"], capture_output=True, text=True, check=True).stdout.split("\f")
    numbers = rf"((?:\s+\d+){{{len(COLUMNS)}}})\s*$"
    start = next(i for i, p in enumerate(pages) if re.search(rf"^\s*\d+\s+Jharkhand\s+[A-Z][A-Za-z ]+?{numbers}", p, re.M))
    text = "\n".join(pages[start:start + 3])
    text = text[re.search(r"^\s*\d+\s+Jharkhand\s", text, re.M).start():]
    total = re.search(r"Total Districts = (\d+)(.*)", text)
    rows = {}
    for line in text[:total.start()].splitlines():
        m = re.match(rf"^\s*(?:\d+\s+Jharkhand)?\s*([A-Z][A-Za-z ]+?){numbers}", line)
        if m:
            rows[m.group(1).strip()] = [int(x) for x in m.group(2).split()]
    assert len(rows) == int(total.group(1)), f"{len(rows)} districts of {total.group(1)}"
    assert [sum(c) for c in zip(*rows.values())] == [int(x) for x in total.group(2).split()], "rows do not add up to the printed total"
    return rows


def main() -> None:
    table = {NAMES.get(name, name): values for name, values in read_table().items()}
    districts = json.loads((PACK / "districts.geojson").read_text())["features"]
    ours = {f["properties"]["name"] for f in districts}
    assert ours == set(table), f"names differ: map only {ours - set(table)}, report only {set(table) - ours}"
    features = [{"type": "Feature", "properties": {"name": f["properties"]["name"], **dict(zip(COLUMNS, table[f["properties"]["name"]]))},
                 "geometry": f["geometry"]} for f in districts]
    out = PACK / "healthcounts.geojson"
    out.write_text(json.dumps({"type": "FeatureCollection", "features": features}, separators=(",", ":")))
    print(f"{len(features)} districts, {out.stat().st_size // 1024} KB")
    print("Ranchi:", {k: v for k, v in next(f for f in features if f["properties"]["name"] == "Ranchi")["properties"].items()})


if __name__ == "__main__":
    main()
