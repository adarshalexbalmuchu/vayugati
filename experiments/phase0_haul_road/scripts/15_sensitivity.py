"""Step 15: robustness of the hypothetical road-dust result to modelling choices (AERMET-E meteorology, 2023, base source geometry, 1 km hypothetical road).
STRUCTURE (read this before quoting anything):
 * A deterministic factorial design of PHYSICALLY PLAUSIBLE SCENARIOS: 4 wind-speed scalings x 4 roughness lengths (each needs its own AERMET + AERMOD run) x 4 rain rules x 3 post-pass moisture levels x 3 drying-rate multipliers x 3 silt levels x 3 traffic levels.
   Levels are chosen to span what is plausible, NOT to represent probabilities: every cell is equally 'possible', none is more likely. No distribution is assumed, no independence is assumed (all combinations are evaluated, including coherent bad-case and good-case combinations).
 * Wind scaling multiplies the ERA5 10 m wind speed before AERMET; it is a SCENARIO, not a correction. The Ranchi and CMPDI-Dugda comparisons motivate the range (0.35 to 1.3) but do not set a correction for Nichitpur.
Outputs: outputs/sensitivity/*.csv and figures. Unit-run arrays are regenerated, not committed."""
import itertools, shutil, subprocess, importlib.util
import numpy as np, pandas as pd
from p0lib import CFG, RUNS, OUT, AERMOD, aermod_input, read_postfile, receptor_list, load_era5, year_slice, central_params, emission_series
OS = OUT / "sensitivity"; OS.mkdir(exist_ok=True)
spec = importlib.util.spec_from_file_location("a8", "08_aermet.py"); a8 = importlib.util.module_from_spec(spec); spec.loader.exec_module(a8)
y = CFG["met"]["primary_year"]; df = load_era5(); d0 = year_slice(df, y); n = len(d0); names = [r[0] for r in receptor_list()]
WIND = [0.35, 0.7, 1.0, 1.3]; Z0 = [0.03, 0.1, 0.3, 0.5]
RAIN = {"as used (>=0.1 mm/h, ratio 3)": (0.1, 3.0), "(>=1 mm/h, ratio 3)": (1.0, 3.0), "(>=1 mm/h, ratio 2)": (1.0, 2.0), "ignored": (1e9, 3.0)}
M0 = [1.5, 3.0, 5.0]; DRY = [0.5, 1.0, 2.0]; SILT = [2.8, 8.4, 18.0]; TRIPS = [43.0, 94.0, 120.0]
REF = dict(wind=1.0, z0=0.1, rain="as used (>=0.1 mm/h, ratio 3)", m0=3.0, dry=1.0, silt=8.4, trips=94.0)
# ---------- meteorology scenarios: AERMET (ONSITE, ERA5) + AERMOD unit run
unit = {}; valid = {}
for s, z0 in itertools.product(WIND, Z0):
    tag = f"w{s}_z{z0}"; w = RUNS / "aermet" / f"sens_{tag}"; shutil.rmtree(w, ignore_errors=True)
    d = d0.copy(); d["wind_speed_10m"] = d["wind_speed_10m"] * s
    ok, out = a8.pathway_E(y, d, w, z0=z0)
    if not ok: raise SystemExit(out)
    r = RUNS / f"sens_{tag}"; shutil.rmtree(r, ignore_errors=True); r.mkdir(); shutil.copy(w / "met.sfc", r / "met.sfc"); shutil.copy(w / "met.pfl", r / "met.pfl")
    (r / "aermod.inp").write_text(aermod_input(y, "met.sfc", "met.pfl", CFG["road"]["vehicle_height_m"], CFG["road"]["plume_extra_width_m"], "unit", None, "post.plt"))
    subprocess.run([str(AERMOD)], cwd=r, capture_output=True); conc, keys = read_postfile(r / "post.plt", len(names)); assert conc.shape[0] == n, (tag, conc.shape)
    sfc = [l.split() for l in (w / "met.sfc").read_text().splitlines()[1:]]
    valid[(s, z0)] = np.array([(float(f[15]) >= 0.3 and float(f[5]) > -900 and float(f[6]) > 0) for f in sfc]); unit[(s, z0)] = conc
    print(f"wind x{s} z0 {z0}: valid hours {valid[(s, z0)].mean() * 100:.1f} %, R2 annual mean per g/s {conc[:, names.index('R2_S100')].mean():.1f}", flush=True)
