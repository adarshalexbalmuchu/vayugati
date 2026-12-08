"""Build the district profiles shown when a Jharkhand district is picked on the map.

Usage (from ingest/, with the venv):
    .venv/bin/python scripts/jharkhand/district_profiles.py

Every value comes from a government source, or from a computation on government data that is
labelled as such. Anything without one is written as null and shown as "NA".

    area, forest      FSI, ISFR 2023, Jharkhand Table 10.11.3 (area calculated by Survey of India)
                      -> data/jharkhand/sources/isfr2023_district_forest.csv
    population        Census of India 2011, Table A-02 -> data/jharkhand/sources/census2011_population.csv
    highest/lowest    Copernicus DEM GLO-90 (ESA / EU Copernicus programme, 90 m), from the public AWS
                      bucket; median and highest cell inside the district outline, computed by Vayu Gati.
                      (AWS Terrain Tiles were tried first and rejected: spike artefacts of hundreds of metres.)
    power plants      the checked sites in processed/state_sources_osm.geojson (CHECKED_SITES)
    NOT included, deliberately: counts of volunteer-mapped features, people living near mapped sites, and per-district
    the 5-day heat count per district: the window is too short to compare districts. (Heat detections stay on the map.)
    air monitors      CPCB feed (continuous), CPCB NAMP list 19.11.2024 (manual), places listed in the JSPCB tender for new stations, February 2026
    mining area       null: no official district-wise figure found (OpenStreetMap areas are not official)

Output: data/jharkhand/processed/district_profiles.json, copied to web/public/city-packs/jharkhand/.
DEM tiles are cached in ingest/data/dem/copernicus90/ (gitignored).
"""

from __future__ import annotations

import csv
import json
import math
import shutil
from pathlib import Path

import httpx
import numpy as np
import shapely
from shapely.geometry import mapping, shape
from shapely.validation import make_valid

REPO = Path(__file__).resolve().parents[3]
OUT = REPO / "data" / "jharkhand" / "processed"
# CGWB, National Compilation on Dynamic Ground Water Resources of India 2025, district table: stage of extraction (%)
CGWB_STAGE_2025 = {
    "Bokaro": 49.45, "Chatra": 41.51, "Deoghar": 54.22, "Dhanbad": 74.64, "Dumka": 21.43, "Purbi Singhbhum": 29.59,
    "Garhwa": 37.25, "Giridih": 40.29, "Godda": 22.25, "Gumla": 18.32, "Hazaribagh": 37.10, "Jamtara": 46.81,
    "Khunti": 27.94, "Kodarma": 62.72, "Latehar": 29.10, "Lohardaga": 15.32, "Pakur": 15.31, "Palamu": 36.50,
    "Ramgarh": 62.03, "Ranchi": 45.88, "Sahibganj": 16.28, "Saraikela-Kharsawan": 24.21, "Simdega": 15.81,
    "Pashchimi Singhbhum": 13.63,
}
SRC = REPO / "data" / "jharkhand" / "sources"
WEB = REPO / "web" / "public" / "city-packs" / "jharkhand"
DEM = REPO / "ingest" / "data" / "dem" / "copernicus90"
COP_URL = "https://copernicus-dem-90m.s3.amazonaws.com"


def _elevation_stats(geom) -> tuple[int, int]:
    """Median and highest cell of the FABDEM 90 m grid inside the outline (the same bare-earth model the water flow uses; Copernicus GLO-90
    was dropped on 9 Nov 2026, district values agree within a few metres). The lowest cell is not used: it falls on pit floors and river
    water, not on ground level."""
    import rasterio
    from rasterio.mask import mask

    with rasterio.open(OUT / "hydro" / "dem90.tif") as src:
        arr, _ = mask(src, [mapping(geom)], crop=True, filled=True, nodata=-9999)
    v = arr[0][arr[0] > -9000]
    return round(float(np.median(v))), round(float(v.max()))


