"""Air monitors of the Dhanbad-Jharia area from public records, written to airmonitors.geojson (drawn) and monitor_register.json (all entries).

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
  FEED   data/.../stations.geojson of this pack: stations in the CPCB data.gov.in real-time feed or OpenAQ when `build_layers.py stations` last ran
         (8 Nov 2026). Only the two inside Jharkhand are used here; the neighbours at Asansol and Durgapur (West Bengal) stay in stations.geojson.

Position tiers (what the popup says):
  A  coordinates are published (NCAP table, or the feed).
  B  the site is a named feature that OpenStreetMap maps as one place (a park, a ground, a campus). The point is that feature's centre, "about":
     the instrument can stand anywhere on it. Found by reading the local OpenStreetMap extract (Geofabrik eastern zone, 3-5 Nov 2026), no outside
     geocoder. Each feature's OSM id is kept below.
  -  not placed: only the name of a locality is known (a locality centre can be a kilometre or more from the instrument), or no map feature of that
     name was found. These are listed in monitor_register.json and not drawn.

What this is not: it does not say a monitor works, publishes data, or measures a given pollutant. "In the national feed" is the only status that is
a published fact here; for every other entry the working status is unknown and the popup says so.
"""
from __future__ import annotations

import json
from pathlib import Path

from shapely.geometry import Point, shape

ROOT = Path(__file__).resolve().parents[3]
PACK = ROOT / "web" / "public" / "city-packs" / "jharkhand"
CHECKED = "13 Nov 2026"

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

# Tier B, municipal continuous monitors whose site is one mapped feature. (name in the NGT list, place in the NGT list, OSM id, OSM name, lon, lat)
MUNICIPAL_PLACED = [
    ("Luby Circular Road", "Golf Ground, Luby Circular Road", "a1089756896", "Golf Ground (golf course)", 86.43725, 23.80346),
    ("IITISM", "IIT ISM Campus", "a267765504", "Indian Institute of Technology, Dhanbad (university)", 86.44258, 23.81488),
    ("Birsa Munda Park", "Birsa Munda Park", "n10820736605", "Birsa Munda Park (park)", 86.41498, 23.83080),
]

# Named in the NGT list, not placed: (name, place as listed, why not placed)
MUNICIPAL_UNPLACED = [
    ("Kolakusma", "Vibha Bhawan, Kolakusma", "no map feature of that name found in the OpenStreetMap extract or the Census places layer"),
    ("Bhuda", "Vibha bhawan, Bhuda", "no map feature of that name found"),
    ("Chasnala", "Vibha bhawan, Chasnala", "only the locality centre is mapped (a suburb point); the building is not"),
    ("Mohalbani", "Mohalbani Samshan Ghat", "no map feature of that name found"),
    ("Baniahir", "Baniahir, Nigam Anchal Office (Jharia)", "no map feature of that name found"),
    ("Bhagabandh", "Samudaye Bhawan, Bhagabandh", "the only Bhagabandh in the Census places layer is in Chas block (Bokaro), not shown to be this one"),
    ("Lilori Park", "Lilori Park, Katras", "no map feature of that name found"),
]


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

    for name, place, osm_id, osm_name, lng, lat in MUNICIPAL_PLACED:
        add({"id": "dmc-" + name.lower().replace(" ", "-"), "name": f"{name} (Dhanbad Municipal Corporation)", "kind": "continuous",
             "operator": "Dhanbad Municipal Corporation", "tier": "B", "feed": False,
             "position_basis": f"About. The site is listed as “{place}”. The point is the centre of the mapped place ({osm_name}, OpenStreetMap {osm_id}); the instrument can stand anywhere on it.",
             "site": place, "source": NGT["title"], "source_ref": NGT["ref"], "source_date": NGT["date"],
             "status": "Listed as installed and completed in the Municipal Corporation's report. Not in the national real-time feed; working status unknown."},
            lng, lat)

    for name, place, why in MUNICIPAL_UNPLACED:
        add({"id": "dmc-" + name.lower().replace(" ", "-"), "name": f"{name} (Dhanbad Municipal Corporation)", "kind": "continuous",
             "operator": "Dhanbad Municipal Corporation", "tier": None, "feed": False,
             "position_basis": f"Not placed: {why}.", "site": place,
             "source": NGT["title"], "source_ref": NGT["ref"], "source_date": NGT["date"],
             "status": "Listed as installed and completed in the Municipal Corporation's report. Not in the national real-time feed; working status unknown."},
            None, None)

    # Named in the action plan only as a place.
    add({"id": "caaqms-digwadih", "name": "Digwadih (continuous station)", "kind": "continuous", "operator": "Jharkhand State Pollution Control Board", "tier": None,
         "feed": False, "position_basis": "Not placed: the plan names only the locality, Digwadih; a locality centre can be a kilometre or more from the instrument.",
         "site": "Digwadih, Dhanbad", "source": NCAP["title"], "source_ref": NCAP["ref"], "source_date": NCAP["date"],
         "status": "The plan says one continuous station was installed at Digwadih. Whether it is the one in the national feed is not stated."}, None, None)

    (PACK / "airmonitors.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": drawn}, separators=(",", ":"), ensure_ascii=False))
    (PACK / "monitor_register.json").write_text(json.dumps({
        "checked": CHECKED,
        "note": "Monitors of the Dhanbad-Jharia area named in public records. Not a complete list of the state's monitors, and not a statement that any of them works.",
        "entries": register}, indent=1, ensure_ascii=False))
    tiers = {t: sum(1 for e in register if e["tier"] == t) for t in ("A", "B", None)}
    print(f"register: {len(register)} entries; drawn {len(drawn)} (A {tiers['A']}, B {tiers['B']}); not placed {tiers[None]}")


if __name__ == "__main__":
    main()
