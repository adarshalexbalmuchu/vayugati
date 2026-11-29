"""Each district's land cover shares, counted from ESA WorldCover 2021 at its own 10 m over the district outline the map draws.

Run:  PYTHONPATH=.ee-tools ingest/.venv/bin/python ingest/scripts/jharkhand/ee_landcover_shares.py   (add a file path to reuse a saved count)

Replaces shares counted at about 180 m over an earlier set of outlines, which were out by up to 7 points (found 29 Nov 2026).
The shares are our count of a satellite map, shown as an estimate. Writes data/jharkhand/processed/landcover_districts.json and the
landcover_pct of every copy of district_profiles.json.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
PACK = ROOT / "web" / "public" / "city-packs" / "jharkhand"
DONE = ROOT / "data" / "jharkhand" / "processed"
SOURCE = ("ESA WorldCover 10 m 2021 v200 (European Space Agency, CC BY 4.0); class shares counted by Vayu Gati at 10 m over the "
          "district outline")
CLASSES = {10: "Tree cover", 20: "Shrubland", 30: "Grassland", 40: "Cropland", 50: "Built-up", 60: "Bare / sparse vegetation",
           70: "Snow and ice", 80: "Permanent water", 90: "Herbaceous wetland", 95: "Mangroves", 100: "Moss and lichen"}


def count() -> dict[str, dict[str, float]]:
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import ee_landsat as L  # the project and the saved login

    ee = L.ee
    ee.Initialize(project=L.PROJECT)
    img = ee.ImageCollection("ESA/WorldCover/v200").first().select("Map")
    out = {}
    for f in json.load(open(PACK / "districts.geojson"))["features"]:
        geom = ee.Geometry(f["geometry"], proj="EPSG:4326", geodesic=False)
        hist = img.reduceRegion(ee.Reducer.frequencyHistogram(), geom, 10, maxPixels=1e10, tileScale=4).get("Map").getInfo()
        total = sum(hist.values())
        out[f["properties"]["name"]] = {CLASSES[int(float(k))]: v / total * 100 for k, v in hist.items()}
        print(f["properties"]["name"], flush=True)
    return out


def main() -> None:
    saved = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    counted = json.loads(saved.read_text()) if saved else count()
    # one decimal; a class under 0.05% is not listed
    shares = {name: {c: round(v, 1) for c, v in sorted(d.items(), key=lambda kv: list(CLASSES.values()).index(kv[0])) if v >= 0.05}
              for name, d in counted.items()}
    (DONE / "landcover_districts.json").write_text(json.dumps({"source": SOURCE, "districts": shares}, indent=1) + "\n")
    for path in (PACK / "district_profiles.json", DONE / "district_profiles.json", ROOT / "ingest" / "app" / "jh_pack" / "district_profiles.json"):
        text = path.read_text()
        doc = json.loads(text)
        for name, d in doc["districts"].items():
            d["landcover_pct"] = shares[name]
        doc["sources"]["landcover"] = SOURCE
        path.write_text(json.dumps(doc, indent=1, ensure_ascii=False) + "\n" if "\n" in text.strip()
                        else json.dumps(doc, separators=(",", ":"), ensure_ascii=False))
        print("updated", path.relative_to(ROOT))


if __name__ == "__main__":
    main()
