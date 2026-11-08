"""Add Census 2011 population and density to the district outlines (districts.geojson), from the district table.

Run:  ingest/.venv/bin/python -I ingest/scripts/jharkhand/district_density.py   (after district_profiles.json is built)

Population: Census of India 2011, Table A-02 (district totals, exact). Area: Survey of India area as given in the Forest Survey of India
State of Forest Report 2023 (the profile's `area_isfr_km2`). Density = population / area, people per km2. District boundaries have not
changed in number since 2011 (24 districts) but a few blocks have moved between districts, so today's density differs from 2011.
Decision 9 Nov 2026: the public population layer is this official district figure; WorldPop (a model, 40 million against 33 million) and
block sums from village points (up to 16% off for some districts) were not used.
"""
import json
from pathlib import Path

PACK = Path(__file__).resolve().parents[3] / "web" / "public" / "city-packs" / "jharkhand"
prof = json.loads((PACK / "district_profiles.json").read_text())["districts"]
fc = json.loads((PACK / "districts.geojson").read_text())
for f in fc["features"]:
    p = f["properties"]
    d = prof[p["name"]]
    p["pop2011"] = int(d["population_2011"])
    p["density2011"] = round(d["population_2011"] / d["area_isfr_km2"], 1)
(PACK / "districts.geojson").write_text(json.dumps(fc, separators=(",", ":"), ensure_ascii=False))
dens = sorted((f["properties"]["density2011"], f["properties"]["name"]) for f in fc["features"])
print("density per km2:", dens[0], "...", dens[-1], "| median", dens[len(dens) // 2][0])
print("state total", f"{sum(f['properties']['pop2011'] for f in fc['features']):,}")
