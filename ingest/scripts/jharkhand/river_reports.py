"""PAUSED (9 Nov 2026), not wired into the web app: river reports for the India-WRIS major rivers of Jharkhand, from sources we hold. See docs/JHARKHAND_DATA_ROADMAP.md
("River reports") for why. Known gaps: rivers that run along the state border (North Koel, Chandan, Kanhar, Sone) get a wrong exit and catchment.
Nothing is guessed.

Run (after hydrology.py has built the flow grid): ingest/.venv/bin/python -I ingest/scripts/jharkhand/river_reports.py

What goes in a report, and where each part comes from:
  name, basin, sub-basin   India-WRIS (Central Water Commission): web/public/city-packs/jharkhand/majorrivers.geojson
  length inside Jharkhand  the India-WRIS line, the part inside the state outline
  source                   where the India-WRIS line begins (the end that lies higher), with its height from FABDEM. This is the mapped
                           beginning, not a surveyed spring. If it lies within 3 km of the state border the river comes in from outside
                           and the point is where it enters Jharkhand (`entersFromOutside`).
  course                   the flow path from that point over the terrain (FABDEM 90 m, D8 flow, rivers burned in; see hydrology.py), kept
                           only when it covers the mapped line (at least 85% of the line inside Jharkhand lies within 900 m of the path)
                           and is at least 20 km long; it ends where it first leaves the state outline (a river that runs along the
                           border or crosses it may re-enter later) or at a low point where the flow stops (`end`)
  joins                    the mapped river whose line lies within 400 m of the first cell where this river's path runs into another
                           river's path (derived from the lines and the terrain)
  dams                     National Register of Large Dams (CWC, via India-WRIS) entries listed on the river by the register itself
                           (`listed`) or lying within 1.5 km of the course (`onLine`, the distance is given), with the register's own figures
  catchment                land draining to the last cell of the course, from the flow grid (inside the mapped area)
NOT in a report (no source we hold): how much water flows, what it is used for beyond a dam's listed purpose, what reaches the sea.
Output: web/public/city-packs/jharkhand/river_reports.json
"""
from __future__ import annotations

import datetime as dt
import json
import math
from pathlib import Path

import numpy as np
import rasterio
from shapely.geometry import LineString, MultiLineString, Point, shape
from shapely.ops import substring
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parents[3]
HYDRO = ROOT / "data" / "jharkhand" / "processed" / "hydro"
PACK = ROOT / "web" / "public" / "city-packs" / "jharkhand"

CELL = 0.0008333333333333334
WEST, NORTH = 83.0, 26.0
STEP = {64: (-1, 0), 128: (-1, 1), 1: (0, 1), 2: (1, 1), 4: (1, 0), 8: (1, -1), 16: (0, -1), 32: (-1, -1)}
KX, KY = 102.0, 110.57  # km per degree of longitude and latitude at about 23.6 N
MIN_KM, COVER_PCT, COVER_M, JOIN_M, DAM_M, BORDER_KM = 20, 85, 900, 400, 1500, 3.0


def to_km(lng: float, lat: float) -> tuple[float, float]:
    return lng * KX, lat * KY


def km_geom(g):
    from shapely.ops import transform
    return transform(lambda x, y, z=None: (x * KX, y * KY), g)


def rc(lng: float, lat: float) -> tuple[int, int]:
    return int((NORTH - lat) / CELL), int((lng - WEST) / CELL)


def ll(r: int, c: int) -> tuple[float, float]:
    return WEST + (c + 0.5) * CELL, NORTH - (r + 0.5) * CELL


def compass(dx: float, dy: float) -> str:
    deg = (math.degrees(math.atan2(dx, dy)) + 360) % 360
    return ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"][int((deg + 22.5) // 45) % 8]


def norm(s: str) -> str:
    return " ".join(str(s or "").lower().replace("river", "").replace(".", "").split())


