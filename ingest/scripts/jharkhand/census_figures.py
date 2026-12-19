"""Population, households, and men and women of every town and village from the Census's own tables.

    ingest/.venv/bin/python ingest/scripts/jharkhand/census_figures.py

The town and village layers come from India-WRIS, which repeats the Census directories. Checked record by record against the Primary
Census Abstract on 8 Dec 2026, a few of its figures were wrong (Madhupur 14,105 people for 55,238; Jugsalai 69,660 for 49,660; the village
Jamkanali 173 for 1,969) and 2,846 villages had no household count. The abstract is the Census's own publication, so its figures are used.
It also lists a second town "Madhupur (CT)" of 14,105 people (code 272026) beside the real Madhupur: the abstract has no such town, so it is
left out. Places, positions, names, areas and land use stay as India-WRIS gives them: the abstract has none of those.

Reads the district workbooks in data/jharkhand/sources/census_pca/ (caste_tribe.py downloads them). Run after build_layers.py, then
run town_areas.py, which copies each town's figures onto its outline.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parents[3]
RAW = ROOT / "data" / "jharkhand" / "sources" / "census_pca"
WEB = ROOT / "web" / "public" / "city-packs" / "jharkhand"
PACK = ROOT / "ingest" / "app" / "jh_pack"
DONE = ROOT / "data" / "jharkhand" / "processed"
DISTRICTS = 24  # one workbook each (scripts/states/odisha_more.py sets 30)
# towns India-WRIS lists that are not in the abstract: (name, people as India-WRIS gives them)
NOT_IN_CENSUS = {("Madhupur", 14105)}


def read_abstract() -> tuple[dict, dict]:
    """{village code: record} and {town code: record}; a record is (name, people, households, men, women)."""
    villages: dict[str, tuple] = {}
    towns: dict[str, tuple] = {}
    files = [f for f in sorted(RAW.glob("*.xlsx")) if f.stem.startswith("6")]
    if len(files) != DISTRICTS:
        raise SystemExit(f"expected the {DISTRICTS} district workbooks in {RAW}, found {len(files)}")
    for path in files:
        rows = openpyxl.load_workbook(path, read_only=True).worksheets[0].iter_rows(values_only=True)
        head = [str(x) for x in next(rows)]
        at = {k: head.index(k) for k in ("Town/Village", "Level", "Name", "No_HH", "TOT_P", "TOT_M", "TOT_F")}
        for r in rows:
            level = str(r[at["Level"]])
            if level not in ("VILLAGE", "TOWN"):
                continue
            code = str(r[at["Town/Village"]])
            record = (str(r[at["Name"]]).strip(), r[at["TOT_P"]], r[at["No_HH"]], r[at["TOT_M"]], r[at["TOT_F"]])
            if level == "VILLAGE":
                villages[code] = record
            # a town can be printed twice under one code, with and without its outgrowths: the larger row is the whole town
            elif code not in towns or record[1] > towns[code][1]:
                towns[code] = record
    return villages, towns


def _bare(name: str) -> str:
    return re.sub(r"\(.*?\)|[^a-z]", "", name.lower())


def match_towns(ours: list[dict], towns: dict) -> list[tuple]:
    """The abstract's record for each of our towns: the same people and households, else the same name. Stops unless one to one."""
    left = dict(towns)
    found: list[tuple | None] = [None] * len(ours)
    for i, p in enumerate(ours):
        code = next((c for c, r in left.items() if (r[1], r[2]) == (p.get("pop"), p.get("hh"))), None)
        if code:
            found[i] = left.pop(code)
    for i, p in enumerate(ours):
        if found[i]:
            continue
        codes = [c for c, r in left.items() if _bare(r[0]) == _bare(p["name"])]
        if len(codes) != 1:
            raise SystemExit(f"town {p['name']}: {len(codes)} records in the abstract")
        found[i] = left.pop(codes[0])
    return found


def _write(path: Path, doc) -> None:
    text = path.read_text()
    spread = "\n" in text.strip()
    path.write_text(json.dumps(doc, indent=1, ensure_ascii=False) + "\n" if spread else json.dumps(doc, separators=(",", ":"), ensure_ascii=False))


def main() -> None:
    villages, towns = read_abstract()
    for path in (WEB / "places.geojson", PACK / "places.geojson", DONE / "state_places_census.geojson"):
        if not path.exists():
            continue
        doc = json.loads(path.read_text())
        doc["features"] = [f for f in doc["features"]
                           if f["properties"]["kind"] == "village" or (f["properties"]["name"], f["properties"].get("pop")) not in NOT_IN_CENSUS]
        props = [f["properties"] for f in doc["features"]]
        changed = 0
        urban = [p for p in props if p["kind"] != "village"]
        for p, r in zip(urban, match_towns(urban, towns)):
            new = {"pop": r[1], "hh": r[2], "sex_ratio": round(1000 * r[4] / r[3])}
            # India-WRIS rounds the ratio its own way: one apart is the same figure
            if p.get("sex_ratio") is not None and abs(p["sex_ratio"] - new["sex_ratio"]) <= 1:
                del new["sex_ratio"]
            changed += any(p.get(k) != v for k, v in new.items())
            p.update(new)
        for p in props:
            r = villages.get(str(p.get("code"))) if p["kind"] == "village" else None
            if r:
                changed += (p.get("pop"), p.get("hh")) != (r[1], r[2])
                p["pop"], p["hh"] = r[1], r[2]
        _write(path, doc)
        print(f"{path.relative_to(ROOT)}: {changed} places corrected")
    for path in (WEB / "village_details.json", DONE / "village_details.json"):
        if not path.exists():
            continue
        doc = json.loads(path.read_text())
        male, female = doc["fields"].index("male"), doc["fields"].index("female")
        changed = 0
        for code, row in doc["villages"].items():
            r = villages.get(code)
            if r and (row[male], row[female]) != (r[3], r[4]):
                row[male], row[female] = r[3], r[4]
                changed += 1
        _write(path, doc)
        print(f"{path.relative_to(ROOT)}: men and women corrected in {changed} villages")


if __name__ == "__main__":
    main()
