"""Odisha basic layers, step 2: places, rivers, dams, canals, protected areas, roads and railways, into web/public/city-packs/odisha/.

Run after odisha_boundaries.py and odisha_fetch.py (from the repo root):  python ingest/scripts/states/odisha_layers.py [wris|osm|landcover]
`osm` also needs ingest/data/osm/eastern-zone-latest.osm.pbf (download.geofabrik.de/asia/india/eastern-zone/) and the osmium package.

Figures are copied as published. Left out, as for Jharkhand (scripts/jharkhand/doubtful.py): town area, density and 2001 population.
Left out until checked against the Central Water Commission's register of dams: reservoir storage.
"""
from __future__ import annotations

import collections
import json
import re
import sys
from pathlib import Path

from shapely.geometry import Point, shape
from shapely.ops import unary_union
from shapely.prepared import prep
from shapely.validation import make_valid

sys.path.insert(0, str(Path(__file__).resolve().parent))
from odisha_boundaries import OUT, REPO, _name, _save  # noqa: E402

WRIS = REPO / "data" / "odisha" / "sources" / "wris"
PBF = REPO / "ingest" / "data" / "osm" / "eastern-zone-latest.osm.pbf"
CANAL_TYPE = {1: "Main canal", 2: "Branch canal", 3: "Distributary", 4: "Minor", 5: "Sub-minor", 6: "Sub-sub-minor",
              7: "Power channel", 8: "Feeder", 9: "Approach channel", 10: "Pipe", 11: "Other"}


def _state():
    return make_valid(shape(json.loads((OUT / "state.geojson").read_text())["features"][0]["geometry"]))


def _load(name: str) -> list[dict]:
    return json.loads((WRIS / f"{name}.geojson").read_text())["features"]


def _text(v) -> str:
    s = str(v or "").strip()
    return "" if s.lower() in ("none", "na", "null") else s


def _title(v) -> str:
    s = _text(v)
    return s.title() if s.isupper() else s


def _num(v):
    try:
        return round(float(v), 2) if float(v) > 0 else None
    except (TypeError, ValueError):
        return None


def _lines(g):
    if g.geom_type == "GeometryCollection":
        g = unary_union([x for x in g.geoms if x.geom_type in ("LineString", "MultiLineString")])
    return g if not g.is_empty and g.geom_type in ("LineString", "MultiLineString") else None


def _areas(g):
    if g.geom_type == "GeometryCollection":
        g = unary_union([x for x in g.geoms if x.geom_type in ("Polygon", "MultiPolygon")])
    return g


