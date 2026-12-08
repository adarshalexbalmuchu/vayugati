"""Figures left out because they contradict themselves or an official figure (owner, 29 Nov 2026: nothing we are not sure of).

Used by build_layers.py and district_profiles.py, so a rebuild leaves them out again; `python ingest/scripts/jharkhand/doubtful.py`
cleans the files already built. Standard library only.

What is left out, and why (checked 29 Nov 2026):
  town area, density, 2001 population   in the India-WRIS town directory 50 of 229 densities do not equal population / area; Dhanbad's
                                        33 km2 is far too small for the 2011 corporation; its 2001 count is of the older, smaller town.
                                        Town populations themselves are kept: with the villages they come within 1% of the Census totals.
  a town far outside its district       recorded in one district, plotted well inside another: where it is cannot be told (Hesla).
  village area and land use             where the land-use classes add up to more than the village itself (about 7% of villages).
  reservoir capacity of six dams        India-WRIS and the Central Water Commission's 2025 register of dams differ by more than 1%
                                        (8 Dec 2026; the other 65 agree, and all 71 agree on year and height).
  height of four peaks                  as mapped in OpenStreetMap, more than 100 m from the ground in the terrain model (8 Dec 2026).
  rain and wind by district             our averages from a weather model (ERA5, about 30 km). Rain differs by 10 to 40% from district
                                        websites in six of eight districts checked; wind has nothing to be checked against.
"""
from __future__ import annotations

import json
from pathlib import Path

TOWN_FIELDS = ("pop2001", "km2", "density")
DISTRICT_SPELLINGS = {"Pakaur": "Pakur", "Saraikela-Kharswana": "Saraikela-Kharsawan"}
MISPLACED_TOWNS = {("Hesla", "Ramgarh")}  # point 28 km from Ramgarh, inside Giridih
# register numbers: Chatania Ghat, Lorgora, Malay, Anraj, Surangi, Kesho
DISPUTED_STORAGE = {"JH05MH0025", "JH05LH0038", "JH05MH0039", "JH05MH0047", "JH05HH0071", "JH05LH0076"}
# (name, height as mapped)
DOUBTFUL_PEAKS = {("", 123.0), ("Kiri Buru", 895.0), ("", 414.0), ("Kuji Buru", 702.0)}
NO_SEX_COUNT = {"353782"}  # Misirgidhanda: 423 people, 0 men and 0 women recorded
# village_details.json columns whose hectares are parts of the village's own area (irrigated land is part of the sown area)
LAND_PARTS = ("net_sown_ha", "forest_ha", "fallow_other_ha", "fallow_current_ha", "culturable_waste_ha", "non_agricultural_ha", "barren_ha")
LAND_FIELDS = LAND_PARTS + ("irrigated_ha",)


def land_exceeds_area(area_km2, parts) -> bool:
    """The classes add up to clearly more than the village (10% and 2 ha of slack for rounding)."""
    return area_km2 is not None and area_km2 > 0 and sum(v or 0 for v in parts) > area_km2 * 100 * 1.1 + 2


def clean_places(places: list[dict], details: dict | None) -> tuple[list[dict], set[str]]:
    """Features of places.geojson -> the features to keep, and the codes of villages whose area and land use are left out."""
    bad: set[str] = set()
    if details:
        columns = [details["fields"].index(f) for f in LAND_PARTS]
        for f in places:
            p = f["properties"]
            row = details["villages"].get(str(p.get("code"))) if p.get("kind") == "village" else None
            if row and land_exceeds_area(p.get("km2"), [row[i] for i in columns]):
                bad.add(str(p["code"]))
    out = []
    for f in places:
        p = f["properties"]
        if p.get("kind") != "village":
            p["district"] = DISTRICT_SPELLINGS.get(p.get("district"), p.get("district"))
            if (p.get("name"), p.get("district")) in MISPLACED_TOWNS:
                continue
            for key in TOWN_FIELDS:
                p.pop(key, None)
        elif str(p.get("code")) in bad:
            p["km2"] = None
        out.append(f)
    return out, bad


def clean_details(details: dict, bad: set[str]) -> None:
    # no men and no women recorded although the village has people: not recorded, not zero
    male, female = details["fields"].index("male"), details["fields"].index("female")
    for code, row in details["villages"].items():
        if code in NO_SEX_COUNT:
            row[male] = row[female] = None
    columns = [details["fields"].index(f) for f in LAND_FIELDS]
    for code in bad:
        row = details["villages"].get(code)
        if row:
            for i in columns:
                row[i] = None


def clean_dams(dams: list[dict]) -> None:
    for f in dams:
        if f["properties"].get("nrld") in DISPUTED_STORAGE:
            f["properties"]["storage_mcm"] = None


def clean_peaks(landmarks: list[dict]) -> None:
    for f in landmarks:
        p = f["properties"]
        try:
            height = float(p.get("ele"))
        except (TypeError, ValueError):
            continue
        if p.get("kind") == "peak" and (p.get("name") or "", height) in DOUBTFUL_PEAKS:
            p.pop("ele")


def clean_profiles(doc: dict) -> None:
    doc.get("sources", {}).pop("climate", None)
    for d in doc.get("districts", {}).values():
        d.pop("climate", None)


def main() -> None:
    root = Path(__file__).resolve().parents[3]
    web = root / "web" / "public" / "city-packs" / "jharkhand"
    done = root / "data" / "jharkhand" / "processed"
    pack = root / "ingest" / "app" / "jh_pack"

    def read(path: Path):
        text = path.read_text()
        return json.loads(text), "\n" in text.strip()

    def write(path: Path, doc, spread: bool) -> None:
        # keep each file's own layout, so the change in git is only what changed
        path.write_text(json.dumps(doc, indent=1, ensure_ascii=False) + "\n" if spread
                        else json.dumps(doc, separators=(",", ":"), ensure_ascii=False))
        print("cleaned", path.relative_to(root))

    details, _ = read(web / "village_details.json")
    bad: set[str] = set()
    for path in (web / "places.geojson", done / "state_places_census.geojson", pack / "places.geojson", web / "water_places.geojson"):
        doc, spread = read(path)
        before = len(doc["features"])
        doc["features"], found = clean_places(doc["features"], details)
        bad |= found
        write(path, doc, spread)
        print(f"   {before} -> {len(doc['features'])} places, villages without area and land use: {len(found)}")
    for path in (web / "dams.geojson", done / "state_dams.geojson"):
        doc, spread = read(path)
        clean_dams(doc["features"])
        write(path, doc, spread)
    for path in (web / "landmarks.geojson", done / "state_landmarks.geojson"):
        doc, spread = read(path)
        clean_peaks(doc["features"])
        write(path, doc, spread)
    for path in (web / "village_details.json", done / "village_details.json"):
        doc, spread = read(path)
        clean_details(doc, bad)
        write(path, doc, spread)
    for path in (web / "district_profiles.json", done / "district_profiles.json", pack / "district_profiles.json"):
        doc, spread = read(path)
        clean_profiles(doc)
        write(path, doc, spread)


if __name__ == "__main__":
    main()
