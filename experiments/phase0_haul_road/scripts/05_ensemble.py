"""Step 5: receptor tables (central case), plausible-range ensemble and sensitivity. Everything uses the rescalable AERMOD unit runs (chi/Q) from step 3.
The ensemble varies EMISSION and CONTROL inputs by rescaling, and the DISPERSION geometry and met year by choosing among separately run AERMOD cases (not rescaling across them).
It samples ASSUMED plausible ranges (ranges below are stated, not calibrated): the output spread is conditional on those ranges and is NOT a confidence interval."""
import numpy as np, pandas as pd
from scipy.stats import spearmanr
from p0lib import CFG, OUT, OUTM, load_era5, year_slice, central_params, emission_series, receptor_list

rng = np.random.default_rng(20261114)
N = 3000
RANGES = {  # name: (low, high, distribution, basis)
    "silt_pct": (2.8, 18.0, "loguniform", "AP-42 13.2.2 Table 13.2.2-1, western surface coal mining, haul road to/from pit: range of site means 2.8-18 % (mean 8.4)"),
    "empty_t": (14.0, 18.0, "uniform", "ASSUMED dump-truck tare for a 20 t payload"),
    "trips": (43.0, 120.0, "uniform", "43 = Nichitpur 2014-15 (868 te/day / 20 te); 94 = 2015-16; 120 = ASSUMED growth above latest documented year"),
    "ef_factor": (0.5, 2.0, "loguniform", "ASSUMED multiplicative departure of the real road from AP-42 Eq 1a (CMPDI's 530 g/VKT is 0.63 x the central Eq 1a value)"),
    "m0": (1.5, 5.0, "uniform", "ASSUMED moisture ratio right after a water pass (control 37-95 % at that instant, AP-42 Fig 13.2.2-2)"),
    "base": (0.05, 0.40, "uniform", "ASSUMED baseline drying rate, 1/h"),
    "rad": (0.2, 1.0, "uniform", "ASSUMED radiation-driven drying, 1/h per kW/m2"),
    "trate": (0.0, 0.5, "uniform", "ASSUMED traffic-driven drying, 1/h per 100 passes/h"),
}
VARIANTS = ["base", "vh3", "vh5", "narrow", "wide"]
YEARS = CFG["met"]["years"]

def draw(n):
    out = {}
    for k, (lo, hi, dist, _) in RANGES.items():
        u = rng.random(n)
        out[k] = np.exp(np.log(lo) + u * (np.log(hi) - np.log(lo))) if dist == "loguniform" else lo + u * (hi - lo)
    return out

s = draw(N)
P = dict(silt=s["silt_pct"], empty_t=s["empty_t"], trips=s["trips"], m0=s["m0"], base=s["base"], rad=s["rad"], trate=s["trate"], ef_factor=s["ef_factor"])
assign_v = rng.integers(0, len(VARIANTS), N); assign_y = rng.integers(0, len(YEARS), N)
names = [r[0] for r in receptor_list()]; R = len(names)
df = load_era5()
ann = {"baseline": np.zeros((N, R)), "intervention": np.zeros((N, R))}
p98 = {"baseline": np.zeros((N, R)), "intervention": np.zeros((N, R))}
emis_t = {"baseline": np.zeros(N), "intervention": np.zeros(N), "none": np.zeros(N)}
for yi, y in enumerate(YEARS):
    d = year_slice(df, y); n_h = len(d); n_d = n_h // 24
    for scen in ("none", "baseline", "intervention"):
        pass
    idx_y = np.where(assign_y == yi)[0]
    sub = {k: v[idx_y] for k, v in P.items()}
    Q = {sc: emission_series(d, sub, sc) for sc in ("none", "baseline", "intervention")}
    for sc in Q: emis_t[sc][idx_y] = Q[sc].sum(axis=1) * 3600 / 1e6
    for vi, vname in enumerate(VARIANTS):
        sel = np.where(assign_v[idx_y] == vi)[0]
        if len(sel) == 0: continue
        unit = np.load(OUTM / f"unit_{vname}_{y}.npz")["conc"].astype(np.float64)      # (hours, receptors), ug/m3 per g/s
        ud = unit.reshape(n_d, 24, R)
        for sc in ("baseline", "intervention"):
            q = Q[sc][sel]
            ann[sc][idx_y[sel]] = (q @ unit) / n_h
            daily = np.einsum("mdh,dhr->mdr", q.reshape(len(sel), n_d, 24), ud) / 24.0
            p98[sc][idx_y[sel]] = np.percentile(daily, 98, axis=1)
diff = ann["baseline"] - ann["intervention"]
frac = diff / ann["baseline"]

