"""SUPERSEDED by step 10 section 5 (see docs/PHASE0_AUDIT.md): the signal variability used here was the SD of the within-day baseline-minus-intervention difference, which understates the arm-level variability of an alternate-day comparison, and the noise assumptions were not varied. Kept for the observed-variability table it writes.
Step 7: could a field measurement see the modelled intervention effect? Uses (i) the modelled daily signal at a receptor 100 m downwind (central case) and
(ii) the REAL day-to-day variability of PM10 at nine regulatory monitors in the Dhanbad-Asansol-Durgapur belt (OpenAQ, Oct 2025 - Nov 2026, from ingest/data/history/openaq_belt).
Design assumed: alternate-day randomised crossover (baseline-watering days vs intervention-watering days), measuring the DOWNWIND-minus-UPWIND PM10 difference each day
so regional background cancels to the extent two sites differ only by noise. The between-station daily-difference SD of the monitors below is used as a stand-in for that residual noise
(they are different sites in different land use, so it is probably pessimistic for a purpose-sited pair 100-300 m apart, but it is the only observed number we have).
Instrument error is an ASSUMED fraction of the daily mean, labelled as such. Output: outputs/detectability.csv"""
import json, glob, itertools
import numpy as np, pandas as pd
from scipy.stats import norm
from p0lib import ROOT, CFG, OUT, load_era5, year_slice, central_params, emission_series, receptor_list

# ---- observed variability
series = {}
for f in glob.glob(str(ROOT.parent.parent / "ingest/data/history/openaq_belt/*.json")):
    d = json.load(open(f))
    if d["parameter"] == "pm10" and d["rows"]:
        s = pd.Series({pd.Timestamp(t): v for t, v in d["rows"]}).sort_index()
        s = s[(s >= 0) & (s < 2000)]          # drop impossible values
        series[d["name"].split(" - ")[0]] = s
daily = {k: v.resample("D").agg(lambda x: x.mean() if x.count() >= 18 else np.nan) for k, v in series.items()}
D = pd.DataFrame(daily)
rows = [dict(kind="single station", name=k, n_days=int(D[k].count()), mean_ugm3=D[k].mean(), sd_daily_ugm3=D[k].std(), lag1_autocorr=D[k].autocorr(1)) for k in D]
pair = []
for a, b in itertools.combinations(D.columns, 2):
    x = (D[a] - D[b]).dropna()
    if len(x) > 120: pair.append(dict(kind="pair daily difference", name=f"{a} - {b}", n_days=len(x), mean_ugm3=x.mean(), sd_daily_ugm3=x.std(), lag1_autocorr=x.autocorr(1)))
obs = pd.DataFrame(rows + pair); obs.to_csv(OUT / "observed_pm10_variability.csv", index=False)
sd_single = float(np.median([r["sd_daily_ugm3"] for r in rows])); sd_pair = float(np.median([r["sd_daily_ugm3"] for r in pair])); rho = float(np.median([r["lag1_autocorr"] for r in pair]))
mean_pm10 = float(np.median([r["mean_ugm3"] for r in rows]))
print(f"observed: median single-station SD of daily PM10 = {sd_single:.0f}, median between-station daily-difference SD = {sd_pair:.0f} ug/m3, lag-1 autocorr of differences {rho:.2f}, median mean PM10 {mean_pm10:.0f}")

# ---- modelled signal at 100 m downwind (R2), central case, primary year, by day
df = load_era5(); y = CFG["met"]["primary_year"]; d = year_slice(df, y); n_d = len(d) // 24
unit = np.load(OUT / f"unit_base_{y}.npz")["conc"].astype(float); names = [r[0] for r in receptor_list()]
p = central_params(); res = []
for rn in ("R2_S100", "R4_S400"):
    j = names.index(rn)
    cd = {sc: (emission_series(d, p, sc)[0].reshape(n_d, 24) * unit[:, j].reshape(n_d, 24)).sum(1) / 24 for sc in ("baseline", "intervention")}
    exposed = cd["baseline"] > 5.0                                   # days on which the receptor is actually downwind (>5 ug/m3 from the road in the baseline)
    delta = float(np.mean(cd["baseline"][exposed] - cd["intervention"][exposed])); sd_sig = float(np.std(cd["baseline"][exposed] - cd["intervention"][exposed], ddof=1))
    print(f"{rn}: {exposed.sum()} of {n_d} days exposed (>5 ug/m3 baseline); mean daily difference on exposed days {delta:.1f} ug/m3, SD of that difference {sd_sig:.1f}")
    for instr, frac in (("reference-grade (assumed 10 % of reading)", 0.10), ("low-cost node (assumed 35 % of reading, humidity artefact unquantified)", 0.35)):
        for label, scale in (("central", 1.0), ("low end of assumed ranges (x0.25)", 0.25)):
            dl = delta * scale
            sd_meas = np.sqrt(sd_pair ** 2 + 2 * (frac * (mean_pm10 + dl)) ** 2 + (sd_sig * scale) ** 2)      # residual pair noise + two instruments + variability of the signal itself
            neff = 2 * ((norm.ppf(0.975) + norm.ppf(0.8)) * sd_meas / dl) ** 2                                 # days per arm x2 arms = total, independent days
            inflate = (1 + rho) / (1 - rho) if rho > 0 else 1.0                                                  # serial correlation inflates the needed sample
            res.append(dict(receptor=rn, instrument=instr, effect_size=label, true_effect_ugm3=round(dl, 1), noise_sd_ugm3=round(sd_meas, 1), exposed_days_needed_total=int(np.ceil(neff * inflate)),
                            calendar_days_needed=int(np.ceil(neff * inflate / max(exposed.mean(), 1e-3)))))
out = pd.DataFrame(res); out.to_csv(OUT / "detectability.csv", index=False); pd.set_option("display.width", 220); pd.set_option("display.max_colwidth", 60); print(out.to_string(index=False))
