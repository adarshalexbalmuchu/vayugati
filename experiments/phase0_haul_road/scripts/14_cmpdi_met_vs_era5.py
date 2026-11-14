"""Step 14: compare the CMPDI 2016 on-site meteorology (published summary only) with ERA5 for the same dates (1 Jan - 31 Mar 2016) at (a) the approximate Dugda location and (b) the Nichitpur point.
What the CMPDI data are: a seasonal joint frequency table of wind speed class and 16-sector direction, plus text statistics, from a roof-mounted station at the BCCL Dugda Guest House, hourly, 91 days. Hourly records are NOT published,
so matching is by date range and distribution, not by hour. Writes outputs/cmpdi_vs_era5.csv and outputs/cmpdi_vs_era5_directions.csv.  The comparison is a diagnostic; it is NOT used as a correction."""
import json, urllib.request, urllib.parse
import numpy as np, pandas as pd
from p0lib import ROOT, OUT
SECT = ["N","NNE","NE","ENE","E","ESE","SE","SSE","S","SSW","SW","WSW","W","WNW","NW","NNW"]
cm = pd.read_csv(ROOT / "data" / "cmpdi_2016_wind_table.csv").set_index("direction")
CMP = dict(calm=48.40, v_0p6_1p5=37.32, v_1p6_3p5=13.97, v_gt3p5=0.15, mean_ws=0.69, tmax=39.3, tmin=6.2, rh_lo=32.2, rh_hi=65.0, rain_mm=94.5, p_hpa=732.3 * 1.33322)
print("table internal checks: column sums", cm[["v_0p6_1p5", "v_1p6_3p5", "v_gt3p5"]].sum().round(2).to_dict(), "(printed 37.32, 13.97, 0.15); direction totals sum", round(cm.total_printed.sum(), 2), "+ calm 48.40 =", round(cm.total_printed.sum() + 48.40, 2), "; text says calm 'about 45%', table 48.40")
def era5(lat, lon, d0="2016-01-01", d1="2016-03-31"):
    q = dict(latitude=lat, longitude=lon, start_date=d0, end_date=d1, hourly="temperature_2m,relative_humidity_2m,surface_pressure,precipitation,cloud_cover,wind_speed_10m,wind_direction_10m", wind_speed_unit="ms", timezone="UTC", models="era5")
    with urllib.request.urlopen("https://archive-api.open-meteo.com/v1/archive?" + urllib.parse.urlencode(q), timeout=120) as f: j = json.load(f)
    h = pd.DataFrame(j["hourly"]); h["t"] = pd.to_datetime(h["time"]); return h.set_index("t"), (j["latitude"], j["longitude"], j.get("elevation"))
def stats(h):
    ws, wd = h["wind_speed_10m"], h["wind_direction_10m"]; n = len(h)
    sect = (((wd + 11.25) % 360) // 22.5).astype(int)
    freq = pd.Series(0.0, index=SECT)
    for i, nm in enumerate(SECT): freq[nm] = 100 * ((sect == i) & (ws >= 0.5)).sum() / n
    dly = h.resample("D")
    return dict(mean_ws=ws.mean(), calm_lt_0p5=100 * (ws < 0.5).mean(), v_0p6_1p5=100 * ((ws >= 0.5) & (ws <= 1.5)).mean(), v_1p6_3p5=100 * ((ws > 1.5) & (ws <= 3.5)).mean(), v_gt3p5=100 * (ws > 3.5).mean(),
                max_ws=ws.max(), tmax=h["temperature_2m"].max(), tmin=h["temperature_2m"].min(), rh_daily_mean_lo=dly["relative_humidity_2m"].mean().min(), rh_daily_mean_hi=dly["relative_humidity_2m"].mean().max(),
                rain_mm=h["precipitation"].sum(), p_hpa=h["surface_pressure"].mean(), n_hours=n), freq
rows = []; dirs = pd.DataFrame({"CMPDI_2016": cm[["v_0p6_1p5", "v_1p6_3p5", "v_gt3p5"]].sum(axis=1)})
for label, (lat, lon) in {"ERA5 at approx. Dugda (23.756N 86.153E)": (23.756, 86.153), "ERA5 at Nichitpur point (23.800N 86.356E)": (23.800, 86.356)}.items():
    h, grid = era5(lat, lon); s, f = stats(h); s.update(source=label, grid_point=f"{grid[0]:.2f}N {grid[1]:.2f}E, {grid[2]} m"); rows.append(s); dirs[label] = f
h23, _ = era5(23.800, 86.356, "2023-01-01", "2023-03-31"); s, _f = stats(h23); s.update(source="ERA5 Nichitpur point, Jan-Mar 2023 (other year, for interannual context)", grid_point="same"); rows.append(s)
rows.insert(0, dict(source="CMPDI 2016 on-site (published summary)", mean_ws=CMP["mean_ws"], calm_lt_0p5=CMP["calm"], v_0p6_1p5=CMP["v_0p6_1p5"], v_1p6_3p5=CMP["v_1p6_3p5"], v_gt3p5=CMP["v_gt3p5"], max_ws=13.2, tmax=CMP["tmax"], tmin=CMP["tmin"],
                    rh_daily_mean_lo=CMP["rh_lo"], rh_daily_mean_hi=CMP["rh_hi"], rain_mm=CMP["rain_mm"], p_hpa=CMP["p_hpa"], n_hours=2184, grid_point="Dugda Guest House roof, coordinates not published"))
df = pd.DataFrame(rows); pd.set_option("display.width", 250); pd.set_option("display.max_columns", 30)
df.to_csv(OUT / "cmpdi_vs_era5.csv", index=False); dirs.to_csv(OUT / "cmpdi_vs_era5_directions.csv")
print(df.drop(columns=["grid_point"]).round(1).T.to_string())
# direction comparison: share of the NON-calm hours by sector, so the very different calm fractions do not mask the shape
for c in dirs.columns[1:]:
    a = dirs["CMPDI_2016"] / dirs["CMPDI_2016"].sum(); b = dirs[c] / dirs[c].sum()
    print(f"{c}: sector shares of non-calm hours, overlap with CMPDI = {np.minimum(a, b).sum():.2f}; rank corr = {a.corr(b, method='spearman'):.2f}; top 3 sectors CMPDI {list(a.nlargest(3).index)} vs ERA5 {list(b.nlargest(3).index)}")
print("diagnostic only: ratio of CMPDI mean speed to ERA5 mean speed = %.2f (Dugda point)" % (CMP["mean_ws"] / df.iloc[1].mean_ws))
