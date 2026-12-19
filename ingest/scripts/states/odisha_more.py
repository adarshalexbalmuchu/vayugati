"""Odisha, the further layers: assembly constituencies, earthquake zones, aquifers and water monitoring sites (India-WRIS), power lines,
peaks and waterfalls (OpenStreetMap) and coal mines and coal power plants (Global Energy Monitor), into web/public/city-packs/odisha/.
Same rules and fields as Jharkhand's (scripts/jharkhand/build_layers.py).

Run (from the repo root, after odisha_boundaries.py and odisha_fetch.py):  python ingest/scripts/states/odisha_more.py [wris|osm|gem]
The other layers come from Jharkhand's own scripts run with VG_STATE=odisha: the site scripts (build_layers, mining, outlines,
facilities), then odisha_rasters.py, odisha_terrain.py, odisha_nightlights.py and odisha_ee.sh (Earth Engine: lights lights:--bright built
burn no2 rain flood water). The elevation tiles of both states come from jharkhand/terrain_tiles.py.
"""
from __future__ import annotations

import collections
import json
import os
import shutil
import sys
from pathlib import Path

from shapely.geometry import Point, shape
from shapely.prepared import prep
from shapely.validation import make_valid

os.environ["VG_STATE"] = "odisha"
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent / "jharkhand"))
import build_layers as B  # noqa: E402
from odisha_boundaries import OUT, REPO, _cached, _name, _save  # noqa: E402
from odisha_layers import PBF, _load, _state, _text  # noqa: E402


A01_URL = ("https://censusindia.gov.in/nada/index.php/catalog/42526/download/46152/"
           "A-1_NO_OF_VILLAGES_TOWNS_HOUSEHOLDS_POPULATION_AND_AREA.xlsx")


def wris() -> None:
    state = _state()
    cut = lambda f: make_valid(shape(f["geometry"])).intersection(state)  # noqa: E731

    asm = [(g, {"name": _text(f["properties"].get("ac_name"))}) for f in _load("assembly") if not (g := cut(f)).is_empty]
    _save("assembly.geojson", asm)
    print("assembly constituencies:", len(asm), "(Odisha Legislative Assembly: 147 seats)")

    seis = []
    for f in _load("seismic"):
        zone = _text(f["properties"].get("seismic_zo"))
        g = cut(f)
        if zone and not g.is_empty:
            seis.append((g, {"zone": zone.replace("Seismic Zone-", ""), "intensity": _text(f["properties"].get("intensity_mm"))}))
    _save("seismic.geojson", seis)
    print("earthquake zones:", sorted(p["zone"] for _, p in seis))

    aq = []
    for f in _load("aquifers"):
        p, g = f["properties"], cut(f)
        if not g.is_empty:
            aq.append((g, {"aquifer": _text(p.get("aquifer")), "detail": _text(p.get("aquifer0")).replace("\n", " "), "code": _text(p.get("newcode14"))}))
    _save("aquifers.geojson", aq)
    print("aquifers:", len(aq), sorted({p["aquifer"] for _, p in aq}))

    inside = prep(state)
    mon = []
    kinds = {"stations_gw_level": "groundwater_level", "stations_quality": "water_quality", "stations_rain": "rainfall", "stations_reservoir": "reservoir"}
    for file, kind in kinds.items():
        for f in _load(file):
            p, g = f["properties"], f.get("geometry")
            if not g or not inside.contains(Point(*g["coordinates"][:2])):
                continue
            block = _text(p.get("block_name"))
            mon.append((Point(*g["coordinates"][:2]), {
                "kind": kind, "name": _text(p.get("station_name")) or _text(p.get("station_code")), "code": _text(p.get("station_code")),
                "agency": _text(p.get("agency_name")), "medium": _text(p.get("station_type")), "district": _name(B._title(p.get("district_name"))),
                "block": B._title(block)}))
    _save("monitors.geojson", mon)
    print("water monitoring sites:", dict(collections.Counter(p["kind"] for _, p in mon)))


def osm() -> None:
    import osmium
    from osmium.geom import GeoJSONFactory

    state = _state()
    inside = prep(state)
    fab = GeoJSONFactory()
    power: list = []
    marks: list = []

    class H(osmium.SimpleHandler):
        def node(self, nd):
            if not nd.tags or not nd.location.valid():
                return
            t = dict(nd.tags)
            peak, fall = t.get("natural") == "peak", t.get("waterway") == "waterfall" or t.get("natural") == "waterfall"
            sub = t.get("power") == "substation"
            if not (peak or fall or sub):
                return
            pt = Point(nd.location.lon, nd.location.lat)
            if not inside.contains(pt):
                return
            if sub:
                power.append((pt, {"kind": "substation", "name": t.get("name", "")}))
            elif peak:
                marks.append((pt, {"kind": "peak", "name": t.get("name", ""), "ele": t.get("ele", "")}))
            else:
                marks.append((pt, {"kind": "waterfall", "name": t.get("name", "")}))

        def way(self, wy):
            if wy.tags.get("power") != "line":
                return
            t = dict(wy.tags)
            try:
                g = shape(json.loads(fab.create_linestring(wy)))
            except Exception:  # noqa: BLE001 - incomplete ways at the extract edge
                return
            if inside.intersects(g):
                power.append((g.simplify(0.0003), {"kind": "line", "name": t.get("name", ""), "voltage": t.get("voltage", "")}))

        def area(self, a):
            if a.tags.get("power") != "substation":
                return
            t = dict(a.tags)
            try:
                pt = make_valid(shape(json.loads(fab.create_multipolygon(a)))).representative_point()
            except Exception:  # noqa: BLE001
                return
            if inside.contains(pt):
                power.append((pt, {"kind": "substation", "name": t.get("name", "")}))

    H().apply_file(str(PBF), locations=True)
    _save("power.geojson", power)
    _save("landmarks.geojson", marks)
    print("power:", dict(collections.Counter(p["kind"] for _, p in power)), "| landmarks:", dict(collections.Counter(p["kind"] for _, p in marks)))


