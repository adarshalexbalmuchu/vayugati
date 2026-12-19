"""Odisha basic layers, step 1: the state, its 30 districts and its blocks, into web/public/city-packs/odisha/.

Run (from the repo root):  python ingest/scripts/states/odisha_boundaries.py

Sources
  Blocks and ground water: Central Ground Water Board, Dynamic Ground Water Resources of India 2025, the block layer of India-WRIS.
  Districts: Datameet's India district map (CC BY 2.5 India), Census of India 2011 extent. Odisha has had the same 30 districts since 1993.

The state outline is the districts merged. The two sources are drawn independently, so the script prints how much of each district
they agree on; nothing is moved to make them match.
"""
from __future__ import annotations

import json
import math
import sys
import urllib.parse
import urllib.request
from pathlib import Path

import shapely
from shapely.geometry import Polygon, mapping, shape
from shapely.ops import unary_union
from shapely.validation import make_valid

REPO = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO / "ingest" / "scripts" / "jharkhand"))
import shp_read  # noqa: E402

OUT = REPO / "web" / "public" / "city-packs" / "odisha"
RAW = REPO / "data" / "odisha" / "sources"
BLOCKS_URL = "https://arc.indiawris.gov.in/server/rest/services/NWIC/GWR2025_CGWB/MapServer/8/query"
DATAMEET_URL = "https://raw.githubusercontent.com/datameet/maps/master/Districts/Census_2011/2011_Dist.{ext}"
AGENT = {"User-Agent": "open-data-client/1.0"}
KM2 = 111.32 * math.cos(math.radians(20.5)) * 110.57  # km2 per square degree at Odisha's latitude

# Datameet's and India-WRIS's spellings -> the names the state uses now
DISTRICT_NAMES = {
    "Anugul": "Angul", "Baleshwar": "Balasore", "Balangir": "Balangir", "Bolangir": "Balangir", "Bauda": "Boudh", "Baudh": "Boudh",
    "Debagarh": "Deogarh", "Jagatsinghapur": "Jagatsinghpur", "Jajapur": "Jajpur", "Kendujhar": "Keonjhar",
    "Khurda": "Khordha",
    "Keonjhar (Kendujhar)": "Keonjhar", "Sonapur": "Subarnapur", "Sonepur": "Subarnapur",
}
CLASSES = {"safe": "Safe", "semi critical": "Semi-Critical", "critical": "Critical", "over exploited": "Over Exploited",
           "salinity": "Saline"}


def _name(n: str) -> str:
    return DISTRICT_NAMES.get(n, n)


def _get(url: str, data: dict | None = None) -> bytes:
    body = urllib.parse.urlencode(data).encode() if data else None
    with urllib.request.urlopen(urllib.request.Request(url, data=body, headers=AGENT), timeout=300) as r:
        return r.read()


def _cached(path: Path, url: str, data: dict | None = None) -> Path:
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(_get(url, data))
    return path


def _round(o):
    if isinstance(o, float):
        return round(o, 5)
    if isinstance(o, (list, tuple)):
        return [_round(x) for x in o]
    return o


def _save(name: str, features: list[tuple[object, dict]]) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    fc = {"type": "FeatureCollection", "features": [
        {"type": "Feature", "properties": p, "geometry": {k: _round(v) for k, v in mapping(g).items()}} for g, p in features]}
    (OUT / name).write_text(json.dumps(fc, separators=(",", ":"), ensure_ascii=False))


def districts() -> dict:
    """District name -> geometry, from the Datameet shapefile (outer rings and the holes inside them)."""
    for ext in ("shp", "shx", "dbf"):
        _cached(RAW / "datameet" / f"2011_Dist.{ext}", DATAMEET_URL.format(ext=ext))
    rows = shp_read.read_dbf(str(RAW / "datameet" / "2011_Dist.dbf"))
    geoms = shp_read.read_shp(str(RAW / "datameet" / "2011_Dist.shp"))
    out = {}
    for row, g in zip(rows, geoms):
        if row["ST_NM"].lower() not in ("odisha", "orissa") or g is None:
            continue
        parts: list = []
        for ring in sorted((Polygon(r) for r in g), key=lambda p: -p.area):
            for i, q in enumerate(parts):
                if q.contains(ring):
                    parts[i] = q.difference(ring)
                    break
            else:
                parts.append(ring)
        out[_name(row["DISTRICT"])] = make_valid(unary_union(parts))
    names = list(out)
    simple = shapely.coverage_simplify([out[n] for n in names], 0.0006)  # about 65 m, shared borders stay shared
    return {n: make_valid(g) for n, g in zip(names, simple)}


def blocks() -> list[tuple[object, dict]]:
    path = _cached(RAW / "wris" / "gwr2025_blocks.geojson", BLOCKS_URL, {
        "where": "state='OD'", "outFields": "block,district,code,class,sgw_dev_pe,na_gwa,agwd_tot", "returnGeometry": "true",
        "outSR": "4326", "maxAllowableOffset": "0.0004", "geometryPrecision": "5", "f": "geojson"})
    out = []
    for f in json.loads(path.read_text())["features"]:
        p, g = f["properties"], make_valid(shape(f["geometry"]))
        cls = CLASSES.get(str(p["class"]).strip().lower(), "Not assessed")
        assessed = cls != "Not assessed"
        num = lambda v: round(float(v), 2) if assessed and v is not None else None  # noqa: E731
        out.append((g, {"name": p["block"].strip(), "district": _name(p["district"].strip()), "code": p["code"], "gw_year": 2025,
                        "gw_class": cls, "gw_stage_pct": num(p["sgw_dev_pe"]), "gw_net_ham": num(p["na_gwa"]),
                        "gw_draft_ham": num(p["agwd_tot"]), "km2": round(g.area * KM2, 1)}))
    return out


def main() -> None:
    d, b = districts(), blocks()
    assert len(d) == 30, sorted(d)
    assert {p["district"] for _, p in b} == set(d), sorted({p["district"] for _, p in b} ^ set(d))
    state = make_valid(unary_union(list(d.values())))
    _save("state.geojson", [(state, {"name": "Odisha"})])
    _save("districts.geojson", [(g, {"name": n, "area_km2": round(g.area * KM2)}) for n, g in sorted(d.items())])
    _save("blocks.geojson", sorted(b, key=lambda x: (x[1]["district"], x[1]["name"])))

    print(f"districts {len(d)}, block units {len(b)}, state {state.area * KM2:,.0f} km2 (official 155,707)")
    by_district = {n: unary_union([g for g, p in b if p["district"] == n]) for n in d}
    agree = {n: d[n].intersection(by_district[n]).area / d[n].union(by_district[n]).area for n in d}
    print("district agreement between the two sources, lowest first:")
    for n in sorted(agree, key=agree.get)[:6]:
        print(f"  {n}: {agree[n]:.0%}  (Datameet {d[n].area * KM2:,.0f} km2, blocks {by_district[n].area * KM2:,.0f} km2)")
    print("block units by ground water class:", {c: sum(p["gw_class"] == c for _, p in b) for c in {p["gw_class"] for _, p in b}})


if __name__ == "__main__":
    main()
