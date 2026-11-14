"""Step 9: compare the three meteorological pipelines through AERMOD, and evaluate ERA5 against surface observations.
 custom  my ERA5 -> SFC/PFL conversion (step 2)       E  ERA5 through AERMET ONSITE (step 8)       S  NWS: Ranchi ISHD + Ranchi IGRA through AERMET (step 8)
Writes outputs/met_pipeline_comparison.csv, outputs/era5_vs_ranchi_obs.csv, outputs/met_variable_comparison.csv"""
import shutil, subprocess, gzip, json, urllib.request, urllib.parse
import numpy as np, pandas as pd
from p0lib import CFG, RUNS, OUT, ROOT, AERMOD, aermod_input, read_postfile, receptor_list, load_era5, year_slice, central_params, emission_series

BASE_VH, BASE_EX = CFG["road"]["vehicle_height_m"], CFG["road"]["plume_extra_width_m"]
names = [r[0] for r in receptor_list()]

def aermod_unit(tag, year, sfc, pfl, end_md=(12, 31)):
    d = RUNS / f"cmp_{tag}_{year}"
    if d.exists(): shutil.rmtree(d)
    d.mkdir(parents=True); shutil.copy(sfc, d / "met.sfc"); shutil.copy(pfl, d / "met.pfl")
    (d / "aermod.inp").write_text(aermod_input(year, "met.sfc", "met.pfl", BASE_VH, BASE_EX, "unit", None, "post.plt", end_md=end_md))
    p = subprocess.run([str(AERMOD)], cwd=d, capture_output=True, text=True)
    out = (d / "aermod.out").read_text()
    if "AERMOD Finishes Successfully" not in out: raise SystemExit(out[-1500:])
    calm_missing = [l.strip() for l in out.splitlines() if "Calm Hours Identified" in l or "Missing Hours Identified" in l]
    conc, keys = read_postfile(d / "post.plt", len(names))
    return conc, keys, calm_missing

def keyframe(keys):
    k = pd.Series(keys); return pd.to_datetime(k.astype(str).str.zfill(8), format="%y%m%d%H", errors="coerce")

rows = []; var_rows = []
df = load_era5(); p = central_params()
for y in (2022, 2023):
    d = year_slice(df, y)
    key_custom = pd.to_datetime((d["date_model"].dt.strftime("%y%m%d") + d["hour_ending"].map("{:02d}".format)), format="%y%m%d%H", errors="coerce")
    res = {}
    res["custom"] = aermod_unit("custom", y, RUNS / "met" / f"{y}.sfc", RUNS / "met" / f"{y}.pfl")
    res["E"] = aermod_unit("E", y, RUNS / "met_aermet" / f"E_{y}.sfc", RUNS / "met_aermet" / f"E_{y}.pfl")
    res["S"] = aermod_unit("S", y, RUNS / "met_aermet" / f"S_{y}.sfc", RUNS / "met_aermet" / f"S_{y}.pfl", end_md=(12, 30))
    q = {s: emission_series(d, p, s)[0] for s in ("baseline", "intervention")}
    # per-pathway hourly arrays aligned on the model clock (hour-ending key YYMMDDHH, hour 24 coded as 24)
    def aligned(conc, keys):
        s = pd.DataFrame(conc, index=pd.Index(keys, name="k"))
        return s
    base_idx = {int(k): i for i, k in enumerate((d["date_model"].dt.strftime("%y%m%d").astype(int) * 100 + d["hour_ending"]).tolist())}
    for pathway, (conc, keys, cm) in res.items():
        idx = [base_idx.get(int(k)) for k in keys]; ok = [i is not None for i in idx]
        ii = np.array([i for i in idx if i is not None]); cc = conc[np.array(ok)]
        full = np.full((len(d), conc.shape[1]), np.nan); full[ii] = cc
        res[pathway] = (full, keys, cm)
    common = ~np.isnan(res["S"][0][:, 0]) & ~np.isnan(res["E"][0][:, 0]) & ~np.isnan(res["custom"][0][:, 0])
    # CONSISTENT VALID-HOUR COVERAGE: an hour counts only if every pipeline has boundary-layer parameters and a non-calm wind there (AERMOD returns 0 for calm and missing hours, which would otherwise
    # bias the pipeline with more calm/missing hours low). Masks are read from each SFC file.
    def valid_keys(path):
        ok = {}
        for l in open(path).read().splitlines()[1:]:
            f = l.split(); k = (int(f[0]) % 100) * 1000000 + int(f[1]) * 10000 + int(f[2]) * 100 + int(f[4]); ok[k] = (float(f[15]) >= 0.3 and float(f[5]) > -900 and float(f[6]) > 0)
        return ok
    keys_by_row = (d["date_model"].dt.strftime("%y%m%d").astype(int) * 100 + d["hour_ending"]).to_numpy()
    vm = {pw: np.array([valid_keys(pth).get(int(k), False) for k in keys_by_row]) for pw, pth in (("custom", RUNS / "met" / f"{y}.sfc"), ("E", RUNS / "met_aermet" / f"E_{y}.sfc"), ("S", RUNS / "met_aermet" / f"S_{y}.sfc"))}
    allvalid = vm["custom"] & vm["E"] & vm["S"] & common
    for pathway in ("custom", "E", "S"):
        full = res[pathway][0]
        for rn in ("R1_N100", "R2_S100", "R4_S400", "R5_E1000"):
            j = names.index(rn)
            for scen in ("baseline", "intervention"):
                a_all = np.nansum(full[:, j] * q[scen]) / len(d)                               # missing hours contribute zero
                a_com = np.mean(full[common, j] * q[scen][common])                              # hours with output in all three pipelines (S calm/missing hours still included as zeros)
                a_val = np.mean(full[allvalid, j] * q[scen][allvalid])                          # hours genuinely valid (non-calm, boundary layer known) in all three: the consistent comparison
                rows.append(dict(year=y, pathway=pathway, receptor=rn, scenario=scen, hours_with_output=int((~np.isnan(full[:, j])).sum()), hours_common=int(common.sum()), hours_valid_all=int(allvalid.sum()), valid_E=int(vm['E'].sum()), valid_S=int(vm['S'].sum()), valid_custom=int(vm['custom'].sum()), mean_consistent_valid_hours=a_val,
                                 annual_mean_all_hours=a_all, mean_common_hours=a_com))
    # meteorology differences custom vs E (identical ERA5 inputs): friction velocity, L, H, mixing height, wind
    def read_sfc(path):
        out = []
        for l in open(path).read().splitlines()[1:]:
            f = l.split()
            out.append((int(f[0]) % 100 * 1000000 + int(f[1]) * 10000 + int(f[2]) * 100 + int(f[4]), float(f[5]), float(f[6]), float(f[7]), float(f[9]), float(f[10]), float(f[11]), float(f[15])))
        return pd.DataFrame(out, columns=["k", "H", "ustar", "wstar", "zic", "zim", "L", "ws"]).set_index("k")
    c = read_sfc(RUNS / "met" / f"{y}.sfc"); e = read_sfc(RUNS / "met_aermet" / f"E_{y}.sfc"); both = c.join(e, lsuffix="_c", rsuffix="_E", how="inner")
    both = both[(both["H_E"] > -900) & (both["ustar_E"] > 0)]
    for v in ("H", "ustar", "L", "zic", "zim"):
        a, b = both[v + "_c"], both[v + "_E"]
        m = (a > -900) & (b > -900) & (np.abs(a) < 9e4) & (np.abs(b) < 9e4)
        var_rows.append(dict(year=y, variable=v, n=int(m.sum()), median_custom=a[m].median(), median_AERMET_E=b[m].median(), median_abs_diff=(a[m] - b[m]).abs().median(), spearman=a[m].corr(b[m], method="spearman")))