# Where the forest report's area and the district's own official figure disagree (found 6 Nov 2026).
AREA_NOTES = {
    "Kodarma": (1656, "The forest report (ISFR 2023) lists 2,540 km²; the Koderma district website gives 1,655.61 km² "
                      "and the Forest Department about 1,500 km². Shown: the district website's figure."),
    "Hazaribagh": (4302, "The forest report (ISFR 2023) lists 3,555 km²; the Hazaribagh district website and the Central "
                         "Ground Water Board (2011) give 4,302 km². Shown: the district website's figure."),
}


def main() -> None:
    districts = json.load(open(OUT / "districts.geojson"))["features"]
    isfr = {r["district"]: r for r in csv.DictReader(open(SRC / "isfr2023_district_forest.csv"))}
    census = {r["district"]: int(r["population_2011"]) for r in csv.DictReader(open(SRC / "census2011_population.csv"))
              if r["district_code"] != "000"}
    # coal-fired power plants of the Global Energy Monitor tracker (the layer on the map); no partial list of other plants is shown
    plants = json.load(open(WEB / "coalplants.geojson"))["features"]
    missing = [d["properties"]["name"] for d in districts if d["properties"]["name"] not in isfr or
               d["properties"]["name"] not in census]
    assert not missing, f"district names not matched: {missing}"

    lc_path = OUT / "landcover_districts.json"
    landcover = json.load(open(lc_path))["districts"] if lc_path.exists() else {}
    # rain and wind from district_climate.json are not published: see doubtful.py
    # Ground water (CGWB Dynamic Ground Water Resources 2020, via India-WRIS): the district record is matched to ours by
    # outline overlap (the two sources spell district names differently), the block counts come from the block layer.
    gw_dist = []
    gw_path = SRC / "wris" / "gwr_districts.geojson"
    if gw_path.exists():
        gw_dist = [(make_valid(shape(f["geometry"])), f["properties"]) for f in json.load(open(gw_path))["features"]]
    blocks_path = WEB / "blocks.geojson"  # 2025 blocks from blocks_2025.py
    block_feats = json.load(open(blocks_path))["features"] if blocks_path.exists() else []

    def groundwater(geom, name):
        # block ratings, availability and draft: sums over the district's blocks (blocks.geojson from blocks_2025.py);
        # the stage of extraction is CGWB's own printed district figure
        bl = [b["properties"] for b in block_feats if b["properties"].get("district") == name]
        net = sum(b.get("gw_net_ham") or 0 for b in bl)
        draft = sum(b.get("gw_draft_ham") or 0 for b in bl)
        counts: dict[str, int] = {}
        for b in bl:
            counts[b["gw_class"]] = counts.get(b["gw_class"], 0) + 1
        return {"stage_pct": CGWB_STAGE_2025[name], "net_ham": round(net), "draft_ham": round(draft), "blocks": counts, "year": 2025}

    # Scheduled Caste and Scheduled Tribe people (caste_tribe.py), kept when the profiles are rebuilt
    caste_path = WEB / "caste_tribe.json"
    caste = json.load(open(caste_path)) if caste_path.exists() else {"districts": {}}
    # the named tribes and castes live only in the profiles: keep them from the previous file
    old_path = WEB / "district_profiles.json"
    old = json.load(open(old_path)) if old_path.exists() else {"districts": {}}

    profiles = {}
    for d in districts:
        p = d["properties"]
        name = p["name"]
        g = make_valid(shape(d["geometry"]))
        med, hi = _elevation_stats(g)
        in_plants = [pl["properties"] for pl in plants
                     if g.contains(shape(pl["geometry"]))]
        f = isfr[name]
        official = AREA_NOTES.get(name)
        profiles[name] = {
            # Area shown: the district's own official figure where ISFR's differs a lot, with a note
            "area_km2": int(official[0]) if official else int(f["area_km2_soi"]),
            "area_isfr_km2": int(f["area_km2_soi"]),
            "area_note": official[1] if official else None,
            "population_2011": census[name],
            **({"sc_2011": caste["districts"][name][1], "st_2011": caste["districts"][name][2]} if name in caste["districts"] else {}),
            **{k: v for k, v in old["districts"].get(name, {}).items() if k in ("sc_groups", "st_groups")},
            "forest_km2": float(f["forest_total_km2"]),
            "forest_pct": float(f["forest_pct"]),
            "forest_very_dense_km2": float(f["vdf_km2"]),
            "forest_moderately_dense_km2": float(f["mdf_km2"]),
            "forest_open_km2": float(f["open_forest_km2"]),
            "elevation_median_m": med,
            "elevation_max_m": hi,
            "coal_plants": sorted([{"name": x["name"], "owner": x.get("owner") or None, "mw": x.get("operating_mw"), "status": x.get("status")}
                                   for x in in_plants], key=lambda x: -(x["mw"] or 0)),
            "monitors_continuous_in_feed": p.get("continuous_in_feed"),
            "monitors_manual_namp": p.get("manual_namp"),
            "monitors_planned_jspcb": p.get("planned_caaqms"),
            "mining_area_km2": None,
            "landcover_pct": landcover.get(name),
            "groundwater": groundwater(g, name),
        }
        print(f"{name:22s} area {f['area_km2_soi']:>5}  pop {census[name]:>8}  median {med:>4} m, highest {hi:>4} m  "
              f"plants {len(in_plants)}")

    doc = {
        **({"state_groups": old["state_groups"]} if "state_groups" in old else {}),
        "sources": {
            "area_km2": "Survey of India calculated area, in FSI India State of Forest Report 2023, Jharkhand Table 10.11.3 "
                        "(Kodarma and Hazaribagh: the district websites\' own figures, see the note on each)",
            "forest": "Forest Survey of India, India State of Forest Report 2023 (published Dec 2024), Jharkhand Table 10.11.3",
            "population_2011": "Census of India 2011, Table A-02 (Office of the Registrar General & Census Commissioner)",
            **({"sc_st_2011": caste["source"]} if "source" in caste else {}),
            **({"sc_st_groups": old["sources"]["sc_st_groups"]} if "sc_st_groups" in old.get("sources", {}) else {}),
            "elevation": "FABDEM V1-2 (University of Bristol, CC BY-NC-SA 4.0), a bare-earth model (forests and buildings removed from Copernicus GLO-30) averaged to 90 m; "
                         "median and highest cell inside the district outline, computed by Vayu Gati. A 90 m grid averages away summits: checked against "
                         "published peaks, Parasnath (Giridih) 1,367 m against about 1,350-1,365 m, Lugu (Bokaro) 964 m against about 980 m",
            "coal_plants": "Global Energy Monitor, Global Coal Plant Tracker (July 2026 release, CC BY 4.0): coal-fired plants only, with owner, "
                           "operating capacity (units listed as operating) and status. Other kinds of power plant (hydro, gas, solar) are not listed.",
            "monitors": "CPCB real-time feed (continuous, 5 Nov 2026); CPCB NAMP station list 19.11.2024 (manual); "
                        "places listed for new stations in JSPCB tender JSPCB/CAAQMS/2024-25, latest document February 2026 "
                        "(15 stations, 17 places listed; Dalma Wildlife Sanctuary lies in two districts and is counted in both)",
            "mining_area_km2": "No official district-wise figure found",
            "groundwater": "Central Ground Water Board, Dynamic Ground Water Resources of India 2025: district stage of extraction as printed in the National Compilation's district table "
                           "(yearly draft as a share of the yearly extractable resource, itself CGWB's estimate); block ratings, availability and draft via India-WRIS (Ministry of Jal Shakti)",
            "landcover": "ESA WorldCover 10 m 2021 v200 (European Space Agency, CC BY 4.0); class shares counted by Vayu Gati at "
                         "10 m over the district outline",
            "outline": "District outlines: open data from Datameet (India district map, Census 2011; CC BY 2.5 India), OpenStreetMap (ODbL) and geoBoundaries, chosen per district to match official areas (ISFR 2023, or the district website's own figure for Kodarma and Hazaribagh; mean difference 0.9%, largest 4.1%) and 42 towns of known district. Not Survey of India's own file",
        },
        "districts": profiles,
    }
    with open(OUT / "district_profiles.json", "w") as fh:
        json.dump(doc, fh, indent=1, ensure_ascii=False)
    WEB.mkdir(parents=True, exist_ok=True)
    shutil.copy(OUT / "district_profiles.json", WEB / "district_profiles.json")
    print("wrote", OUT / "district_profiles.json")


if __name__ == "__main__":
    main()