common = np.all([v for v in valid.values()], axis=0); print(f"hours valid in all {len(valid)} meteorological scenarios: {common.sum()} of {n} ({100 * common.mean():.1f} %)")
# ---------- emission-side scenarios (rescaling is valid: same geometry and receptors)
p0 = central_params(); recs = [names.index(r) for r in ("R1_N100", "R2_S100", "R4_S400")]
rows = []
for rname, (thr, ratio) in RAIN.items():
    combos = list(itertools.product(M0, DRY, SILT, TRIPS))
    P = dict(silt=np.array([c[2] for c in combos]), empty_t=np.full(len(combos), 16.0), trips=np.array([c[3] for c in combos]), m0=np.array([c[0] for c in combos]),
             base=np.array([0.15 * c[1] for c in combos]), rad=np.array([0.55 * c[1] for c in combos]), trate=np.full(len(combos), 0.10), ef_factor=np.ones(len(combos)))
    Qb = emission_series(d0, P, "baseline", thr, ratio); Qi = emission_series(d0, P, "intervention", thr, ratio)
    for (s, z0), U in unit.items():
        for rj in recs:
            cb = Qb @ U[:, rj] / n; ci = Qi @ U[:, rj] / n; cbc = Qb[:, common] @ U[common, rj] / common.sum(); cic = Qi[:, common] @ U[common, rj] / common.sum()
            for k, (m0, dry, silt, trips) in enumerate(combos):
                rows.append((s, z0, rname, m0, dry, silt, trips, names[rj], cb[k], ci[k], cbc[k], cic[k], Qb[k].sum() * 3.6e-3, Qi[k].sum() * 3.6e-3))
R = pd.DataFrame(rows, columns=["wind", "z0", "rain", "m0", "dry", "silt", "trips", "receptor", "base", "interv", "base_common", "interv_common", "E_base_t", "E_int_t"])
R["diff"] = R.base - R.interv; R["diff_common"] = R.base_common - R.interv_common; R["red_pct"] = 100 * R["diff"] / R.base
R.to_parquet(OS / "factorial.parquet") if False else R.to_csv(OS / "factorial_R2.csv", index=False) if False else None
R2 = R[R.receptor == "R2_S100"].copy(); R2.to_csv(OS / "factorial_R2_S100.csv", index=False)
def sel(df, **kw):
    m = np.ones(len(df), bool)
    for k, v in kw.items(): m &= (df[k] == v).to_numpy()
    return df[m]
# ---------- one-at-a-time around the reference
oat = []
for rec in ("R1_N100", "R2_S100", "R4_S400"):
    Rr = R[R.receptor == rec]; ref = sel(Rr, **REF).iloc[0]
    for fac, levels in (("wind", WIND), ("z0", Z0), ("rain", list(RAIN)), ("m0", M0), ("dry", DRY), ("silt", SILT), ("trips", TRIPS)):
        for lv in levels:
            c = sel(Rr, **{**REF, fac: lv}).iloc[0]
            oat.append(dict(receptor=rec, factor=fac, level=lv, baseline=c.base, intervention=c.interv, difference=c["diff"], reduction_pct=c.red_pct, baseline_vs_ref=c.base / ref.base, diff_vs_ref=c["diff"] / ref["diff"],
                            baseline_common_hours=c.base_common, diff_common_hours=c.diff_common))
OAT = pd.DataFrame(oat); OAT.to_csv(OS / "oat.csv", index=False)
# ---------- envelope over the whole factorial and over sub-designs
env = []
for rec in ("R1_N100", "R2_S100", "R4_S400"):
    Rr = R[R.receptor == rec]; ref = sel(Rr, **REF).iloc[0]
    for label, sub in (("whole factorial", Rr), ("meteorology only (emission inputs at reference)", Rr[(Rr.rain == REF["rain"]) & (Rr.m0 == 3.0) & (Rr.dry == 1.0) & (Rr.silt == 8.4) & (Rr.trips == 94.0)]),
                       ("emission inputs only (meteorology at reference)", Rr[(Rr.wind == 1.0) & (Rr.z0 == 0.1)])):
        for metric in ("base", "interv", "diff", "red_pct"):
            v = sub[metric]; env.append(dict(receptor=rec, design=label, metric=metric, n_cells=len(v), reference=ref[metric], min=v.min(), p10=v.quantile(.1), median=v.median(), p90=v.quantile(.9), max=v.max(), max_over_min=v.max() / v.min() if v.min() > 0 else np.nan))
