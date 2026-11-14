"""Step 1: fetch hourly ERA5 reanalysis (via the Open-Meteo archive API) for one point, three years. Writes data/era5_hourly_<point>.csv.
ERA5: Hersbach et al. 2020, Copernicus Climate Change Service, CC BY 4.0. Open-Meteo serves the ERA5 values unchanged except for unit conversion.
Times are UTC. The point is the one the prototype used (Dhanbad-Jharia belt); ERA5 is a ~25 km grid, so this is the area's weather, not a mine's.
Run: python scripts/01_fetch_met.py   (needs network; the CSV it writes is committed so later steps do not need it)
"""
import json, sys, urllib.request, urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
cfg = json.loads((ROOT / "config" / "scenario.json").read_text())
lat, lon = cfg["met"]["lat"], cfg["met"]["lon"]
VARS = ["temperature_2m", "relative_humidity_2m", "surface_pressure", "precipitation", "cloud_cover", "shortwave_radiation",
        "wind_speed_10m", "wind_direction_10m", "boundary_layer_height", "sensible_heat_flux"]
rows = {}
for year in cfg["met"]["years"]:
    q = dict(latitude=lat, longitude=lon, start_date=f"{year}-01-01", end_date=f"{year}-12-31", hourly=",".join(VARS),
             wind_speed_unit="ms", timezone="UTC", models="era5")
    url = "https://archive-api.open-meteo.com/v1/archive?" + urllib.parse.urlencode(q)
    with urllib.request.urlopen(url, timeout=120) as r:
        d = json.load(r)
    h = d["hourly"]
    print(year, "grid point used by the API:", d["latitude"], d["longitude"], "elevation", d.get("elevation"), file=sys.stderr)
    for i, t in enumerate(h["time"]):
        rows[t] = [h[v][i] for v in VARS]
out = ROOT / "data" / "era5_hourly.csv"
with out.open("w") as f:
    f.write("time_utc," + ",".join(VARS) + "\n")
    for t in sorted(rows):
        f.write(t + "," + ",".join("" if x is None else repr(x) for x in rows[t]) + "\n")
print("wrote", out, len(rows), "hours")