def wris() -> None:
    state = _state()
    inside = prep(state)

    places = []
    for f in _load("towns"):
        p, g = f["properties"], shape(f["geometry"])
        pop = p.get("town_population_census_2011") or p.get("total_population_of_town")
        places.append((g, {"kind": "city" if p.get("class") == "I" else "town", "name": re.sub(r"\s*\([^)]*\)\s*$", "", _text(p.get("town_name"))),
                           "status": _text(p.get("civic_status_of_town")), "pop": int(pop) if pop else None,
                           "hh": int(p["total_households"]) if p.get("total_households") else None,
                           "sex_ratio": p.get("sex_ratio_census_2011") or None, "district": _name(_text(p.get("district_name")))}))
    towns = len(places)
    for f in _load("villages"):
        p = f["properties"]
        ha = p.get("total_geographical_area__in_hec")
        places.append((shape(f["geometry"]), {"kind": "village", "code": p.get("village_code"), "name": _text(p.get("village_name")),
                                              "pop": p.get("total_population_of_village"), "hh": p.get("total___households"),
                                              "km2": round(ha / 100, 2) if ha else None, "block": _text(p.get("cd_block_name"))}))
    _save("places.geojson", places)
    total = sum(x["pop"] or 0 for _, x in places)
    print(f"places: {towns} towns, {len(places) - towns} villages; population {total:,} (Census 2011 Odisha: 41,974,218)")

    rivers = []
    for f in _load("streams"):
        g = _lines(make_valid(shape(f["geometry"])).intersection(state))
        if g is None:
            continue
        p = f["properties"]
        rivers.append((g, {"name": _text(p.get("rivname")), "basin": _text(p.get("ba_name")), "sub_basin": _text(p.get("sub_basin"))}))
    _save("majorrivers.geojson", rivers)
    print(f"major rivers: {len(rivers)}", sorted({p["name"] for _, p in rivers})[:40])

    basins = []
    for f in _load("subbasins"):
        g = _areas(make_valid(shape(f["geometry"])).intersection(state))
        if not g.is_empty:
            p = f["properties"]
            basins.append((g, {"basin": _text(p.get("ba_name")).replace(" Basin", ""), "sub_basin": _text(p.get("sub_basin"))}))
    _save("basins.geojson", basins)
    print("sub-basins:", len(basins))

    dams = []
    for f in _load("dams"):
        g, p = f.get("geometry"), f["properties"]
        if not g or not inside.contains(Point(*g["coordinates"][:2])):
            continue
        dams.append((Point(*g["coordinates"][:2]), {"kind": "dam", "name": _title(p.get("dm_name")), "river": _title(p.get("rivcode")),
                                                   "year": p.get("dm_cmp_yr") or None, "height_m": _num(p.get("dm_height")),
                                                   "storage_mcm": None, "purpose": _text(p.get("purpose")),
                                                   "owner": _text(p.get("incharge")), "nrld": _text(p.get("nrld_no"))}))
    _save("dams.geojson", dams)
    print("dams:", len(dams))

    parks = []
    for f in _load("national_parks"):
        p = f["properties"]
        if p.get("state") != "OD":
            continue
        parks.append((make_valid(shape(f["geometry"])), {
            "kind": "protected", "name": re.sub(r" (WLS|NP)$", "", _text(p.get("name"))), "category": _text(p.get("type")),
            "tiger_reserve": p.get("sub_type") == "Tiger Reserve",
            "year": int(p["year_of_notification"]) if str(p.get("year_of_notification") or "").isdigit() else None,
            "notified_km2": _num(p.get("reported_area"))}))
    _save("protected.geojson", parks)
    print("protected areas:", len(parks), sorted(p["name"] for _, p in parks))

    canals = []
    for f in _load("canals"):
        if not f.get("geometry"):
            continue
        g = _lines(make_valid(shape(f["geometry"])))
        if g is None or not inside.intersects(g):
            continue
        p = f["properties"]
        canals.append((g, {"name": _title(p.get("canname")), "kind": CANAL_TYPE.get(p.get("can_type"), "Canal"), "project": _title(p.get("prjname"))}))
    _save("canals.geojson", canals)
    print("canal pieces:", len(canals))


def osm() -> None:
    import osmium
    from osmium.geom import GeoJSONFactory

    state = _state()
    inside = prep(state)
    w, s, e, n = state.bounds
    fab = GeoJSONFactory()
    found: dict[str, list] = collections.defaultdict(list)

    class Handler(osmium.SimpleHandler):
        def way(self, wy):
            t = dict(wy.tags)
            road, rail, water = t.get("highway"), t.get("railway"), t.get("waterway")
            if road in ("motorway", "trunk", "primary", "secondary"):
                layer, props = "roads", {"highway": road, "ref": t.get("ref", ""), "name": t.get("name", "")}
            elif rail in ("rail", "narrow_gauge"):
                kind = "siding" if t.get("service") in ("siding", "spur", "yard") else "main"
                layer, props = "railways", {"kind": kind, "name": t.get("name", ""), "usage": t.get("usage", "")}
            elif water in ("river", "canal") and t.get("name"):
                layer, props = "rivers", {"kind": water, "name": t["name"]}
            else:
                return
            try:
                g = json.loads(fab.create_linestring(wy))
            except Exception:  # noqa: BLE001 - incomplete ways at the extract edge
                return
            lon, lat = g["coordinates"][0]
            if w <= lon <= e and s <= lat <= n:
                found[layer].append((g, props))

        def area(self, a):
            t = dict(a.tags)
            if not t.get("name") or not (t.get("natural") == "water" or t.get("landuse") == "reservoir"):
                return
            try:
                g = json.loads(fab.create_multipolygon(a))
            except Exception:  # noqa: BLE001 - broken multipolygons are skipped
                return
            found["water"].append((g, {"kind": "water", "name": t["name"]}))

    Handler().apply_file(str(PBF), locations=True)
    for layer, items in found.items():
        kept = []
        for geo, props in items:
            g = make_valid(shape(geo))
            if g.is_empty or not inside.intersects(g.representative_point()):
                continue
            if layer == "water" and g.area * 111.32 * 110.57 * 0.937 < 0.05:  # km2; very small ponds are left out
                continue
            kept.append((g.simplify(0.0005 if layer == "water" else 0.0003, preserve_topology=True), props))
        _save(f"{layer}.geojson", kept)
        print(f"{layer}: {len(kept)}")


