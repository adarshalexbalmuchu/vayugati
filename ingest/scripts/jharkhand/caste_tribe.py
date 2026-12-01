"""Scheduled Tribe and Scheduled Caste population of every village, town and district, and of each named tribe and caste in every
district, from the Census of India 2011.

Run:  ingest/.venv/bin/python ingest/scripts/jharkhand/caste_tribe.py [--offline DIR]
Output: web/public/city-packs/jharkhand/caste_tribe.json, and the fields sc_2011 and st_2011 of district_profiles.json (the website's and the assistant server's copy).

Source: Office of the Registrar General and Census Commissioner, "Primary Census Abstract at town, village and ward level, Jharkhand",
one table per district (censusindia.gov.in, catalogue 6537 to 6560, open without an account). Counts as published: no shares or other
figures are worked out here. The tables are kept in data/jharkhand/sources/census_pca/ and downloaded only if missing, with pauses, as
the site drops quick repeated requests.

Named tribes and castes: the appendices to Census tables A-10 (Scheduled Castes, catalogue 42899) and A-11 (Scheduled Tribes, 43019),
district by district. The Census leaves out groups with nobody counted, and its totals also count people who gave only a general name
(such as Adivasi or Harijan), so the named groups add up to less than the total: that difference is not worked out or shown.

Checks that stop the build if they fail:
- 24 districts, each with the same total population as Census Table A-02 (the figure the platform already shows);
- in every district the villages and towns add up to the district's own row, for the total, Scheduled Caste and Scheduled Tribe;
- no row has more Scheduled Caste and Scheduled Tribe people than people;
- the appendices' district totals equal the districts' Scheduled Caste and Scheduled Tribe totals above, and the named groups of a
  district never add up to more than its total.
"""
from __future__ import annotations

import argparse
import csv
import json
import re
import sys
import time
from pathlib import Path

from openpyxl import load_workbook

sys.path.insert(0, str(Path(__file__).resolve().parent))
from geography import fetch  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
PACK = ROOT / "web" / "public" / "city-packs" / "jharkhand"
SRC = ROOT / "data" / "jharkhand" / "sources"
RAW = SRC / "census_pca"
OUT = PACK / "caste_tribe.json"
# the assistant server's own copy of the district figures (a test holds it equal to the website's)
SERVER_COPY = ROOT / "ingest" / "app" / "jh_pack" / "district_profiles.json"
CATALOGUE = "https://censusindia.gov.in/nada/index.php/catalog/{}"
CATALOGUE_IDS = range(6537, 6561)
SOURCE = "Census of India 2011, Primary Census Abstract (Office of the Registrar General & Census Commissioner)"
COLUMNS = ("TOT_P", "P_SC", "P_ST")
# the appendices of named groups: catalogue id, and the words of the row that totals them
GROUPS = {"sc": (42899, "All Schedule Castes"), "st": (43019, "All Schedule Tribes")}


def download(folder: Path, pause: float = 12.0) -> None:
    folder.mkdir(parents=True, exist_ok=True)
    for cid in [*CATALOGUE_IDS, *(g[0] for g in GROUPS.values())]:
        dest = folder / f"{cid}.xlsx"
        if dest.exists() and dest.stat().st_size > 10_000:
            continue
        page = fetch(CATALOGUE.format(cid)).decode("utf-8", "replace")
        link = re.search(r"https://censusindia\.gov\.in/nada/index\.php/catalog/\d+/download/\d+/[^\"]+\.xlsx", page)
        if link is None:
            raise ValueError(f"no table linked from catalogue {cid}")
        time.sleep(pause)
        dest.write_bytes(fetch(link[0].replace(" ", "%20")))
        print(f"  fetched catalogue {cid}", flush=True)
        time.sleep(pause)


