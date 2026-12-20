"""Two layers from data.gov.in, into web/public/city-packs/<state>/:

  healthcentres.geojson   the All India Health Centres Directory as on 7 October 2016 (Odisha only: the positions given for
                          Jharkhand are too rough, with up to 83 sub-centres on one point)
  riverquality.geojson    the latest reading of 2025 at each Central Water Commission sampling station on a river
  riverhistory.json       every published reading of those stations, for the chart on a station's card

Needs a data.gov.in API key in DATA_GOV_IN_KEY. Downloads are kept in data/<state>/sources/datagov/ (not committed).
  DATA_GOV_IN_KEY=... python3 ingest/scripts/states/datagov_layers.py
"""
from __future__ import annotations

import collections
import datetime
import json
import os
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from odisha_boundaries import DISTRICT_NAMES  # noqa: E402  (old spellings -> the names the state uses now)

REPO = Path(__file__).resolve().parents[3]
PACKS = REPO / "web" / "public" / "city-packs"
AGENT = {"User-Agent": "open-data-client/1.0"}
HEALTH = "db2e3a80-ea7a-4ead-987a-9564fcee3c08"
RIVERS = "19697d76-442e-4d76-aeae-13f8a17c91e1"
YEAR = "2025"
# the directory's codes
KINDS = {"sub_cen": "Sub-centre", "phc": "Primary health centre", "chc": "Community health centre", "s_t_h": "Sub-district hospital",
         "dis_h": "District hospital"}
# columns of the river file -> (our key, decimals). The second name is used where the first (laboratory) value is missing.
READINGS = {"ph": (("ph_gen", "ph_fld"), 2), "do": (("_do",), 1), "bod": (("bod",), 1), "ec": (("ec_gen", "ec_fld"), 0),
            "tds": (("tds",), 0), "no3": (("no3_n",), 2), "f": (("f",), 2)}


def download(rid: str, filters: dict, path: Path) -> list[dict]:
    if path.exists():
        return json.loads(path.read_text())["rows"]
    key = os.environ["DATA_GOV_IN_KEY"]
    rows: list[dict] = []
    total = None
    while total is None or len(rows) < total:
        query = {"api-key": key, "format": "json", "limit": 1000, "offset": len(rows), **{f"filters[{k}]": v for k, v in filters.items()}}
        url = f"https://api.data.gov.in/resource/{rid}?{urllib.parse.urlencode(query)}"
        for attempt in range(6):
            try:
                doc = json.loads(urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=180).read())
                total, page = int(doc["total"]), doc["records"]
                break
            except Exception as err:  # the service refuses quick repeated requests
                print("  retry:", str(err).replace(key, "<key>")[:100])
                time.sleep(20)
        else:
            raise SystemExit("data.gov.in did not answer")
        if not page:
            break
        rows += page
        time.sleep(1)
    assert len(rows) == total, f"{path.name}: {len(rows)} of {total} rows"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"total": total, "rows": rows}))
    return rows


def inside(lon: float, lat: float, ring: list) -> bool:
    hit = False
    for i in range(len(ring)):
        x1, y1 = ring[i][:2]
        x2, y2 = ring[i - 1][:2]
        if (y1 > lat) != (y2 > lat) and lon < (x2 - x1) * (lat - y1) / (y2 - y1) + x1:
            hit = not hit
    return hit


def districts(state: str):
    features = json.loads((PACKS / state / "districts.geojson").read_text())["features"]
    shapes = [(f["properties"]["name"], [f["geometry"]["coordinates"]] if f["geometry"]["type"] == "Polygon" else f["geometry"]["coordinates"])
              for f in features]

    def at(lon: float, lat: float) -> str | None:
        return next((name for name, polys in shapes if any(inside(lon, lat, p[0]) for p in polys)), None)

    return at


def save(state: str, name: str, features: list[dict]) -> None:
    doc = {"type": "FeatureCollection", "features": features}
    (PACKS / state / f"{name}.geojson").write_text(json.dumps(doc, separators=(",", ":"), ensure_ascii=False))


def point(lon: float, lat: float, props: dict) -> dict:
    return {"type": "Feature", "properties": props, "geometry": {"type": "Point", "coordinates": [round(lon, 5), round(lat, 5)]}}


def health(state: str, label: str) -> None:
    rows = download(HEALTH, {"state_name": label}, REPO / "data" / state / "sources" / "datagov" / "health.json")
    at = districts(state)
    out, rough, elsewhere = [], 0, 0
    for r in rows:
        lat, lon = str(r["_latitude"]), str(r["_longitude"])
        if min(len(lat.partition(".")[2]), len(lon.partition(".")[2])) < 3:
            rough += 1  # a position to two decimals or fewer can be a kilometre or more out
            continue
        district = DISTRICT_NAMES.get(r["district_name"].strip(), r["district_name"].strip())
        if at(float(lon), float(lat)) != district:
            elsewhere += 1  # the position and the district it names disagree
            continue
        block = r["subdistrict_name"].strip()
        out.append(point(float(lon), float(lat), {"name": r["facility_name"].strip(), "kind": KINDS[r["facility_type"]], "district": district,
                                                  **({} if block == "Dist Level Facility" else {"block": block})}))
    save(state, "healthcentres", out)
    print(f"{state} health centres: {len(out)} of {len(rows)} | position too rough: {rough} | outside the district named: {elsewhere}")
    print("  ", dict(collections.Counter(f["properties"]["kind"] for f in out)))


