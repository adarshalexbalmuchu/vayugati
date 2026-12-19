"""Ground water tested for fluoride and nitrate: one point per sampled well, from the Central Ground Water Board.

Run:  ingest/.venv/bin/python ingest/scripts/jharkhand/water_quality.py [--offline DIR]
Needs pdftotext (poppler). --offline DIR reads yearbook.pdf and national.pdf from DIR instead of downloading.
Output: web/public/city-packs/jharkhand/waterquality.geojson

Source: CGWB, "Ground Water Quality Year Book of Jharkhand" 2024 (Mid-Eastern Region, Patna), Annexure 8: the chemical results of every
sample with its coordinates, before the monsoon and after it. Limits are the permissible limits the book quotes (BIS IS 10500:2012):
fluoride 1.5 mg/L, nitrate 45 mg/L.

Checks that stop the build if they fail:
- the two tables hold 138 and 150 samples, numbered without a gap;
- every row obeys the table's own arithmetic (TDS = 0.65 x conductivity; total hardness from calcium and magnesium), so a column
  shifted in reading the PDF cannot pass;
- every place over a limit before the monsoon in CGWB's separate national report ("Annual Ground Water Quality Report 2025", annexures
  II and III) is in the book's table with the same value, and none is missing from either;
- every point lies in Jharkhand.

Known faults of the book, handled here:
- pre-monsoon sample 99 (Manika) prints its longitude as "84.34.58"; the national report gives the same place as 84.3458, which is used;
- pre-monsoon sample 134 (Urimari, Hazaribagh) prints its latitude as 24.6948, which is in Bihar; the book's own post-monsoon table
  gives the same well as 23.6948, which is used;
- its method paragraph says the pre-monsoon samples were taken in May 2023, while its tables are headed 2024 and match the national
  report's pre-monsoon 2024 values. The year 2024 is used, and no month is shown.
The tables have no arsenic and no iron: nothing here says anything about them.
"""
from __future__ import annotations

import argparse
import json
import math
import re
import subprocess
import sys
from pathlib import Path

from shapely.geometry import Point, shape

sys.path.insert(0, str(Path(__file__).resolve().parent))
from geography import fetch  # noqa: E402  (cgwb.gov.in needs its curl fallback)
import os

SLUG = os.environ.get("VG_STATE", "jharkhand")  # another state: VG_STATE=odisha

ROOT = Path(__file__).resolve().parents[3]
PACK = ROOT / "web" / "public" / "city-packs" / SLUG
RAW = ROOT / "data" / SLUG / "sources" / "cgwb"
OUT = PACK / "waterquality.geojson"
SOURCES = {"yearbook.pdf": "https://cgwb.gov.in/cgwbpnm/download/1874", "national.pdf": "https://cgwb.gov.in/cgwbpnm/download/1743"}

LIMIT_F, LIMIT_NO3 = 1.5, 45.0
EXPECTED = {"pre": 138, "post": 150}
# printed slips in Annexure 8 and what they should read (see above for why)
SLIPS = (("84.34.58", "84.3458"), ("24.6948", "23.6948"))
SAME_WELL_KM = 0.2
ROW = re.compile(r"\s*(\d+)\s+(.*?)\s+(\d{2}(?:\.\d+)?)\s+(\d{2}(?:\.\d+)?)\s+(?:(DW|HP|BW|TW)\s+)?(\d.*)$")
WELLS = {"DW": "Dug well", "HP": "Hand pump", "BW": "Borewell", "TW": "Tube well"}


