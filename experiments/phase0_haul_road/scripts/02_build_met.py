"""Step 2: ERA5 -> AERMOD surface (.SFC) and profile (.PFL) files for each year, plus met diagnostics. See docs/SIMULATION_ARCHITECTURE_V2.md section 2 for what this is and is not."""
import pandas as pd
from p0lib import CFG, RUNS, OUT, load_era5, year_slice, boundary_layer, write_met, stability_class

m = CFG["met"]
df_all = load_era5()
(RUNS / "met").mkdir(parents=True, exist_ok=True)
OUT.mkdir(exist_ok=True)
rows = []
for y in m["years"]:
    d = year_slice(df_all, y)
    bl = boundary_layer(d, m["z0_m"], m["albedo"], m["bowen"], m["ref_height_m"])
    write_met(d, bl, y, RUNS / "met" / f"{y}.sfc", RUNS / "met" / f"{y}.pfl", m["z0_m"], m["albedo"], m["bowen"], m["lat"], m["lon"], m["ref_height_m"])
    cls = stability_class(bl["L"].to_numpy(), bl["convective"].to_numpy())
    ws = d["wind_speed_10m"]
    rows.append(dict(year=y, hours=len(d), mean_ws_ms=round(ws.mean(), 2), calm_lt_0p5_pct=round((ws < 0.5).mean() * 100, 1),
                     daytime_convective_pct=round(bl["convective"].mean() * 100, 1), stable_pct=round((cls == "stable").mean() * 100, 1),
                     neutral_pct=round((cls == "neutral").mean() * 100, 1), unstable_pct=round((cls == "unstable").mean() * 100, 1),
                     ustar_median=round(bl["ustar"].median(), 3), H_midday_median_Wm2=round(bl.loc[d["hour_ending"].between(12, 14), "H"].median(), 0),
                     zic_midday_median_m=round(bl.loc[d["hour_ending"].between(12, 14) & bl["convective"], "zic"].median(), 0),
                     rain_hours_ge_0p1mm=int((d["precipitation"] >= 0.1).sum()), annual_rain_mm=round(d["precipitation"].sum(), 0)))
pd.DataFrame(rows).to_csv(OUT / "met_diagnostics.csv", index=False)
print(pd.DataFrame(rows).T.to_string())
