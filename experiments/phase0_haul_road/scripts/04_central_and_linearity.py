"""Step 4: central-case emissions for three scenarios, and the numerical check that rescaling the unit run reproduces a direct AERMOD run with hourly emissions.
Writes outputs/central_emissions_<year>.csv and outputs/linearity_check.csv."""
import sys
import numpy as np, pandas as pd
from p0lib import CFG, RUNS, OUT, OUTM, load_era5, year_slice, central_params, emission_series, ap42_pm10_g_per_vkt, mean_weight_short_tons, receptor_list, read_postfile
import importlib.util
spec = importlib.util.spec_from_file_location("r3", "03_run_unit.py"); r3 = importlib.util.module_from_spec(spec); spec.loader.exec_module(r3)

df = load_era5(); p = central_params(); y0 = CFG["met"]["primary_year"]
print("AP-42 Eq 1a central PM10 EF: %.0f g/VKT (CMPDI 2017 uses 530 g/VKT)" % ap42_pm10_g_per_vkt(8.4, mean_weight_short_tons(16.0, 20.0)))
for y in CFG["met"]["years"]:
    d = year_slice(df, y)
    q = {s: emission_series(d, p, s)[0] for s in ("none", "baseline", "intervention")}
    out = pd.DataFrame({"hour_ending": d["hour_ending"], "date": d["date_model"].dt.date, **{f"Q_{s}_gps": v for s, v in q.items()}})
    out.to_csv(OUTM / f"central_emissions_{y}.csv", index=False)
    print(y, {s: round(v.sum() * 3600 / 1e6, 2) for s, v in q.items()}, "t/yr (PM10, 364 days)")

# linearity check: AERMOD with HOURLY emissions vs unit run x emission, base geometry, primary year
d = year_slice(df, y0); n_vol = int(np.ceil(CFG["road"]["length_m"] / (CFG["road"]["width_m"] + CFG["road"]["plume_extra_width_m"])))
unit = np.load(OUTM / f"unit_base_{y0}.npz")["conc"].astype(np.float64)
rows = []
for scen in ("baseline", "intervention"):
    q = emission_series(d, p, scen)[0]
    f = RUNS / f"hourly_{scen}_{y0}"
    for v in range(n_vol):
        with open(str(f) + f"_{v+1:03d}.dat", "w") as fh:
            for i in range(len(d)):
                r = d.iloc[i]; dt = r["date_model"]
                fh.write(f"SO HOUREMIS {dt.year % 100:02d} {dt.month:02d} {dt.day:02d} {int(r['hour_ending']):02d} V{v+1:03d} {q[i] / n_vol:.6f} {0.5 * 1.7 * CFG['road']['vehicle_height_m']:.3f} "
                         f"{(CFG['road']['width_m'] + CFG['road']['plume_extra_width_m']) / 2.15:.4f} {1.7 * CFG['road']['vehicle_height_m'] / 2.15:.4f}\n")
    conc, keys, dt_run = r3.run_case(f"hourly_{scen}_{y0}", y0, CFG["road"]["vehicle_height_m"], CFG["road"]["plume_extra_width_m"], mode="hourly", hourly_file=str(f))
    resc = unit * q[:, None]
    names = [r[0] for r in receptor_list()]
    for j, nm in enumerate(names):
        a, b = conc[:, j].mean(), resc[:, j].mean()
        rows.append(dict(scenario=scen, receptor=nm, aermod_hourly_annual_mean=a, rescaled_unit_annual_mean=b, rel_diff=(a - b) / b if b else 0.0,
                         max_abs_hourly_diff=float(np.abs(conc[:, j] - resc[:, j]).max())))
    print(scen, "direct AERMOD run %.0f s; max |hourly diff| over receptors = %.4g ug/m3" % (dt_run, np.abs(conc - resc).max()))
pd.DataFrame(rows).to_csv(OUTM / "linearity_check.csv", index=False)
lc = pd.DataFrame(rows); print("annual-mean rel. diff: max |%.2e|" % lc["rel_diff"].abs().max())