ENV = pd.DataFrame(env); ENV.to_csv(OS / "envelope.csv", index=False)
# ---------- coherent extremes (not probabilities)
ext = []
for label, kw in (("A. dusty, poorly ventilated, little natural/watered control", dict(wind=0.35, z0=0.03, rain="ignored", m0=1.5, dry=2.0, silt=18.0, trips=120.0)),
                  ("B. damp, well ventilated, rough surface, little traffic", dict(wind=1.3, z0=0.5, rain="as used (>=0.1 mm/h, ratio 3)", m0=5.0, dry=0.5, silt=2.8, trips=43.0)),
                  ("C. reference", REF)):
    for rec in ("R1_N100", "R2_S100", "R4_S400"):
        c = sel(R[R.receptor == rec], **kw).iloc[0]; ext.append(dict(scenario=label, receptor=rec, baseline=c.base, intervention=c.interv, difference=c["diff"], reduction_pct=c.red_pct, emission_baseline_t=c.E_base_t))
EXT = pd.DataFrame(ext); EXT.to_csv(OS / "coherent_extremes.csv", index=False)
# ---------- first-order and pairwise shares of variance (log scale), balanced design: a property of the CHOSEN LEVELS, not of reality
shares = []
FACS = ["wind", "z0", "rain", "m0", "dry", "silt", "trips"]
for rec in ("R1_N100", "R2_S100", "R4_S400"):
    Rr = R[R.receptor == rec]
    for metric in ("base", "diff", "red_pct"):
        v = np.log(Rr[metric].clip(lower=1e-9)) if metric != "red_pct" else Rr[metric]; tot = v.var(ddof=0)
        for f in FACS: shares.append(dict(receptor=rec, metric=metric, term=f, share_pct=100 * v.groupby(Rr[f]).mean().var(ddof=0) / tot))
        for a, b in (("wind", "z0"), ("rain", "m0"), ("m0", "dry"), ("silt", "trips")):
            pair = v.groupby([Rr[a], Rr[b]]).mean().var(ddof=0) / tot; fa = v.groupby(Rr[a]).mean().var(ddof=0) / tot; fb = v.groupby(Rr[b]).mean().var(ddof=0) / tot
            shares.append(dict(receptor=rec, metric=metric, term=f"interaction {a} x {b}", share_pct=100 * (pair - fa - fb)))
SH = pd.DataFrame(shares); SH.to_csv(OS / "variance_shares.csv", index=False)
# ---------- meteorology grid table (reference emissions)
G = sel(R[R.receptor == "R2_S100"], rain=REF["rain"], m0=3.0, dry=1.0, silt=8.4, trips=94.0)[["wind", "z0", "base", "interv", "diff", "base_common", "diff_common"]]
G["valid_hours_pct"] = [100 * valid[(w, z)].mean() for w, z in zip(G.wind, G.z0)]; G.to_csv(OS / "met_grid_R2.csv", index=False)
pd.set_option("display.width", 220)
print("\nMET GRID at R2 (reference emissions)"); print(G.round(1).to_string(index=False))
print("\nOAT at R2"); print(OAT[OAT.receptor == "R2_S100"][["factor", "level", "baseline", "intervention", "difference", "reduction_pct", "baseline_vs_ref", "diff_vs_ref"]].round(2).to_string(index=False))
print("\nENVELOPE"); print(ENV[ENV.metric.isin(["base", "diff", "red_pct"])].round(1).to_string(index=False))
print("\nCOHERENT EXTREMES"); print(EXT.round(1).to_string(index=False))
print("\nSHARES R2"); print(SH[(SH.receptor == "R2_S100")].pivot_table(index="term", columns="metric", values="share_pct").round(1).to_string())
