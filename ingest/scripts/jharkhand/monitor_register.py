"""Air monitors of Jharkhand from public records, written to airmonitors.geojson (drawn), monitor_register.json (all entries)
and airmonitorareas.geojson (districts with manual stations on the CPCB list and no published position).

Run:  ingest/.venv/bin/python -I ingest/scripts/jharkhand/monitor_register.py

Why: the platform had only counts of monitors by district. The siting and audit work needs to know where monitors already are, and to say what is
not known. Each entry carries its source and how its position is known. Nothing here comes from the monitor operators: it is read from documents
that are public.

Sources (all opened 13 Nov 2026):
  NCAP   Dhanbad city action plan under the National Clean Air Programme (copy: urbanemissions.info/india-ncap-plans/India-NCAP-Plans-JH-Dhanbad.pdf).
         Table "Air quality monitoring network": five NAMP stations with latitude and longitude in degrees, minutes, seconds, annual PM10 2012-2018;
         the action table says they are NAMP stations of the Jharkhand State Pollution Control Board "operational since 2009-10", and that one CAAQMS
         (continuous) was installed at Digwadih.
  NGT    Report by Govt. of Jharkhand in OA No. 687 of 2023 (National Green Tribunal, greentribunal.gov.in), Dhanbad Municipal Corporation section,
         Nov 2023: "List of CAAQMS (Continuous Ambient Air Quality Monitoring Stations) in Dhanbad": 10 stations with a name and a place, no
         coordinates; item "Installation of Continuous Air Quality Monitoring System with O&M, 10 Nos., Completed".
  JSPCB  Jharkhand State Pollution Control Board, "Action Plan for Industrial Cluster in Severally Polluted Areas for Saraikela" (sent to CPCB),
         Table 5: three NAMP stations (codes 614, 351, 382) with latitude and longitude. Read 8 Dec 2026 from the web archive's copy of
         cpcb.nic.in/industrial_pollution/New_Action_Plans/CEPI_Action_Plan_Saraikela.pdf. Each point was checked to fall in the district CPCB
         counts the station under and in the neighbourhood it is named for (OpenStreetMap).
  FEED   data/.../stations.geojson of this pack: stations in the CPCB data.gov.in real-time feed or OpenAQ when `build_layers.py stations` last ran
         (8 Nov 2026). Only the two inside Jharkhand are used here; the neighbours at Asansol and Durgapur (West Bengal) stay in stations.geojson.

Positions: a monitor is drawn only where coordinates are published (tier A: the NCAP table, the JSPCB table, or the feed), or, for Ranchi, where
the listed site is a single road junction. Where a record gives only the name of a
site or locality it is not placed (no tier): it is listed in monitor_register.json and not drawn. Until 8 Dec 2026 three municipal monitors were
drawn at the centre of the campus, park or ground named; the owner had them removed, as a point we chose reads as the instrument's position.

What this is not: it does not say a monitor works, publishes data, or measures a given pollutant. "In the national feed" is the only status that is
a published fact here; for every other entry the working status is unknown and the popup says so.
"""
from __future__ import annotations

import json
from pathlib import Path

from shapely.geometry import Point, shape

ROOT = Path(__file__).resolve().parents[3]
PACK = ROOT / "web" / "public" / "city-packs" / "jharkhand"
CHECKED = "8 Dec 2026"

NCAP = {
    "title": "Dhanbad city action plan, National Clean Air Programme",
    "ref": "urbanemissions.info/india-ncap-plans/India-NCAP-Plans-JH-Dhanbad.pdf, section Air quality monitoring network",
    "date": "table of annual PM10 to 2018; stations operational since 2009-10",
}
NGT = {
    "title": "Report by Govt. of Jharkhand in OA No. 687 of 2023, Dhanbad Municipal Corporation (National Green Tribunal)",
    "ref": "greentribunal.gov.in, news_updates, 'REPORT BY GOVT. OF JHARKHAND IN OA NO.687 of 2023 AIR QUALITY INDEX IN VARIOUS CITIES_1.pdf'",
    "date": "November 2023",
}
JSPCB = {
    "title": "Jharkhand State Pollution Control Board, action plan for the Saraikela industrial area",
    "ref": "cpcb.nic.in/industrial_pollution/New_Action_Plans/CEPI_Action_Plan_Saraikela.pdf, Table 5, Air Quality Monitoring Stations",
    "date": "",
}
FEED = {
    "title": "CPCB real-time feed (data.gov.in) and OpenAQ, as read by build_layers.py stations",
    "ref": "web/public/city-packs/jharkhand/stations.geojson",
    "date": "8 Nov 2026",
}


def dms(d: float, m: float, s: float) -> float:
    return round(d + m / 60 + s / 3600, 5)


