"""Blocks of Jharkhand with the 2025 ground water assessment and Census 2011 population, written to blocks.geojson.

Run:  ingest/.venv/bin/python -I ingest/scripts/jharkhand/blocks_2025.py

Sources
  Block outlines and ground water: Central Ground Water Board, Dynamic Ground Water Resources of India 2025, "Categorization of
  Blocks/Talukas/Mandals" layer of India-WRIS (arc.indiawris.gov.in .../NWIC/GWR2025_CGWB/MapServer/8), 264 assessment units. Raw copy
  (simplified to about 40 m): data/jharkhand/sources/wris/gwr2025_blocks.geojson. These are the current blocks (the earlier outlines had
  260). Fields kept: category (Safe, Semi-Critical, Critical, Over-exploited), stage of extraction (%), net annual ground water
  availability and total extraction (hectare-metres), and the CGWB unit code. A unit CGWB did not assess is "Not assessed".
  Not here: population by block. Census 2011 village points counted in the 2025 blocks sum to 32.77 million against 32.99 million, but
  district sums differ from the Census by up to 16% (Saraikela-Kharsawan -16%, Purbi Singhbhum +8%) because boundaries moved since 2011, so
  block population would mislead (decision 9 Nov 2026). Population is shown by district, from the Census district table.
Checks printed: units, districts, classes.
"""
from __future__ import annotations

import json
from pathlib import Path

from shapely.geometry import shape
from shapely.strtree import STRtree
from shapely.validation import make_valid

ROOT = Path(__file__).resolve().parents[3]
RAW = ROOT / "data" / "jharkhand" / "sources" / "wris" / "gwr2025_blocks.geojson"
PACK = ROOT / "web" / "public" / "city-packs" / "jharkhand"
CLASSES = {"safe": "Safe", "semi critical": "Semi-Critical", "critical": "Critical", "over exploited": "Over Exploited"}
KM = 110.574 * 102.0  # km2 per square degree around 23.6 N (good to a fraction of a percent at block size)


def title(s: str) -> str:
    return " ".join(w.capitalize() for w in str(s).strip().split())


def main() -> None:
    raw = json.loads(RAW.read_text())["features"]
    districts = [(f["properties"]["name"], shape(f["geometry"])) for f in json.loads((PACK / "districts.geojson").read_text())["features"]]
    dtree = STRtree([g for _, g in districts])
    feats, polys = [], []
    for f in raw:
        p = f["properties"]
        g = make_valid(shape(f["geometry"]))
        rp = g.representative_point()
        idx = dtree.query(rp, predicate="within")
        district = districts[int(idx[0])][0] if len(idx) else None
        cls = CLASSES.get(str(p.get("class") or "").strip().lower(), "Not assessed")
        stage, net, draft = p.get("sgw_dev_pe"), p.get("na_gwa"), p.get("agwd_tot")
        if cls == "Not assessed":
            stage = net = draft = None  # the service sends zeros for a unit CGWB did not assess
        props = {
            "name": title(p["block"]), "district": district, "code": p.get("code"), "gw_year": 2025, "gw_class": cls,
            "gw_stage_pct": round(float(stage), 2) if stage is not None else None,
            "gw_net_ham": round(float(net), 2) if net is not None else None,
            "gw_draft_ham": round(float(draft), 2) if draft is not None else None,
            "km2": round(g.area * KM, 1),
        }
        feats.append({"type": "Feature", "properties": props, "geometry": f["geometry"]})
        polys.append(g)
    keys = [f'{f["properties"]["district"]}|{f["properties"]["name"]}' for f in feats]
    dup = {k for k in keys if keys.count(k) > 1}
    assert not dup, f"block keys (district|name) must be unique: {sorted(dup)[:5]}"
    assert all(f["properties"]["district"] for f in feats), "a block fell outside every district"

    doc = {"type": "FeatureCollection", "features": feats,
           "source": "Blocks and ground water: CGWB Dynamic Ground Water Resources of India 2025 via India-WRIS.",
           "built": __import__("datetime").date.today().isoformat()}
    (PACK / "blocks.geojson").write_text(json.dumps(doc, separators=(",", ":"), ensure_ascii=False))

    print(f"{len(feats)} blocks in {len({f['properties']['district'] for f in feats})} districts; classes "
          f"{dict(__import__('collections').Counter(f['properties']['gw_class'] for f in feats))}")


if __name__ == "__main__":
    main()