def main() -> None:
    fdir = np.load(HYDRO / "fdir_burn.npy")
    acc = np.load(HYDRO / "acc_burn.npy", mmap_mode="r")
    with rasterio.open(HYDRO / "dem90.tif") as r:
        dem = r.read(1).astype(np.float32)
    h, w = fdir.shape
    state = shape(json.loads((PACK / "state.geojson").read_text())["features"][0]["geometry"])
    state_km = km_geom(state)
    rivers = json.loads((PACK / "majorrivers.geojson").read_text())["features"]
    dams = json.loads((PACK / "dams.geojson").read_text())["features"]
    lines = {f["properties"]["name"]: shape(f["geometry"]) for f in rivers}
    lines_km = {k: km_geom(v) for k, v in lines.items()}
    meta = {f["properties"]["name"]: f["properties"] for f in rivers}

    def trace(r: int, c: int):
        cells = [(r, c)]
        end = "limit"
        for _ in range(30000):
            f = int(fdir[r, c])
            if f not in STEP:
                end = "sink"
                break
            dr, dc = STEP[f]
            r, c = r + dr, c + dc
            if not (0 <= r < h and 0 <= c < w):
                end = "edge"
                break
            cells.append((r, c))
        return cells, end

    courses: dict[str, dict] = {}
    skipped: dict[str, str] = {}
    for name, line in lines.items():
        ends = []
        for part in (list(line.geoms) if line.geom_type == "MultiLineString" else [line]):
            cs = list(part.coords)
            ends += [cs[0], cs[-1]]
        ends = [e for e in ends if state.buffer(0.03).contains(Point(*e))]
        if not ends:
            skipped[name] = "no stretch inside Jharkhand"
            continue
        src = max(ends, key=lambda p: dem[rc(*p)])
        cells, end = trace(*rc(*src))
        # The state outline is crossed by some rivers more than once (the Subarnarekha leaves near Tamar and comes back), so the flow
        # is followed until it stops or leaves the grid, and the course is cut at the last cell inside the state.
        inside_flags = [state.contains(Point(*ll(*c))) for c in cells]
        last_in = max(i for i, f in enumerate(inside_flags) if f) if any(inside_flags) else 0
        if last_in < len(cells) - 1:
            end = "leaves"
        cells = cells[: last_in + 1]
        inside_flags = inside_flags[: last_in + 1]
        xy = [ll(*c) for c in cells]
        pathkm = sum(math.dist(to_km(*xy[i]), to_km(*xy[i + 1])) for i in range(len(xy) - 1))
        path_km = LineString([to_km(*p) for p in xy]) if len(xy) > 1 else None
        inside = lines_km[name].intersection(state_km)
        samples = []
        for part in (list(inside.geoms) if hasattr(inside, "geoms") else [inside]):
            if part.geom_type == "LineString" and part.length > 0:
                samples += [part.interpolate(d) for d in np.arange(0, part.length, 1.0)]  # a point every km of the mapped line
        follow = 100 * float(np.mean([path_km.distance(s) <= COVER_M / 1000 for s in samples])) if path_km is not None and samples else 0
        if pathkm < MIN_KM or follow < COVER_PCT:
            skipped[name] = f"the traced course is {pathkm:.0f} km and covers {follow:.0f}% of the mapped line inside Jharkhand: too little to report"
            continue
        crossings = sum(1 for i in range(1, len(inside_flags)) if inside_flags[i] != inside_flags[i - 1])
        courses[name] = {"src": src, "cells": cells, "xy": xy, "end": end, "pathkm": pathkm, "follow": follow, "crossings": crossings}

    # where each river runs into another
    owner = {n: set(c["cells"]) for n, c in courses.items()}
    joins: dict[str, dict] = {}
    for name, c in courses.items():
        own_line = lines_km[name]
        for i, cell in enumerate(c["cells"][8:], start=8):
            hit = [q for q, s in owner.items() if q != name and cell in s]
            if not hit:
                continue
            p = Point(*to_km(*ll(*cell)))
            cand = sorted((lines_km[q].distance(p), q) for q in hit)
            ahead = c["xy"][i : i + 100]  # the next 9 km or so: does this river's own mapped line carry on along the shared stretch?
            continues = np.mean([own_line.distance(Point(*to_km(*a))) * 1000 <= JOIN_M for a in ahead]) >= 0.3 if ahead else False
            if cand[0][0] * 1000 <= JOIN_M and not continues:
                joins[name] = {"river": cand[0][1], "lng": round(ll(*cell)[0], 4), "lat": round(ll(*cell)[1], 4),
                               "kmFromSource": round(sum(math.dist(to_km(*c["xy"][k]), to_km(*c["xy"][k + 1])) for k in range(i)), 1)}
            break

    out = {}
    dam_pts = [(f, Point(*to_km(*f["geometry"]["coordinates"][:2]))) for f in dams]
    for name, c in courses.items():
        xy = c["xy"]
        km_line = LineString([to_km(*p) for p in xy])
        # coordinates for drawing: simplified to about 90 m
        draw = LineString(xy).simplify(0.0008)
        mapped_in = sum(km_geom(p.intersection(state)).length for p in (lines[name].geoms if lines[name].geom_type == "MultiLineString" else [lines[name]]))
        src = c["src"]
        sdist = state_km.exterior.distance(Point(*to_km(*src))) if state_km.geom_type == "Polygon" else state_km.boundary.distance(Point(*to_km(*src)))
        last = c["cells"][-1]
        back = xy[max(0, len(xy) - 40)]  # about 3 to 4 km before the end
        hd = compass((xy[-1][0] - back[0]) * KX, (xy[-1][1] - back[1]) * KY)
        # dams on the course
        dlist = []
        for f, pt in dam_pts:
            p = f["properties"]
            listed = norm(p.get("river")) == norm(name) and bool(norm(p.get("river")))
            dist_m = km_line.distance(pt) * 1000
            if listed or dist_m <= DAM_M:
                along = km_line.project(pt)
                dlist.append({"name": p.get("name"), "listedRiver": p.get("river") or None, "how": "listed" if listed else "onLine",
                              "kmFromSource": round(along, 1), "distanceM": round(dist_m), "year": p.get("year"), "heightM": p.get("height_m"),
                              "storageMcm": p.get("storage_mcm"), "purpose": p.get("purpose") or None, "owner": p.get("owner") or None,
                              "nrld": p.get("nrld"), "lng": round(f["geometry"]["coordinates"][0], 4), "lat": round(f["geometry"]["coordinates"][1], 4)})
        dlist.sort(key=lambda d: d["kmFromSource"])
        cell_km2 = (CELL * KY) * (CELL * KX)
        out[name] = {
            "basin": meta[name].get("basin"), "subBasin": meta[name].get("sub_basin"),
            "mappedKmInJharkhand": round(mapped_in),
            "source": {"lng": round(src[0], 4), "lat": round(src[1], 4), "elevM": round(float(dem[rc(*src)])),
                       "entersFromOutside": bool(sdist <= BORDER_KM)},
            "crossesBorder": c["crossings"],
            "end": {"how": c["end"], "lng": round(xy[-1][0], 4), "lat": round(xy[-1][1], 4), "elevM": round(float(dem[last])), "heading": hd},
            "catchmentKm2": round(float(acc[last]) * cell_km2),
            "coversMappedLinePct": round(c["follow"]),
            "joins": joins.get(name),
            "tributaries": sorted([q for q, j in joins.items() if j["river"] == name]),
            "dams": dlist,
            "path": [[round(x, 4), round(y, 4)] for x, y in draw.coords],
        }
    doc = {"rivers": out, "skipped": skipped, "built": dt.date.today().isoformat(),
           "sources": "Rivers and basins: India-WRIS (Central Water Commission, Ministry of Jal Shakti). Heights and flow paths: FABDEM (University of Bristol, CC BY-NC-SA 4.0), terrain-based. "
                      "Dams: National Register of Large Dams (CWC), via India-WRIS."}
    (PACK / "river_reports.json").write_text(json.dumps(doc, separators=(",", ":")))
    print(f"{len(out)} river reports; skipped: {skipped}")
    for n, r in out.items():
        j = r["joins"]
        print(f"  {n:13} source {r['source']['elevM']} m {'(enters from outside)' if r['source']['entersFromOutside'] else ''} | mapped {r['mappedKmInJharkhand']} km | end {r['end']['how']} "
              f"{r['end']['heading']} | joins {j['river'] if j else '-'} | tributaries {r['tributaries']} | dams {[d['name'] for d in r['dams']]} | catchment {r['catchmentKm2']} km2")


if __name__ == "__main__":
    main()