pd.DataFrame(rows).to_csv(OUT / "met_pipeline_comparison.csv", index=False); pd.DataFrame(var_rows).to_csv(OUT / "met_variable_comparison.csv", index=False)
t = pd.DataFrame(rows); pd.set_option("display.width", 200)
piv = t[t.scenario == "baseline"].pivot_table(index=["year", "receptor"], columns="pathway", values="mean_consistent_valid_hours")
piv["E/custom"] = piv["E"] / piv["custom"]; piv["S/custom"] = piv["S"] / piv["custom"]; print(piv.round(2).to_string())
print(t[(t.scenario == "baseline") & (t.receptor == "R2_S100")][["year", "pathway", "hours_with_output", "hours_common", "annual_mean_all_hours", "mean_common_hours"]].round(2).to_string(index=False))
print(pd.DataFrame(var_rows).round(2).to_string(index=False))

# ---- ERA5 vs surface observations at Ranchi (not at the road: a general skill check of ERA5 winds, and of the NWS file)
r = []
for y in (2022, 2023):
    q = dict(latitude=23.314, longitude=85.322, start_date=f"{y}-01-01", end_date=f"{y}-12-31", hourly="temperature_2m,wind_speed_10m,wind_direction_10m", wind_speed_unit="ms", timezone="UTC", models="era5")
    with urllib.request.urlopen("https://archive-api.open-meteo.com/v1/archive?" + urllib.parse.urlencode(q), timeout=120) as f: h = json.load(f)["hourly"]
    era = pd.DataFrame(h); era["t"] = pd.to_datetime(era["time"]); era = era.set_index("t")
    obs = []
    for l in gzip.open(ROOT / "data" / "nws" / f"427010-{y}.gz", "rt"):
        try:
            t = pd.Timestamp(l[15:23] + l[23:27]).round("h"); wd = int(l[60:63]); ws = int(l[65:69]) / 10.0; tm = int(l[87:92]) / 10.0
            if l[63] in "01459" and l[69] in "01459" and wd != 999 and ws < 90 and l[27] == "4" or True:
                obs.append((t, wd if wd <= 360 else np.nan, ws if ws < 90 else np.nan, tm if abs(tm) < 90 else np.nan))
        except ValueError: pass
    o = pd.DataFrame(obs, columns=["t", "wd", "ws", "T"]).groupby("t").first()
    m = era.join(o, how="inner").dropna(subset=["ws", "wind_speed_10m"])
    dd = ((m["wind_direction_10m"] - m["wd"] + 180) % 360 - 180)[(m["ws"] > 1.5) & m["wd"].notna() & (m["wd"] > 0)]
    r.append(dict(year=y, n_hours=len(m), obs_mean_ws=m["ws"].mean(), era5_mean_ws=m["wind_speed_10m"].mean(), ws_bias=(m["wind_speed_10m"] - m["ws"]).mean(), ws_rmse=np.sqrt(((m["wind_speed_10m"] - m["ws"]) ** 2).mean()),
                  ws_corr=m["ws"].corr(m["wind_speed_10m"]), dir_n=len(dd), dir_median_abs_error_deg=dd.abs().median(), dir_within_30deg_pct=(dd.abs() <= 30).mean() * 100,
                  T_bias=(m["temperature_2m"] - m["T"]).mean(), T_rmse=np.sqrt(((m["temperature_2m"] - m["T"]) ** 2).mean()), obs_calm_lt_0p5_pct=(m["ws"] < 0.5).mean() * 100))
pd.DataFrame(r).to_csv(OUT / "era5_vs_ranchi_obs.csv", index=False); print(pd.DataFrame(r).round(2).T.to_string())