# Tier A, manual NAMP stations: coordinates as printed in the NCAP plan (degrees, minutes, seconds).
NAMP = [
    ("R.O. Dhanbad", "JSPCB Regional Office, Dhanbad", (23, 48, 24.6), (86, 26, 0.20)),
    ("MADA, Jharia", "MADA, Jharia", (23, 45, 11.9), (86, 24, 44.4)),
    ("PDIL, Sindri", "PDIL, Sindri", (23, 40, 2.1), (86, 29, 26.4)),
    ("Bastacola", "Bastacola", (23, 45, 55.2), (86, 24, 40.1)),
    ("CGMO, Kusunda", "CGMO, Kusunda", (23, 47, 5.0), (86, 23, 45.4)),
]

# Tier A, manual NAMP stations of Jamshedpur and Adityapur: coordinates as printed in the JSPCB table.
NAMP_SINGHBHUM = [
    ("R.O. Adityapur", "JSPCB Regional Office, MB/15 New Housing Colony, Adityapur", (22, 47, 18), (86, 9, 19)),
    ("Bistupur", "Bistupur Vehicle Testing Centre, Jamshedpur", (22, 47, 54), (86, 11, 1)),
    ("Golmuri", "Golmuri Vehicle Testing Centre, Jamshedpur", (22, 47, 27), (86, 13, 29)),
]

# Municipal continuous monitors, listed by name and place only. (name in the NGT list, place in the NGT list, why not placed)
MUNICIPAL_UNPLACED = [
    ("Luby Circular Road", "Golf Ground, Luby Circular Road", "the report gives the site name and no coordinates"),
    ("IITISM", "IIT ISM Campus", "the report gives the site name and no coordinates"),
    ("Birsa Munda Park", "Birsa Munda Park", "the report gives the site name and no coordinates"),
    ("Kolakusma", "Vibha Bhawan, Kolakusma", "no map feature of that name found in the OpenStreetMap extract or the Census places layer"),
    ("Bhuda", "Vibha bhawan, Bhuda", "no map feature of that name found"),
    ("Chasnala", "Vibha bhawan, Chasnala", "only the locality centre is mapped (a suburb point); the building is not"),
    ("Mohalbani", "Mohalbani Samshan Ghat", "no map feature of that name found"),
    ("Baniahir", "Baniahir, Nigam Anchal Office (Jharia)", "no map feature of that name found"),
    ("Bhagabandh", "Samudaye Bhawan, Bhagabandh", "the only Bhagabandh in the Census places layer is in Chas block (Bokaro), not shown to be this one"),
    ("Lilori Park", "Lilori Park, Katras", "no map feature of that name found"),
]


# Manual stations with no coordinates in any public record we found (searched 8 Dec 2026): named on the district's card, never drawn.
# Names as printed in CPCB's "Ambient air quality monitoring data for the year 2018".
UNPLACED_SITES = {
    "Pashchimi Singhbhum": "U.M. Office, Barajamda",
}


