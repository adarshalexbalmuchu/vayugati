"""Permanent surface water of Jharkhand in 1990, 2000, 2005, 2010, 2015 and 2021, one picture per year, for the "compare two years" view of surface water.

Run:  PYTHONPATH=.ee-tools ingest/.venv/bin/python ingest/scripts/jharkhand/ee_water.py [year ...]   (no argument builds all; `--force` rebuilds files that exist)
Check against the dams on record afterwards:  ... ee_water.py --check

Source: JRC Global Surface Water v1.4, yearly history (European Commission Joint Research Centre / Copernicus; Pekel et al., Nature 540, 418-422, 2016), 30 m,
read through Google Earth Engine (non-commercial project). Each year classifies a pixel as not water, seasonal water or permanent water, or "no data" where the
satellites did not see it well enough that year. Licences are deferred for the MVP (re-check the JRC terms before a public launch).

What is shown, and what is not. Only PERMANENT water (a reservoir, a lake, a wide river, a mine-pit lake): JRC itself warns that seasonal water in India is easily
overstated (flooded fields, shadows in hills, and years with fewer satellite looks). Where a year has no data, the picture shows that as grey, so a missing
pond is not mistaken for a dry one: the early record is thin (1984 to 1986 have none anywhere, 1990 and 1995 have gaps, from 2000 on the gaps are small).
So the first year offered is 1990. No area figure is made from these pictures.
Drawn about 100 m per pixel: a block counts when any 30 m pixel in it is permanent water, so thin rivers and small tanks stay (this makes water look slightly
wider than it is, the same at both ends of any comparison).

Pieces: the same nine pieces as the Landsat pictures (a 3 x 3 grid over the state, Web Mercator), so the two views share one frame.
Output: web/public/city-packs/jharkhand/water/<piece>_<year>.png and water.json (the manifest the compare view reads).
"""
from __future__ import annotations

import json
import math
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import ee_landsat as L  # noqa: E402  (its BASE pieces, STATE frame, project and login)

ee = L.ee
PACK = L.PACK
OUT = PACK / "water"
YEARS = [1990, 2000, 2005, 2010, 2015, 2021]
BLUE, GREY = "1E5AA8", "BDB8AD"
NOTES = {
    1990: "In 1990 the satellites did not see parts of the state well enough (grey): water there is not known, not absent.",
    2021: "2021 is the last year JRC has published.",
}


def picture(year: int):
    y = ee.ImageCollection("JRC/GSW1_4/YearlyHistory").filter(ee.Filter.eq("year", year)).first().select("waterClass")
    reduce = lambda im: im.reduceResolution(ee.Reducer.max(), bestEffort=True, maxPixels=64).reproject(crs="EPSG:3857", scale=100)  # noqa: E731
    water = reduce(y.eq(3)).selfMask().visualize(palette=[BLUE])
    nodata = reduce(y.eq(0)).selfMask().visualize(palette=[GREY])
    return ee.ImageCollection([nodata, water]).mosaic()


def fetch(year: int, name: str, bbox) -> list[int]:
    mx = lambda lon: lon * 20037508.34 / 180  # noqa: E731
    my = lambda lat: math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) * 6378137  # noqa: E731
    w, s, e, n = bbox
    width, height = round((mx(e) - mx(w)) / 100), round((my(n) - my(s)) / 100)
    target = OUT / f"{name}_{year}.png"
    if target.exists() and "--force" not in sys.argv:
        print(f"{name} {year}: already built, skipped", flush=True)
        return [width, height]
    region = ee.Geometry.Rectangle(bbox)
    for attempt in range(4):
        try:
            url = picture(year).getThumbURL({"region": region, "dimensions": f"{width}x{height}", "format": "png", "crs": "EPSG:3857"})
            data = urllib.request.urlopen(url, timeout=300).read()
            break
        except Exception as ex:  # noqa: BLE001
            print(f"   retry {attempt + 1} for {name} {year}: {str(ex)[:120]}", flush=True)
            time.sleep(5 * (attempt + 1))
    else:
        raise SystemExit(f"could not fetch {name} {year}")
    raw = OUT / f"{name}_{year}.raw.png"
    raw.write_bytes(data)
    # keep the transparency, drop the weight: sips would flatten it, so the PNG is only re-saved when a quantiser is on hand (pngquant), else kept as is
    if subprocess.run(["which", "pngquant"], capture_output=True).returncode == 0:
        subprocess.run(["pngquant", "--force", "--quality=70-95", "--output", str(target), str(raw)], check=False, capture_output=True)
        raw.unlink()
    else:
        raw.rename(target)
    print(f"{name} {year}: {width}x{height}, {target.stat().st_size // 1024} KB", flush=True)
    return [width, height]


def check() -> None:
    """Permanent-water pixels (30 m) within 3 km of each dam on record (National Register of Large Dams), by year: a dam built before a year should have water in it, a later one
    not. One request per year covers every dam (reduceRegions), not one per dam."""
    dams = [f for f in json.loads((PACK / "dams.geojson").read_text())["features"] if f["properties"].get("year")]
    fc = ee.FeatureCollection([ee.Feature(ee.Geometry.Point(f["geometry"]["coordinates"]).buffer(3000), {"i": i}) for i, f in enumerate(dams)])
    col = ee.ImageCollection("JRC/GSW1_4/YearlyHistory")
    table: dict[int, dict[int, int]] = {}
    for y in YEARS:
        im = col.filter(ee.Filter.eq("year", y)).first().select("waterClass").eq(3).rename("w")
        res = im.reduceRegions(fc, ee.Reducer.sum(), 30).getInfo()["features"]
        table[y] = {r["properties"]["i"]: int(r["properties"].get("sum") or 0) for r in res}
        print(f"year {y} done", flush=True)
    for i, f in enumerate(dams):
        p = f["properties"]
        print(f"{p.get('name'):28s} built {p['year']}:  " + "  ".join(f"{y}:{table[y].get(i, 0):6d}" for y in YEARS), flush=True)


def main() -> None:
    ee.Initialize(project=L.PROJECT)
    if "--check" in sys.argv:
        check()
        return
    OUT.mkdir(parents=True, exist_ok=True)
    asked = [int(a) for a in sys.argv[1:] if a.isdigit()]
    years = [y for y in YEARS if y in asked] if asked else YEARS
    sizes: dict[str, list[int]] = {}
    meta_path = PACK / "water.json"
    for year in years:
        for name, bbox in L.BASE.items():
            sizes[name] = fetch(year, name, bbox)
        old = json.loads(meta_path.read_text()) if meta_path.exists() else {}
        done = {p["key"]: p for p in old.get("years", [])}
        done[str(year)] = {"key": str(year), "label": str(year), **({"note": NOTES[year]} if year in NOTES else {})}
        meta = {
            "years": [done[k] for k in sorted(done)],
            "pieces": [{"name": k, "bbox": v, "size": sizes[k], "minzoom": 0} for k, v in L.BASE.items()],
            "ext": "png",
            "source": "JRC Global Surface Water v1.4, yearly history (European Commission Joint Research Centre / Copernicus), permanent water only, about 100 m, via Google Earth Engine",
        }
        meta_path.write_text(json.dumps(meta, indent=1))
    print("done; total", sum(p.stat().st_size for p in OUT.glob("*.png")) // 1024, "KB")


if __name__ == "__main__":
    main()