# class value: (label, colour), as in the ESA WorldCover product user manual
LANDCOVER = {10: ("Tree cover", "#006400"), 20: ("Shrubland", "#FFBB22"), 30: ("Grassland", "#FFFF4C"), 40: ("Cropland", "#F096FF"),
             50: ("Built-up", "#FA0000"), 60: ("Bare / sparse vegetation", "#B4B4B4"), 80: ("Permanent water", "#0064C8"),
             90: ("Herbaceous wetland", "#0096A0"), 95: ("Mangroves", "#00CF75")}
WORLDCOVER = "https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{t}_Map.tif"
MAX_PIXELS = 4096  # the widest picture every phone can draw


def landcover() -> None:
    """ESA WorldCover 2021 cut to the state, as a picture for the map (as for Jharkhand, without our own shares by district)."""
    import numpy as np
    import rasterio
    from rasterio.enums import Resampling
    from rasterio.errors import RasterioIOError
    from rasterio.features import geometry_mask
    from rasterio.transform import from_bounds
    from rasterio.warp import reproject, transform_bounds
    from shapely.geometry import mapping
    from shapely.ops import transform

    state = _state()
    w, s, e, n = state.bounds
    mw, ms, me, mn = transform_bounds("EPSG:4326", "EPSG:3857", w, s, e, n)
    res = max(150.0, max(me - mw, mn - ms) / MAX_PIXELS)
    width, height = int((me - mw) / res), int((mn - ms) / res)
    to_grid = from_bounds(mw, ms, me, mn, width, height)
    mosaic = np.zeros((height, width), dtype=np.uint8)
    for lat in (15, 18, 21):
        for lon in (81, 84, 87):
            tile = f"N{lat:02d}E{lon:03d}"
            try:
                with rasterio.open(WORLDCOVER.format(t=tile)) as src:
                    dst = np.zeros((height, width), dtype=np.uint8)
                    reproject(rasterio.band(src, 1), dst, dst_transform=to_grid, dst_crs="EPSG:3857",
                              resampling=Resampling.mode, src_nodata=0, dst_nodata=0)
            except RasterioIOError:
                print("no land in tile", tile)
                continue
            mosaic = np.where(dst > 0, dst, mosaic)
            print("tile", tile, flush=True)

    def to_m(x, y, z=None):  # EPSG:4326 -> EPSG:3857 (spherical Mercator)
        r = 6378137.0
        return (np.radians(x) * r, np.log(np.tan(np.pi / 4 + np.radians(y) / 2)) * r)

    out = geometry_mask([mapping(transform(to_m, state))], (height, width), to_grid)
    rgba = np.zeros((4, height, width), dtype=np.uint8)
    for value, (_, colour) in LANDCOVER.items():
        chosen = (mosaic == value) & ~out
        for i in range(3):
            rgba[i][chosen] = int(colour[1 + 2 * i:3 + 2 * i], 16)
        rgba[3][chosen] = 255
    png = OUT / "landcover_2021.png"
    with rasterio.open(png, "w", driver="PNG", width=width, height=height, count=4, dtype="uint8") as dst:
        dst.write(rgba)
    for extra in OUT.glob("landcover_2021.png.aux.xml"):
        extra.unlink()
    (OUT / "landcover_2021.json").write_text(json.dumps({
        "coordinates": [[w, n], [e, n], [e, s], [w, s]],
        "classes": [{"value": v, "label": label, "color": colour} for v, (label, colour) in LANDCOVER.items()],
        "source": "ESA WorldCover 10 m 2021 v200, European Space Agency (CC BY 4.0)"}, indent=1))
    covered = ((rgba[3] > 0).sum()) / max((~out).sum(), 1)
    print(f"land cover: {width} x {height} px, {res:.0f} m a pixel; {covered:.1%} of the state has a class; {png.stat().st_size // 1024} KB")


if __name__ == "__main__":
    for step in sys.argv[1:] or ["wris", "osm", "landcover"]:
        {"wris": wris, "osm": osm, "landcover": landcover}[step]()