def main() -> None:
    districts = [(f["properties"]["name"], shape(f["geometry"])) for f in json.load(open(PACK / "districts.geojson"))["features"]]

    def district_of(lng: float, lat: float) -> str | None:
        p = Point(lng, lat)
        return next((n for n, g in districts if g.contains(p)), None)

    drawn: list[dict] = []
    register: list[dict] = []

    def add(entry: dict, lng: float | None, lat: float | None) -> None:
        entry["district"] = district_of(lng, lat) if lng is not None else "Dhanbad"
        entry["label"] = entry["name"].split(" (")[0].split(" - ")[0]
        register.append({**entry, "position": [lng, lat] if lng is not None else None})
        if lng is not None:
            drawn.append({"type": "Feature", "geometry": {"type": "Point", "coordinates": [lng, lat]},
                          "properties": {k: v for k, v in entry.items() if k != "sources_all"}})

    for name, place, la, lo in NAMP:
        lat, lng = dms(*la), dms(*lo)
        add({"id": f"namp-{name.split(',')[0].lower().replace(' ', '-').replace('.', '')}", "name": name, "kind": "manual",
             "operator": "Jharkhand State Pollution Control Board (NAMP)", "tier": "A", "feed": False,
             "position_basis": "Coordinates printed in the city action plan (degrees, minutes, seconds).",
             "site": place, "source": NCAP["title"], "source_ref": NCAP["ref"], "source_date": NCAP["date"],
             "status": "Not in the national real-time feed; working status unknown. Manual stations are sampled and reported later, not live."},
            lng, lat)

    for name, place, la, lo in NAMP_SINGHBHUM:
        lat, lng = dms(*la), dms(*lo)
        add({"id": f"namp-{name.lower().replace(' ', '-').replace('.', '')}", "name": name, "kind": "manual",
             "operator": "Jharkhand State Pollution Control Board (NAMP)", "tier": "A", "feed": False,
             "position_basis": "Coordinates printed in the state pollution board's action plan (degrees, minutes, seconds).",
             "site": place, "source": JSPCB["title"], "source_ref": JSPCB["ref"], "source_date": JSPCB["date"],
             "status": "Not in the national real-time feed; working status unknown. Manual stations are sampled and reported later, not live."},
            lng, lat)

    stations = json.load(open(PACK / "stations.geojson"))["features"]
    for f in stations:
        p = f["properties"]
        if p.get("state") != "Jharkhand":
            continue
        lng, lat = f["geometry"]["coordinates"]
        add({"id": "feed-" + p["name"].split(",")[0].lower().replace(" ", "-"), "name": p["name"], "kind": "continuous",
             "operator": "Jharkhand State Pollution Control Board (JSPCB)", "tier": "A", "feed": True,
             "position_basis": "Coordinates from the real-time feed.", "site": p["name"],
             "pollutants": p.get("pollutants") or [], "openaq_id": p.get("openaq_id"),
             "source": FEED["title"], "source_ref": FEED["ref"], "source_date": FEED["date"],
             "status": "In the national real-time feed when this layer was built. Whether it reads correctly is a separate question: see the station checks."},
            lng, lat)

    for name, place, why in MUNICIPAL_UNPLACED:
        add({"id": "dmc-" + name.lower().replace(" ", "-"), "name": f"{name} (Dhanbad Municipal Corporation)", "kind": "continuous",
             "operator": "Dhanbad Municipal Corporation", "tier": None, "feed": False,
             "position_basis": f"Not placed: {why}.", "site": place,
             "source": NGT["title"], "source_ref": NGT["ref"], "source_date": NGT["date"],
             "status": "Listed as installed and completed in the Municipal Corporation's report. Not in the national real-time feed; working status unknown."},
            None, None)

    # Ranchi's one manual station is listed at a single road junction, which fixes it to within the junction: drawn, and the card says what the point is.
    add({"id": "namp-albert-ekka-chowk", "name": "Albert Ekka Chowk", "kind": "manual", "operator": "Jharkhand State Pollution Control Board (NAMP)", "tier": "A", "feed": False,
         "position_basis": "The listed site is Albert Ekka Chowk, Main Road. The point is that junction, as mapped in OpenStreetMap; the instrument is on or beside it.",
         "site": "Albert Ekka Chowk, Main Road, Ranchi", "source": "CPCB manual monitoring data 2018 and station list of 19 Nov 2024; position: OpenStreetMap contributors (ODbL)",
         "source_ref": "urbanemissions.info/wp-content/uploads/docs/India-NAMP-data-days-annual-2018.pdf; openstreetmap.org/way/1006933524", "source_date": "",
         "status": "Not in the national real-time feed; working status unknown. Manual stations are sampled and reported later, not live."}, 85.32504, 23.37001)

    # Named in the action plan only as a place.
    add({"id": "caaqms-digwadih", "name": "Digwadih (continuous station)", "kind": "continuous", "operator": "Jharkhand State Pollution Control Board", "tier": None,
         "feed": False, "position_basis": "Not placed: the plan names only the locality, Digwadih; a locality centre can be a kilometre or more from the instrument.",
         "site": "Digwadih, Dhanbad", "source": NCAP["title"], "source_ref": NCAP["ref"], "source_date": NCAP["date"],
         "status": "The plan says one continuous station was installed at Digwadih. Whether it is the one in the national feed is not stated."}, None, None)

    (PACK / "airmonitors.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": drawn}, separators=(",", ":"), ensure_ascii=False))
    (PACK / "monitor_register.json").write_text(json.dumps({
        "checked": CHECKED,
        "note": "Air monitors in Jharkhand named in public records. Not a complete list of the state's monitors, and not a statement that any of them works.",
        "entries": register}, indent=1, ensure_ascii=False))
    # Districts where CPCB lists manual stations but no position is published: shaded as areas, never as points.
    listed = json.load(open(PACK / "districts.geojson"))["features"]
    placed = {f["properties"]["district"] for f in drawn if f["properties"]["kind"] == "manual"}
    areas: list[dict] = []
    for f in listed:
        name, count = f["properties"]["name"], f["properties"].get("manual_namp") or 0
        if not count or name in placed:
            continue
        props = {"district": name, "manual": count, "label": f"{count} manual station{'' if count == 1 else 's'}", "sites": UNPLACED_SITES.get(name, "")}
        at = shape(f["geometry"]).representative_point()
        areas.append({"type": "Feature", "geometry": f["geometry"], "properties": props})
        areas.append({"type": "Feature", "geometry": {"type": "Point", "coordinates": [round(at.x, 5), round(at.y, 5)]}, "properties": props})
    (PACK / "airmonitorareas.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": areas}, separators=(",", ":"), ensure_ascii=False))
    print("areas:", {a["properties"]["district"]: a["properties"]["manual"] for a in areas})

    tiers = {t: sum(1 for e in register if e["tier"] == t) for t in ("A", None)}
    print(f"register: {len(register)} entries; drawn {len(drawn)} (A {tiers['A']}); not placed {tiers[None]}")


if __name__ == "__main__":
    main()