def read_district(path: Path) -> dict:
    """One district's table: its own row, and its villages and towns, each as [people, Scheduled Caste, Scheduled Tribe]."""
    sheet = load_workbook(path, read_only=True).worksheets[0]
    rows = sheet.iter_rows(values_only=True)
    head = [str(h) for h in next(rows)]
    district: dict | None = None
    villages: dict[str, list[int]] = {}
    towns: list[tuple[str, list[int]]] = []
    # a town can be printed twice under one code, with and without its outgrowths (Jamshedpur): only the larger row is added up
    whole: dict[str, list[int]] = {}
    for values in rows:
        r = dict(zip(head, values))
        counts = [int(r[c]) for c in COLUMNS] if r.get("TOT_P") is not None else None
        if counts is None:
            continue
        if counts[1] + counts[2] > counts[0]:
            raise ValueError(f"{path.name}: {r['Name']} has more Scheduled Caste and Tribe people than people")
        if r["Level"] == "DISTRICT" and r["TRU"] == "Total":
            district = {"name": str(r["Name"]).strip(), "counts": counts}
        elif r["Level"] == "VILLAGE":
            villages[str(int(r["Town/Village"]))] = counts
        elif r["Level"] == "TOWN":
            code = str(r["Town/Village"])
            towns.append((str(r["Name"]).strip(), counts))
            if code not in whole or counts[0] > whole[code][0]:
                whole[code] = counts
    if district is None:
        raise ValueError(f"{path.name}: no district row")
    for i, column in enumerate(COLUMNS):
        added = sum(v[i] for v in villages.values()) + sum(w[i] for w in whole.values())
        if added != district["counts"][i]:
            raise ValueError(f"{path.name}: villages and towns add up to {added} for {column}, the district row says {district['counts'][i]}")
    return {**district, "villages": villages, "towns": towns}


def read_groups(path: Path, total_words: str) -> dict[str, dict]:
    """An appendix: for each area code ("00" is the state), its total and its named groups as [name, people], largest first."""
    sheet = load_workbook(path, read_only=True).worksheets[0]
    areas: dict[str, dict] = {}
    for r in sheet.iter_rows(values_only=True):
        if not r or not str(r[0]).startswith("A10") or str(r[6]).strip() != "Total":
            continue
        area = areas.setdefault(str(r[2]).strip(), {"total": None, "groups": []})
        name, people = str(r[5]).strip(), int(r[7])
        if name == total_words:
            area["total"] = people
        elif people > 0:
            area["groups"].append([name, people])
    if not areas:
        raise ValueError(f"{path.name}: no rows read")
    for code, area in areas.items():
        if area["total"] is None:
            raise ValueError(f"{path.name}: area {code} has no total row")
        if sum(n for _, n in area["groups"]) > area["total"]:
            raise ValueError(f"{path.name}: the named groups of area {code} add up to more than its total")
        area["groups"].sort(key=lambda g: (-g[1], g[0]))
    return areas


def groups_by_district(areas: dict[str, dict], totals: dict[str, int]) -> dict[str, list]:
    """The appendix keyed by the platform's district names ("" is the state), matched on the district's total, which must be unique."""
    state = sum(totals.values())
    by_total = {n: name for name, n in totals.items()}
    if len(by_total) != len(totals):
        raise ValueError("two districts have the same total: match the appendix by name instead")
    out = {}
    for code, area in areas.items():
        name = "" if code == "00" else by_total.get(area["total"])
        if name is None or (name == "" and area["total"] != state):
            raise ValueError(f"area {code}: total {area['total']} does not match the district tables")
        out[name] = area["groups"]
    if set(out) != {"", *totals}:
        raise ValueError(f"areas missing: {sorted({'', *totals} - set(out))}")
    return out


def our_district_names(tables: list[dict], census: dict[str, int]) -> dict[str, dict]:
    """The tables keyed by the platform's district names, matched on the total population (Table A-02), which is unique."""
    by_total = {total: name for name, total in census.items()}
    if len(by_total) != len(census):
        raise ValueError("two districts have the same total population: match them by name instead")
    out = {}
    for t in tables:
        name = by_total.get(t["counts"][0])
        if name is None:
            raise ValueError(f"{t['name']}: total {t['counts'][0]} is not in Table A-02")
        out[name] = t
    if set(out) != set(census):
        raise ValueError(f"districts missing: {sorted(set(census) - set(out))}")
    return out