def gem() -> None:
    """Coal mines, the mine boundaries GEM has, and coal power plants: Jharkhand's own reader, on Odisha's outline."""
    B.OUT = REPO / "data" / "odisha" / "processed"
    B.OUT.mkdir(parents=True, exist_ok=True)
    shutil.copy(OUT / "state.geojson", B.OUT / "state.geojson")
    B.gem()
    for name in ("coalmines", "coalboundaries", "coalplants"):
        shutil.copy(B.OUT / f"state_{name}.geojson", OUT / f"{name}.geojson")


def density() -> None:
    """Census 2011 population and people per square km of each district, as printed in the Census's Table A-01."""
    import openpyxl

    path = _cached(REPO / "data" / "odisha" / "sources" / "A01.xlsx", A01_URL)
    rows = openpyxl.load_workbook(path, read_only=True).worksheets[0].iter_rows(values_only=True)
    table = {_name(str(r[4]).strip()): r for r in rows if r[0] == "21" and r[3] == "DISTRICT" and r[5] == "Total"}
    fc = json.loads((OUT / "districts.geojson").read_text())
    for f in fc["features"]:
        r = table[f["properties"]["name"]]  # a name the table does not have stops the build
        f["properties"]["pop2011"] = int(r[10])
        f["properties"]["density2011"] = round(float(r[14]), 1)
    (OUT / "districts.geojson").write_text(json.dumps(fc, separators=(",", ":"), ensure_ascii=False))
    print(f"district figures: {len(table)} districts, {sum(f['properties']['pop2011'] for f in fc['features']):,} people (Census 2011 Odisha: 41,974,218)")


def census() -> None:
    """Population and households of every town and village from the Census's own tables (the Primary Census Abstract), as for Jharkhand:
    India-WRIS, where the places come from, has some figures wrong. The 30 district workbooks (catalogue 6561 to 6590 at
    censusindia.gov.in) are read from data/odisha/sources/census_pca/."""
    import census_figures as C

    C.RAW, C.DISTRICTS = REPO / "data" / "odisha" / "sources" / "census_pca", 30
    villages, towns = C.read_abstract()
    doc = json.loads((OUT / "places.geojson").read_text())
    left = dict(towns)
    changed, unmatched, no_record = 0, [], 0
    urban = [f["properties"] for f in doc["features"] if f["properties"]["kind"] != "village"]
    found = {}
    for i, p in enumerate(urban):  # the same people and households, else the same name, one to one
        code = next((c for c, r in left.items() if (r[1], r[2]) == (p.get("pop"), p.get("hh"))), None)
        if code:
            found[i] = left.pop(code)
    for i, p in enumerate(urban):
        if i not in found:
            codes = [c for c, r in left.items() if C._bare(r[0]) == C._bare(p["name"])]
            if len(codes) == 1:
                found[i] = left.pop(codes[0])
    for i, p in enumerate(urban):
        if i not in found:
            unmatched.append((p["name"], p.get("pop")))
            continue
        r = found[i]
        changed += (p.get("pop"), p.get("hh")) != (r[1], r[2])
        p.update({"pop": r[1], "hh": r[2], "sex_ratio": round(1000 * r[4] / r[3]) if r[3] else None})
    for f in doc["features"]:
        p = f["properties"]
        if p["kind"] != "village":
            continue
        r = villages.get(str(p.get("code")).zfill(6))
        if r is None:
            no_record += 1
            continue
        changed += (p.get("pop"), p.get("hh")) != (r[1], r[2])
        p["pop"], p["hh"] = r[1], r[2]
    (OUT / "places.geojson").write_text(json.dumps(doc, separators=(",", ":"), ensure_ascii=False))
    total = sum(f["properties"].get("pop") or 0 for f in doc["features"])
    print(f"places corrected: {changed}; towns not found in the abstract: {unmatched}; villages with no record: {no_record}; "
          f"abstract towns not on the map: {len(left)}; people now {total:,} (Census 2011 Odisha: 41,974,218)")


if __name__ == "__main__":
    for step in sys.argv[1:] or ["wris", "osm", "gem", "density", "census"]:
        {"wris": wris, "osm": osm, "gem": gem, "density": density, "census": census}[step]()
