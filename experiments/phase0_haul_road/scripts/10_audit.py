"""Step 10: numerical audit of the hypothetical results. Writes outputs/audit_*.csv and prints a summary.
 1 independent recomputation of the emission series (plain loops, written separately from p0lib)
 2 how much of the 'baseline' control comes from the ERA5 rain rule (rain-only, and stricter rain rules)
 3 independent analytic check of the 100 m receptor (Gaussian crosswind line source, Briggs rural neutral sigma-z)
 4 ensemble convergence (size, seed)
 5 statistical power: the calculation in step 7 re-done with the noise terms stated and a corrected treatment of day-to-day signal variability"""
import math, json
import numpy as np, pandas as pd
from scipy.stats import norm
from p0lib import CFG, OUT, OUTM, met_paths, load_era5, year_slice, central_params, emission_series, receptor_list

df = load_era5(); y = CFG["met"]["primary_year"]; d = year_slice(df, y); p = central_params(); n = len(d)
names = [r[0] for r in receptor_list()]; unit = np.load(OUTM / f"unit_base_{y}.npz")["conc"].astype(float)
q = {s: emission_series(d, p, s)[0] for s in ("none", "baseline", "intervention")}

# ---- 1 independent recomputation (scalar loops; AP-42 constants typed again here)
sw = d["shortwave_radiation"].to_numpy() / 1000; rain = d["precipitation"].to_numpy(); hr = (d["hour_ending"].to_numpy() - 1)
w_st = (16 + 10) * 1.10231; ef = 1.5 * (8.4 / 12) ** 0.9 * (w_st / 3) ** 0.45 * 281.9
def ce_pt(m): return 0.0 if m <= 1 else (75 * (m - 1) if m <= 2 else min(75 + 20 / 3 * (m - 2), 95.0))
def independent(passes):
    x = 0.0; tot = np.zeros(n)
    for h in range(n):
        if rain[h] >= 0.1: x = max(x, 2.0)
        if hr[h] in passes: x = max(x, 2.0)
        k = 0.15 + 0.55 * sw[h] + 0.10 * (2 * 94 / 16 if 6 <= hr[h] < 22 else 0) / 100
        ce = sum(ce_pt(1 + x * math.exp(-k * (j + 0.5) / 6)) for j in range(6)) / 6 / 100
        vkt = (2 * 94 / 16) * 1.0 if 6 <= hr[h] < 22 else 0.0
        tot[h] = ef * vkt * (1 - ce) / 3600
        x *= math.exp(-k)
    return tot
rows = []
for sc, pa in (("baseline", {9, 15}), ("intervention", {6, 8, 10, 12, 14, 16, 18})):
    ind = independent(pa); rows.append(dict(check="independent emission recomputation", scenario=sc, p0lib_t_per_yr=q[sc].sum() * 3600 / 1e6, independent_t_per_yr=ind.sum() * 3600 / 1e6, max_abs_hourly_diff_gps=float(np.abs(ind - q[sc]).max())))