# ---- central case (all inputs at their central values, base geometry, primary year)
yc = CFG["met"]["primary_year"]; d = year_slice(df, yc); n_h = len(d); n_d = n_h // 24
pc = central_params(); unit = np.load(OUTM / f"unit_base_{yc}.npz")["conc"].astype(np.float64)
qc = {sc: emission_series(d, pc, sc)[0] for sc in ("none", "baseline", "intervention")}
rows = []
for j, nm in enumerate(names):
    r = dict(receptor=nm, x_m=receptor_list()[j][1], y_m=receptor_list()[j][2])
    for sc in ("none", "baseline", "intervention"):
        c = qc[sc] @ unit[:, j] / n_h
        r[f"annual_mean_{sc}_ugm3"] = c
        dl = (qc[sc].reshape(n_d, 24) * unit[:, j].reshape(n_d, 24)).sum(1) / 24.0
        r[f"daily_p98_{sc}_ugm3"] = np.percentile(dl, 98); r[f"daily_max_{sc}_ugm3"] = dl.max()
    r["annual_diff_ugm3"] = r["annual_mean_baseline_ugm3"] - r["annual_mean_intervention_ugm3"]
    r["annual_reduction_pct"] = 100 * r["annual_diff_ugm3"] / r["annual_mean_baseline_ugm3"] if r["annual_mean_baseline_ugm3"] > 0 else np.nan
    r["daily_p98_diff_ugm3"] = r["daily_p98_baseline_ugm3"] - r["daily_p98_intervention_ugm3"]
    # ensemble spread (5th-95th across the assumed ranges)
    for nmn, arr in (("annual_baseline", ann["baseline"][:, j]), ("annual_intervention", ann["intervention"][:, j]), ("annual_diff", diff[:, j]), ("reduction_frac", frac[:, j] * 100)):
        r[f"ens_{nmn}_p05"], r[f"ens_{nmn}_p50"], r[f"ens_{nmn}_p95"] = np.percentile(arr, [5, 50, 95])
    rows.append(r)
tab = pd.DataFrame(rows); tab.to_csv(OUTM / "receptor_table.csv", index=False)
sel = tab[tab.receptor.str.startswith("R")]
pd.set_option("display.width", 250); pd.set_option("display.float_format", lambda v: f"{v:,.2f}")
print(sel[["receptor", "annual_mean_baseline_ugm3", "annual_mean_intervention_ugm3", "annual_diff_ugm3", "annual_reduction_pct", "ens_annual_diff_p05", "ens_annual_diff_p50", "ens_annual_diff_p95", "ens_reduction_frac_p05", "ens_reduction_frac_p95"]].to_string(index=False))

es = pd.DataFrame({"scenario": ["uncontrolled", "baseline", "intervention"], "central_t_per_yr": [qc[k].sum() * 3600 / 1e6 for k in ("none", "baseline", "intervention")],
                   "ens_p05": [np.percentile(emis_t[k], 5) for k in ("none", "baseline", "intervention")], "ens_p50": [np.percentile(emis_t[k], 50) for k in ("none", "baseline", "intervention")],
                   "ens_p95": [np.percentile(emis_t[k], 95) for k in ("none", "baseline", "intervention")]})
es.to_csv(OUTM / "emission_summary.csv", index=False); print(es.to_string(index=False))
ered = 1 - emis_t["intervention"] / emis_t["baseline"]; print("emission reduction baseline->intervention: p05 %.0f%% p50 %.0f%% p95 %.0f%%" % tuple(100 * np.percentile(ered, [5, 50, 95])))

# ---- sensitivity: Spearman rank correlation of the annual difference at four receptors with each input; categorical inputs via group medians
srows = []
inputs = dict(**{k: s[k] for k in RANGES}, variant_code=assign_v, year_code=assign_y)
for rn in ("R1_N100", "R2_S100", "R4_S400", "R5_E1000"):
    j = names.index(rn)
    for k, v in inputs.items():
        srows.append(dict(receptor=rn, input=k, spearman_annual_diff=spearmanr(v, diff[:, j])[0], spearman_reduction_frac=spearmanr(v, frac[:, j])[0]))
sens = pd.DataFrame(srows); sens.to_csv(OUTM / "sensitivity.csv", index=False)
print(sens[sens.receptor == "R2_S100"].sort_values("spearman_annual_diff", key=abs, ascending=False).to_string(index=False))
gm = pd.DataFrame({"variant": np.array(VARIANTS)[assign_v], "year": np.array(YEARS)[assign_y], "diff_R2": diff[:, names.index("R2_S100")], "base_R2": ann["baseline"][:, names.index("R2_S100")]})
print(gm.groupby("variant")[["base_R2", "diff_R2"]].median().round(1).T.to_string()); print(gm.groupby("year")[["base_R2", "diff_R2"]].median().round(1).T.to_string())
np.savez_compressed(OUTM / "ensemble_arrays.npz", ann_base=ann["baseline"].astype(np.float32), ann_int=ann["intervention"].astype(np.float32), names=np.array(names), **{k: v for k, v in s.items()}, variant=assign_v, year=assign_y)
pd.DataFrame([dict(input=k, low=lo, high=hi, distribution=dist, basis=b) for k, (lo, hi, dist, b) in RANGES.items()]).to_csv(OUTM / "ensemble_input_ranges.csv", index=False)
