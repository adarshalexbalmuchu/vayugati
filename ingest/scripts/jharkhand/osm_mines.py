"""Mines, quarries and brick yards of Jharkhand from OpenStreetMap, with the mineral where mappers stated it.

Run:  ingest/.venv/bin/python -I ingest/scripts/jharkhand/osm_mines.py        (about 10 minutes: reads the whole eastern-zone extract)

Source: OpenStreetMap contributors (ODbL), Geofabrik eastern-zone extract of 3-5 Nov 2026, ingest/data/osm/eastern-zone-latest.osm.pbf
(download https://download.geofabrik.de/asia/india/eastern-zone-latest.osm.pbf). Volunteer-mapped: incomplete, uneven, mineral often missing.
Kept: any area or point tagged landuse=quarry, industrial=mine/mining/coal_mine/quarry, man_made=mineshaft/adit/mine, historic=mine, a
`resource` tag, or industrial=brickyard, whose centre lies inside the state. Coal storage silos and washeries are left out (not mines).
Output: data/jharkhand/sources/mining/osm_mines.geojson (git-ignored, raw) with name, operator, resource, kind (mine | brickyard), osm_id.
"""
from __future__ import annotations

import json
from pathlib import Path

import osmium
from osmium.geom import GeoJSONFactory
from shapely.geometry import Point, shape
from shapely.prepared import prep
import os

SLUG = os.environ.get("VG_STATE", "jharkhand")  # another state: VG_STATE=odisha

ROOT = Path(__file__).resolve().parents[3]
PBF = ROOT / "ingest" / "data" / "osm" / "eastern-zone-latest.osm.pbf"
STATE = ROOT / "web" / "public" / "city-packs" / SLUG / "state.geojson"
OUT = ROOT / "data" / SLUG / "sources" / "mining" / "osm_mines.geojson"

state = shape(json.load(open(STATE))["features"][0]["geometry"])
pstate = prep(state)
W, S, E, N = state.bounds
fab = GeoJSONFactory()


def classify(t: dict) -> str | None:
    if t.get("man_made") == "silo" or "washery" in (t.get("name") or "").lower():
        return None
    if t.get("industrial") == "brickyard":
        return "brickyard"
    if (t.get("landuse") == "quarry" or t.get("industrial") in ("mine", "mining", "coal_mine", "quarry") or t.get("man_made") in ("mineshaft", "adit", "mine")
            or t.get("historic") == "mine" or "resource" in t):
        return "mine"
    return None


class H(osmium.SimpleHandler):
    def __init__(self) -> None:
        super().__init__()
        self.feats: list[dict] = []

    def _add(self, geom: dict, t: dict, osm_id: int, kind: str, lon: float, lat: float) -> None:
        if not (W <= lon <= E and S <= lat <= N and pstate.contains(Point(lon, lat))):
            return
        self.feats.append({"type": "Feature", "geometry": geom, "properties": {
            "kind": kind, "name": t.get("name", ""), "operator": t.get("operator", ""), "resource": t.get("resource", ""), "osm_id": osm_id}})

    def node(self, nd) -> None:
        t = dict(nd.tags)
        k = classify(t) if t else None
        if k and nd.location.valid():
            self._add(json.loads(fab.create_point(nd)), t, nd.id, k, nd.location.lon, nd.location.lat)

    def area(self, a) -> None:
        t = dict(a.tags)
        k = classify(t) if t else None
        if not k:
            return
        try:
            geom = json.loads(fab.create_multipolygon(a))
            c = shape(geom).representative_point()
        except Exception:
            return
        self._add(geom, t, a.orig_id(), k, c.x, c.y)


def main() -> None:
    h = H()
    h.apply_file(str(PBF), locations=True)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"type": "FeatureCollection", "features": h.feats, "source": "OpenStreetMap contributors (ODbL), Geofabrik eastern zone, Nov 2026"}, separators=(",", ":")))
    from collections import Counter
    print(len(h.feats), "features", dict(Counter(f["properties"]["kind"] for f in h.feats)), dict(Counter(f["properties"]["resource"] for f in h.feats).most_common(12)))


if __name__ == "__main__":
    main()