vkt_yr = 2 * 94 * 1.0 * 364; rows.append(dict(check="uncontrolled closed form", scenario="none", p0lib_t_per_yr=q["none"].sum() * 3600 / 1e6, independent_t_per_yr=vkt_yr * ef / 1e6, max_abs_hourly_diff_gps=float(np.abs(q["none"] - np.where((hr >= 6) & (hr < 22), 2 * 94 / 16 * ef / 3600, 0)).max())))
print(pd.DataFrame(rows).round(4).to_string(index=False)); pd.DataFrame(rows).to_csv(OUTM / "audit_emissions.csv", index=False)
print("operating profile: traffic on for model-clock hours 06:00-22:00 (hour-ending 7..22), every one of %d days (no rest days or shutdowns assumed)" % (n // 24))

# ---- 2 rain rule
j = names.index("R2_S100"); out2 = []
def run(label, thr, ratio, passes=None):
    qb = emission_series(d, p, "baseline", thr, ratio)[0]; qi = emission_series(d, p, "intervention", thr, ratio)[0]; q0 = q["none"]
    cb, ci = (qb @ unit[:, j]) / n, (qi @ unit[:, j]) / n
    return dict(rain_rule=label, mean_CE_baseline_pct=100 * (1 - qb.sum() / q0.sum()), mean_CE_intervention_pct=100 * (1 - qi.sum() / q0.sum()), baseline_t_yr=qb.sum() * 3.6e-3, intervention_t_yr=qi.sum() * 3.6e-3,
                R2_baseline=cb, R2_intervention=ci, R2_diff=cb - ci)
out2.append(run("as used: rain >= 0.1 mm/h sets moisture ratio 3", 0.1, 3.0))
out2.append(run("rain >= 1 mm/h sets ratio 3", 1.0, 3.0))
out2.append(run("rain >= 1 mm/h sets ratio 2", 1.0, 2.0))
out2.append(run("rain ignored", 1e9, 3.0))
# rain-only: no water passes
qr = emission_series(d, p, "baseline", 0.1, 3.0, passes_override=[])[0]; out2.append(dict(rain_rule="rain 0.1 mm/h, NO water passes", mean_CE_baseline_pct=100 * (1 - qr.sum() / q["none"].sum()), baseline_t_yr=qr.sum() * 3.6e-3, R2_baseline=(qr @ unit[:, j]) / n))
print(pd.DataFrame(out2).round(2).to_string(index=False)); pd.DataFrame(out2).to_csv(OUTM / "audit_rain_rule.csv", index=False)
print("ERA5 hours with rain >= 0.1 mm: %.1f %%, >= 1 mm: %.1f %% (of %d)" % (100 * (rain >= 0.1).mean(), 100 * (rain >= 1).mean(), n))

# ---- 3 analytic check of the receptor 100 m south for a steady northerly, near-neutral hour
wd = d["wind_direction_10m"].to_numpy(); ws = d["wind_speed_10m"].to_numpy()
sfc = [l.split() for l in open(met_paths(y)[0]).read().splitlines()[1:]]
Linv = np.array([1.0 / float(f[11]) if abs(float(f[11])) > 1e-6 else 0 for f in sfc])
m = ((wd >= 350) | (wd <= 10)) & (ws >= 3.0) & (ws <= 5.0) & (np.abs(Linv) < 1 / 200)  # northerly, 3-5 m/s, |L| > 200 m (near neutral)
def sz_briggs_neutral(x): return 0.06 * x / math.sqrt(1 + 0.0015 * x)
szinit = 1.7 * CFG["road"]["vehicle_height_m"] / 2.15
ana = []; mod = []
for h in np.where(m)[0]:
    x = 100.0; sz = math.hypot(sz_briggs_neutral(x), szinit)
    ana.append(math.sqrt(2 / math.pi) * (1.0 / CFG["road"]["length_m"]) / (sz * ws[h]) * 1e6)  # ug/m3 per g/s, ground level, source height ~ 0
    mod.append(unit[h, j])
ana, mod = np.array(ana), np.array(mod)
print(f"analytic line-source check at R2 (100 m south): {m.sum()} near-neutral northerly hours; median analytic {np.median(ana):.1f}, median AERMOD {np.median(mod):.1f} ug/m3 per g/s; ratio AERMOD/analytic median {np.median(mod / ana):.2f}, IQR {np.percentile(mod / ana, 25):.2f}-{np.percentile(mod / ana, 75):.2f}")
pd.DataFrame([dict(hours=int(m.sum()), analytic_median=np.median(ana), aermod_median=np.median(mod), ratio_median=np.median(mod / ana), ratio_p25=np.percentile(mod / ana, 25), ratio_p75=np.percentile(mod / ana, 75))]).to_csv(OUTM / "audit_analytic_check.csv", index=False)

# ---- 4 ensemble convergence: percentiles of R2 annual difference for N = 1000, 3000, 6000 and three seeds (same ranges as step 5, emission inputs only, base geometry, primary year)
rng_defs = pd.read_csv(OUTM / "ensemble_input_ranges.csv").set_index("input")
def ensemble(N, seed):
    rng = np.random.default_rng(seed); s = {}
    for k, r in rng_defs.iterrows():
        u = rng.random(N); s[k] = np.exp(np.log(r.low) + u * (np.log(r.high) - np.log(r.low))) if r.distribution == "loguniform" else r.low + u * (r.high - r.low)
    P = dict(silt=s["silt_pct"], empty_t=s["empty_t"], trips=s["trips"], m0=s["m0"], base=s["base"], rad=s["rad"], trate=s["trate"], ef_factor=s["ef_factor"])
    out = []
    for i in range(0, N, 500):
        sub = {k: v[i:i + 500] for k, v in P.items()}
        b = emission_series(d, sub, "baseline") @ unit[:, j] / n; it = emission_series(d, sub, "intervention") @ unit[:, j] / n; out.append(b - it)
    return np.concatenate(out)
conv = []
for N, seed in ((1000, 1), (3000, 2), (3000, 3), (6000, 4)):
    e = ensemble(N, seed); conv.append(dict(N=N, seed=seed, p05=np.percentile(e, 5), p50=np.percentile(e, 50), p95=np.percentile(e, 95)))
cv = pd.DataFrame(conv); print(cv.round(2).to_string(index=False)); cv.to_csv(OUTM / "audit_ensemble_convergence.csv", index=False)
cen = float((q["baseline"] - q["intervention"]) @ unit[:, j] / n); e6 = ensemble(6000, 5); print("central-case R2 difference %.1f sits at the %.0f th percentile of the ensemble (central values are not medians because several inputs are log-uniform)" % (cen, 100 * (e6 < cen).mean()))

# ---- 5 power: transparent re-derivation
obs = pd.read_csv(OUT / "observed_pm10_variability.csv"); pair = obs[obs.kind == "pair daily difference"]; sd_pair = pair.sd_daily_ugm3.median(); rho = pair.lag1_autocorr.median(); mean_pm = obs[obs.kind == "single station"].mean_ugm3.median()
cb = (q["baseline"].reshape(-1, 24) * unit[:, j].reshape(-1, 24)).sum(1) / 24; ci = (q["intervention"].reshape(-1, 24) * unit[:, j].reshape(-1, 24)).sum(1) / 24
ex = cb > 5; delta = float((cb - ci)[ex].mean()); sd_arm = float(np.std(np.concatenate([cb[ex], ci[ex]]), ddof=1)); sd_diff = float(np.std((cb - ci)[ex], ddof=1))
za, zb = norm.ppf(0.975), norm.ppf(0.80); out5 = []
def n_days(delta_, noise_sd): 
    n_per = 2 * ((za + zb) * noise_sd / delta_) ** 2; return math.ceil(n_per * (1 + rho) / (1 - rho))
for design, sig_arm in (("A. naive alternate-day comparison (met-driven variability of the increment stays in the noise)", sd_arm), ("B. analysis adjusted by the model (residual met-driven noise assumed 30 % of the increment)", 0.3 * float(np.mean(cb[ex])))):
    for instr, frac in (("reference-grade, 10 % reading error (ASSUMED)", 0.10), ("low-cost, 35 % reading error (ASSUMED)", 0.35)):
        for pair_sd_label, psd in (("pair noise = observed between-station SD 23", sd_pair), ("pair noise = half of that (purpose-sited pair, ASSUMED)", sd_pair / 2)):
            for eff_label, scale in (("central effect", 1.0), ("effect x0.5", 0.5), ("effect x0.25", 0.25)):
                dl = delta * scale; noise = math.sqrt(psd ** 2 + 2 * (frac * (mean_pm + dl)) ** 2 + (sig_arm * (1 if design[0] == "A" else 1)) ** 2)
                out5.append(dict(design=design[:2], instrument=instr, pair_noise=pair_sd_label, effect=eff_label, effect_ugm3=round(dl, 1), noise_sd=round(noise, 1), exposed_days_total=n_days(dl, noise)))
pw = pd.DataFrame(out5); pw.to_csv(OUTM / "audit_power.csv", index=False)
print(f"power inputs: delta {delta:.1f}, SD of arm-level daily increment {sd_arm:.1f}, SD of within-day difference {sd_diff:.1f} (step 7 used this one), between-station SD {sd_pair:.1f}, lag-1 rho {rho:.2f}, mean PM10 {mean_pm:.0f}; exposed days {ex.sum()}/{len(ex)}")
print(pw.pivot_table(index=["design", "instrument", "pair_noise"], columns="effect", values="exposed_days_total").to_string())