def town_keys(districts: dict[str, dict], places: list[dict]) -> dict[str, list[int]]:
    """The platform's towns (name|district) matched to the table's towns by their total population."""
    totals: dict[int, list[tuple[str, list[int]]]] = {}
    for t in districts.values():
        for name, counts in t["towns"]:
            totals.setdefault(counts[0], []).append((name, counts))
    letters = lambda s: re.sub(r"[^a-z]", "", s.lower())  # noqa: E731
    out = {}
    for p in places:
        if p["kind"] == "village" or not p.get("pop"):
            continue
        found = totals.get(int(p["pop"]), [])
        if len(found) > 1:
            found = [f for f in found if letters(f[0]).startswith(letters(p["name"])[:4])]
        if len(found) == 1:
            out[f"{p['name']}|{p['district']}"] = found[0][1]
    return out


def build(folder: Path) -> tuple[dict, dict]:
    with open(SRC / "census2011_population.csv") as fh:
        census = {r["district"]: int(r["population_2011"]) for r in csv.DictReader(fh) if r["district_code"] != "000"}
    files = [folder / f"{cid}.xlsx" for cid in CATALOGUE_IDS]
    districts = our_district_names([read_district(f) for f in files], census)
    places = [f["properties"] for f in json.loads((PACK / "places.geojson").read_text())["features"]]
    villages = {code: counts for t in districts.values() for code, counts in t["villages"].items()}
    mapped = [p for p in places if p["kind"] == "village"]
    doc = {
        "source": SOURCE,
        "url": CATALOGUE.format(CATALOGUE_IDS.start),
        "fields": ["people", "scheduled_caste", "scheduled_tribe"],
        # only the places on the map are kept: the tables also list uninhabited villages
        "villages": {str(p["code"]): villages[str(p["code"])] for p in mapped if str(p["code"]) in villages},
        "towns": town_keys(districts, places),
        "districts": {name: t["counts"] for name, t in sorted(districts.items())},
    }
    doc["groups"] = {kind: groups_by_district(read_groups(folder / f"{cid}.xlsx", words),
                                              {name: t["counts"][1 if kind == "sc" else 2] for name, t in districts.items()})
                     for kind, (cid, words) in GROUPS.items()}
    stats = {
        "villages on the map": len(mapped),
        "matched by code": len(doc["villages"]),
        "of those with a different total": sum(1 for p in mapped if (c := doc["villages"].get(str(p["code"]))) and c[0] != p["pop"]),
        "towns on the map": sum(1 for p in places if p["kind"] != "village"),
        "towns matched": len(doc["towns"]),
    }
    return doc, stats


def add_to_profiles(doc: dict) -> None:
    path = PACK / "district_profiles.json"
    profiles = json.loads(path.read_text())
    for name, (_, sc, st) in doc["districts"].items():
        profiles["districts"][name]["sc_2011"] = sc
        profiles["districts"][name]["st_2011"] = st
        for kind in GROUPS:
            profiles["districts"][name][f"{kind}_groups"] = doc["groups"][kind][name]
    profiles["state_groups"] = {kind: doc["groups"][kind][""] for kind in GROUPS}
    profiles["sources"]["sc_st_2011"] = SOURCE
    profiles["sources"]["sc_st_groups"] = "Census of India 2011, appendices to Tables A-10 (Scheduled Castes) and A-11 (Scheduled Tribes)"
    path.write_text(json.dumps(profiles, indent=1, ensure_ascii=False))
    SERVER_COPY.write_bytes(path.read_bytes())


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--offline", type=Path, help="folder already holding the 24 tables as <catalogue id>.xlsx")
    args = parser.parse_args()
    folder = args.offline or RAW
    if args.offline is None:
        download(folder)
    doc, stats = build(folder)
    add_to_profiles(doc)
    named = doc.pop("groups")
    OUT.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")) + "\n")
    state = [sum(c[i] for c in doc["districts"].values()) for i in range(3)]
    print(stats)
    print({kind: len(v[""]) for kind, v in named.items()}, "named groups in the state")
    print(f"state: {state[0]} people, {state[1]} Scheduled Caste, {state[2]} Scheduled Tribe; wrote {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