def parse_tables(text: str) -> dict[str, list[dict]]:
    """The two sample tables of Annexure 8, as {"pre": [...], "post": [...]}."""
    head = re.search(r"(?m)^\s*ANNEXURE 8\s*$", text)
    if head is None:
        raise ValueError("Annexure 8 not found")
    body = text[head.start():]
    for printed, meant in SLIPS:
        if body.count(printed) != 1:
            raise ValueError(f"expected the printed slip {printed} once; the book may have been reissued, check it by hand")
        body = body.replace(printed, meant)
    tables: list[list[dict]] = [[]]
    for line in body.split("\n"):
        m = ROW.match(line)
        if not m:
            continue
        a, b = float(m[3]), float(m[4])
        lat, lon = min(a, b), max(a, b)  # one table prints latitude first, the other longitude
        if not (21 < lat < 26 and 83 < lon < 89):
            continue
        words = [w for w in re.split(r"\s{2,}", m[2].strip()) if w]
        kind = m[5]
        if words and words[-1] in WELLS:
            kind = words.pop()
        name = words[-1]
        tail = re.search(r"\s+(DW|HP|BW|TW)$", name)  # a long name can leave one space before the well type
        if tail:
            name, kind = name[: tail.start()], tail[1]
        values = m[6].split()
        # pH, EC, TH, Ca, Mg, Na, K, CO3, HCO3, Cl, NO3, SO4, F, [PO4], TDS
        if len(values) not in (14, 15):
            raise ValueError(f"sample {m[1]}: {len(values)} values where 14 or 15 are expected")
        v = [float(x) for x in values]
        row = {"n": int(m[1]), "name": name, "well": kind, "lat": lat, "lon": lon,
               "ec": v[1], "th": v[2], "ca": v[3], "mg": v[4], "no3": v[10], "f": v[12], "tds": v[-1]}
        if tables[-1] and row["n"] <= tables[-1][-1]["n"]:
            tables.append([])
        tables[-1].append(row)
    if len(tables) != 2:
        raise ValueError(f"expected two tables, found {len(tables)}")
    return {"pre": tables[0], "post": tables[1]}


def check_rows(tables: dict[str, list[dict]]) -> None:
    for season, rows in tables.items():
        if [r["n"] for r in rows] != list(range(1, EXPECTED[season] + 1)):
            raise ValueError(f"{season}: {len(rows)} samples, expected 1 to {EXPECTED[season]}")
        for r in rows:
            if abs(r["tds"] - 0.65 * r["ec"]) > max(3.0, 0.02 * r["tds"]):
                raise ValueError(f"{season} sample {r['n']}: TDS {r['tds']} does not follow from conductivity {r['ec']}")
            if abs(r["th"] - (2.497 * r["ca"] + 4.118 * r["mg"])) > max(12.0, 0.05 * r["th"]):
                raise ValueError(f"{season} sample {r['n']}: hardness {r['th']} does not follow from calcium and magnesium")


def national_places(text: str) -> dict[str, list[tuple[float, float, float]]]:
    """Jharkhand's rows of the national annexures: (latitude, longitude, value) for fluoride and for nitrate."""
    out: dict[str, list[tuple[float, float, float]]] = {"f": [], "no3": []}
    current = None
    for line in text.split("\n"):
        head = re.match(r"\s*Annexure ([IVX]+):\s*Locations having (\w+)", line)
        if head:
            current = {"Fluoride": "f", "Nitrate": "no3"}.get(head[2])
            continue
        m = re.match(r"\s*\d+\s+Jharkhand\s+.*?\s(\d{2}\.\d+)\s+(\d{2}\.\d+)\s+([\d.]+)\s*$", line)
        if m and current:
            out[current].append((float(m[1]), float(m[2]), float(m[3])))
    return out


def km(a: dict, b: dict) -> float:
    return math.hypot((a["lon"] - b["lon"]) * 101.9, (a["lat"] - b["lat"]) * 111.0)