def reading(r: dict, key: str) -> float | int | None:
    """One value of a row as published; None where there is none, or it cannot be right."""
    columns, places = READINGS[key]
    for column in columns:
        text = str(r.get(column, "NA"))
        if text in ("NA", "", "None", "-"):
            continue
        value = float(text)
        if key == "ph" and not 0 < value <= 14:  # outside the pH scale
            return None
        if key == "do" and value > 30:  # water cannot hold that much oxygen
            return None
        if key == "tds":  # dissolved solids (mg/L) come to about 0.6 of the conductivity (uS/cm); above it they cannot be right
            ec = reading(r, "ec")
            if ec is not None and value > ec:
                return None
        return round(value, places) if places else round(value)
    return None


def sentence(p: dict) -> str:
    """One station's readings in a line, for a point it shares with another."""
    words = {"ph": "pH {}", "do": "dissolved oxygen {} mg/L", "bod": "BOD {} mg/L", "ec": "conductivity {} \u00b5S/cm",
             "tds": "dissolved solids {} mg/L", "no3": "nitrate-nitrogen {} mg/L", "f": "fluoride {} mg/L"}
    day = datetime.date.fromisoformat(p["date"])
    return f"{p['name']}, {day.day} {day:%b %Y}: " + ", ".join(text.format(p[k]) for k, text in words.items() if k in p)


def rivers(state: str, label: str) -> None:
    every = download(RIVERS, {"State": label}, REPO / "data" / state / "sources" / "datagov" / "river_all.json")
    rows = [r for r in every if r["Year"] == YEAR]
    at = districts(state)
    latest: dict[str, dict] = {}
    for r in sorted(rows, key=lambda r: r["Date"]):
        latest[r["Station_Name"].strip()] = r
    out, outside = [], []
    for name, r in sorted(latest.items()):
        lat, lon = float(r["Latitude"]), float(r["Longitude"])
        district = at(lon, lat)
        if district is None:
            outside.append(name)
            continue
        props = {"name": name, "date": r["Date"][:10], "basin": r["Basin"], "agency": r["Agency_name"], "district": district}
        props.update({key: value for key in READINGS if (value := reading(r, key)) is not None})
        out.append(point(lon, lat, props))
    # stations given the same position would hide each other on the map: one point, with the others' readings written on it
    points: dict[tuple, dict] = {}
    for f in out:
        first = points.setdefault(tuple(f["geometry"]["coordinates"]), f)
        if first is not f:
            first["properties"].setdefault("also", []).append(sentence(f["properties"]))
    for f in points.values():
        if "also" in f["properties"]:
            f["properties"]["also"] = "\n".join(f["properties"]["also"])
    for f in points.values():
        same = [o["properties"]["name"] for o in out if o is not f and o["geometry"]["coordinates"] == f["geometry"]["coordinates"]]
        if same:
            f["properties"]["also_names"] = "|".join(same)
    save(state, "riverquality", list(points.values()))
    history(state, every, [f["properties"]["name"] for f in out])
    print(f"{state} river stations: {len(out)} at {len(points)} positions with a {YEAR} reading (from {len(rows)} readings) | outside the state, dropped: {outside}")
    print("   agencies:", sorted({f["properties"]["agency"] for f in out}), "| latest reading:", max(f["properties"]["date"] for f in out))


def history(state: str, rows: list[dict], stations: list[str]) -> None:
    """Every reading of each station drawn, oldest first: days since 1970 in "d", one list per value beside it."""
    days: dict[str, set] = collections.defaultdict(set)
    for r in rows:
        values = tuple(reading(r, key) for key in READINGS)
        if any(v is not None for v in values):  # the file repeats some rows; a repeat with other values is kept
            day = (datetime.date.fromisoformat(r["Date"][:10]) - datetime.date(1970, 1, 1)).days
            days[r["Station_Name"].strip()].add((day, values))
    out = {}
    for name in stations:
        readings = sorted(days[name], key=lambda x: (x[0], str(x[1])))
        out[name] = {"d": [d for d, _ in readings]} | {key: [v[i] for _, v in readings] for i, key in enumerate(READINGS)}
    path = PACKS / state / "riverhistory.json"
    path.write_text(json.dumps({"stations": out}, separators=(",", ":")))
    print(f"{state} history: {sum(len(s['d']) for s in out.values())} readings, {path.stat().st_size // 1024} KB")


if __name__ == "__main__":
    health("odisha", "Odisha")
    rivers("odisha", "Odisha")
    rivers("jharkhand", "Jharkhand")
