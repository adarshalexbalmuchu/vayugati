"""Draw coal and iron mines as ground outlines instead of dots, where a mapped outline exists.

    python3 ingest/scripts/jharkhand/mine_outlines.py

Reads files already in web/public/city-packs/jharkhand (run it again after any of them is rebuilt):
  coalmines.geojson, ironmines.geojson   one position per mine (Global Energy Monitor)
  mining.geojson                         traced mine outlines, with the mineral where a source states it (Maus et al. 2022, OpenStreetMap)
  coalboundaries.geojson                 the few coal mine boundaries Global Energy Monitor has
Writes:
  coaloutlines.geojson, ironoutlines.geojson   the outlines of that mineral, each listing the mines placed on or beside it
  coalmines.geojson, ironmines.geojson         each mine gains has_outline: true when it is shown by an outline (the map then draws no marker)
  coalboundaries.geojson                       each boundary lists its mine

Rules: a mine is matched to the nearest outline of its own mineral within NEAR_M metres. Planned (Proposed or Shelved) mines are never matched:
they have no workings yet, and ground nearby belongs to something else. A match says where the tracker puts the mine, not that the mine owns the outline.
Nothing is drawn that no source mapped.
"""
from __future__ import annotations

import json
import math
from pathlib import Path
import os

SLUG = os.environ.get("VG_STATE", "jharkhand")  # another state: VG_STATE=odisha

PACK = Path(__file__).resolve().parents[3] / "web" / "public" / "city-packs" / SLUG
NEAR_M = 250
PLANNED = {"Proposed", "Shelved"}


def read(name: str) -> dict:
    return json.loads((PACK / name).read_text())


def write(name: str, data: dict) -> None:
    (PACK / name).write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))


def inside(pt, ring) -> bool:
    c = False
    for i in range(len(ring)):
        (x1, y1), (x2, y2) = ring[i - 1][:2], ring[i][:2]
        if (y1 > pt[1]) != (y2 > pt[1]) and pt[0] < (x2 - x1) * (pt[1] - y1) / (y2 - y1) + x1:
            c = not c
    return c


def metres(pt, geom) -> float:
    """Distance from a point to a polygon (0 inside it), flat earth scaled at the point's latitude."""
    polys = [geom["coordinates"]] if geom["type"] == "Polygon" else geom["coordinates"]
    kx, ky = 111320 * math.cos(math.radians(pt[1])), 110574
    best = math.inf
    for poly in polys:
        if inside(pt, poly[0]) and not any(inside(pt, hole) for hole in poly[1:]):
            return 0.0
        for ring in poly:
            for a, b in zip(ring, ring[1:]):
                ax, ay = (a[0] - pt[0]) * kx, (a[1] - pt[1]) * ky
                dx, dy = (b[0] - a[0]) * kx, (b[1] - a[1]) * ky
                t = max(0.0, min(1.0, -(ax * dx + ay * dy) / (dx * dx + dy * dy or 1)))
                best = min(best, math.hypot(ax + t * dx, ay + t * dy))
    return best


def match(mines: dict, shapes: list[dict]) -> tuple[dict[int, list[dict]], set[str]]:
    """Which mines sit on or beside which shape: {shape number: [mine details]}, and the ids of the mines matched."""
    on: dict[int, list[dict]] = {}
    matched: set[str] = set()
    for f in mines["features"]:
        p = f["properties"]
        p.pop("has_outline", None)
        if p.get("status") in PLANNED or not shapes:
            continue
        d, i = min((metres(f["geometry"]["coordinates"], s["geometry"]), i) for i, s in enumerate(shapes))
        if d <= NEAR_M:
            on.setdefault(i, []).append(dict(p))
            matched.add(p["id"])
    return on, matched


def main() -> None:
    traced = read("mining.geojson")["features"]
    bounds = read("coalboundaries.geojson")
    for mineral, points, out in (("coal", "coalmines.geojson", "coaloutlines.geojson"), ("iron_ore", "ironmines.geojson", "ironoutlines.geojson")):
        mines = read(points)
        shapes = [s for s in traced if s["properties"].get("mineral") == mineral]
        on, matched = match(mines, shapes)
        if mineral == "coal":
            live = {f["properties"]["id"]: dict(f["properties"]) for f in mines["features"] if f["properties"].get("status") not in PLANNED}
            for b in bounds["features"]:
                mine = live.get(b["properties"]["id"])
                b["properties"]["mines"] = [mine] if mine else []
                if mine:
                    matched.add(mine["id"])
            write("coalboundaries.geojson", bounds)
        for f in mines["features"]:
            if f["properties"]["id"] in matched:
                f["properties"]["has_outline"] = True
        write(points, mines)
        write(out, {"type": "FeatureCollection", "features": [
            {"type": "Feature", "geometry": s["geometry"], "properties": {**s["properties"], "mines": on.get(i, [])}} for i, s in enumerate(shapes)]})
        print(f"{mineral}: {len(shapes)} outlines ({len(on)} with a mine on or beside them); "
              f"{len(matched)} of {len(mines['features'])} mines shown by an outline, {len(mines['features']) - len(matched)} by a marker")


if __name__ == "__main__":
    main()