def check_against_national(pre: list[dict], national: dict[str, list[tuple[float, float, float]]]) -> None:
    for key, limit in (("f", LIMIT_F), ("no3", LIMIT_NO3)):
        ours = [r for r in pre if r[key] > limit]
        theirs = national[key]
        if not theirs:
            raise ValueError(f"no Jharkhand rows read from the national annexure ({key})")
        if len(ours) != len(theirs):
            raise ValueError(f"{key}: the book has {len(ours)} places over the limit, the national report {len(theirs)}")
        for lat, lon, value in theirs:
            if not any(km(r, {"lat": lat, "lon": lon}) < SAME_WELL_KM and abs(r[key] - value) <= 1 for r in ours):
                raise ValueError(f"{key}: {value} at {lat}, {lon} in the national report is not in the book")


def over(values: list[float | None], limit: float) -> bool:
    return any(v is not None and v > limit for v in values)


def wells(tables: dict[str, list[dict]]) -> list[dict]:
    """One entry per well: the post-monsoon sample at the same spot joins the pre-monsoon one."""
    left = list(tables["post"])
    out = []
    for r in tables["pre"]:
        near = min(left, key=lambda s: km(r, s), default=None)
        post = near if near is not None and km(r, near) <= SAME_WELL_KM else None
        if post is not None:
            left.remove(post)
        out.append({"pre": r, "post": post})
    out += [{"pre": None, "post": s} for s in left]
    return out


def feature(well: dict, district: str) -> dict:
    pre, post = well["pre"], well["post"]
    first = pre or post
    props: dict = {"name": first["name"], "district": district}
    kind = (post or {}).get("well") or (pre or {}).get("well")
    if kind:
        props["well"] = WELLS[kind]
    for season, r in (("pre", pre), ("post", post)):
        if r is None:
            continue
        for key in ("f", "no3"):
            props[f"{season}_{key}"] = r[key]
    f_over = over([r and r["f"] for r in (pre, post)], LIMIT_F)
    n_over = over([r and r["no3"] for r in (pre, post)], LIMIT_NO3)
    props["over"] = "both" if f_over and n_over else "fluoride" if f_over else "nitrate" if n_over else "none"
    return {"type": "Feature", "properties": props,
            "geometry": {"type": "Point", "coordinates": [round(first["lon"], 4), round(first["lat"], 4)]}}


def text_of(pdf: Path) -> str:
    return subprocess.run(["pdftotext", "-layout", str(pdf), "-"], capture_output=True, check=True, text=True).stdout


def build(folder: Path) -> dict:
    tables = parse_tables(text_of(folder / "yearbook.pdf"))
    check_rows(tables)
    check_against_national(tables["pre"], national_places(text_of(folder / "national.pdf")))
    districts = [(f["properties"]["name"], shape(f["geometry"]))
                 for f in json.loads((PACK / "districts.geojson").read_text())["features"]]
    features = []
    for well in wells(tables):
        r = well["pre"] or well["post"]
        inside = [name for name, geom in districts if geom.contains(Point(r["lon"], r["lat"]))]
        if not inside:
            raise ValueError(f"{r['name']} at {r['lat']}, {r['lon']} lies outside every district")
        features.append(feature(well, inside[0]))
    return {"type": "FeatureCollection",
            "source": "CGWB, Ground Water Quality Year Book of Jharkhand 2024, Annexure 8",
            "url": SOURCES["yearbook.pdf"], "limits_mg_per_l": {"fluoride": LIMIT_F, "nitrate": LIMIT_NO3},
            "samples": {k: len(v) for k, v in tables.items()}, "features": features}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--offline", type=Path, help="folder holding yearbook.pdf and national.pdf")
    args = parser.parse_args()
    folder = args.offline or RAW
    if args.offline is None:
        RAW.mkdir(parents=True, exist_ok=True)
        for name, url in SOURCES.items():
            (RAW / name).write_bytes(fetch(url))
    data = build(folder)
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")
    counts: dict[str, int] = {}
    for f in data["features"]:
        counts[f["properties"]["over"]] = counts.get(f["properties"]["over"], 0) + 1
    print(f"{len(data['features'])} wells ({data['samples']}), over a limit: {counts}; wrote {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
