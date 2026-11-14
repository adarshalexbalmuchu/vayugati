"""Step 6: diagnostic plots. All figures are for the HYPOTHETICAL road and say so in the title."""
import numpy as np, pandas as pd
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
from p0lib import CFG, OUT, OUTM, load_era5, year_slice, central_params, emission_series, receptor_list, boundary_layer

plt.rcParams.update({"font.size": 9, "axes.spines.top": False, "axes.spines.right": False, "figure.dpi": 130})
C0, C1, C2 = "#1b6ca8", "#d1495b", "#555555"   # baseline, intervention, uncontrolled
TAG = "HYPOTHETICAL road (not a Jharia result)"
df = load_era5(); yc = CFG["met"]["primary_year"]; d = year_slice(df, yc); p = central_params()
q = {s: emission_series(d, p, s)[0] for s in ("none", "baseline", "intervention")}
tab = pd.read_csv(OUTM / "receptor_table.csv"); z = np.load(OUTM / "ensemble_arrays.npz", allow_pickle=True)
names = list(z["names"])

# 1 emissions: mean diurnal cycle and one wet + one dry fortnight
fig, ax = plt.subplots(1, 2, figsize=(10, 3.6), gridspec_kw={"width_ratios": [1, 1.6]})
hr = d["hour_ending"].to_numpy() - 1
for s, c, lab in (("none", C2, "no control"), ("baseline", C0, "baseline: 2 passes/day"), ("intervention", C1, "intervention: 7 passes/day")):
    ax[0].plot(range(24), [q[s][hr == h].mean() for h in range(24)], color=c, label=lab, lw=2)
ax[0].set(xlabel="hour of day (model clock ~IST), start of hour", ylabel="PM10 emission, g/s (whole 1 km piece)", title="Mean daily cycle, " + str(yc)); ax[0].legend(frameon=False, fontsize=8)
i0 = int(np.where(d["date_model"] == pd.Timestamp(yc, 5, 10))[0][0]); sl = slice(i0, i0 + 24 * 14)
t = np.arange(24 * 14) / 24.0
ax[1].plot(t, q["baseline"][sl], color=C0, lw=1, label="baseline"); ax[1].plot(t, q["intervention"][sl], color=C1, lw=1, label="intervention"); ax[1].plot(t, q["none"][sl], color=C2, lw=0.8, ls=":", label="no control")
ax2 = ax[1].twinx(); ax2.bar(t, d["precipitation"].to_numpy()[sl], width=1 / 24, color="#7fb3d5", alpha=0.7); ax2.set_ylabel("ERA5 rain, mm/h", color="#3a7ca5"); ax2.spines["top"].set_visible(False)
ax[1].set(xlabel="days from 10 May " + str(yc), ylabel="g/s", title="Fortnight: watering passes and rain reset the road surface"); ax[1].legend(frameon=False, fontsize=8, loc="upper left")
fig.suptitle(TAG, fontsize=9, color="#a33", y=1.0); fig.tight_layout(); fig.savefig(OUTM / "fig1_emissions.png"); plt.close(fig)

# 2 wind rose of the ERA5 point
fig = plt.figure(figsize=(4.2, 4.2)); ax = fig.add_subplot(111, projection="polar"); ax.set_theta_zero_location("N"); ax.set_theta_direction(-1)
wd = np.radians(d["wind_direction_10m"].to_numpy()); bins = np.linspace(0, 2 * np.pi, 17); h, _ = np.histogram(wd, bins); ax.bar(bins[:-1], h / h.sum() * 100, width=2 * np.pi / 16, align="edge", color="#8c6d46", alpha=0.85)
ax.set_title(f"ERA5 10 m wind direction (from), {yc}\n% of hours; road runs E-W", fontsize=9); fig.tight_layout(); fig.savefig(OUTM / "fig2_windrose.png"); plt.close(fig)

# 3 receptor map of annual means and difference (ring receptors)
ring = tab[tab.receptor.str.startswith("ring")]
fig, ax = plt.subplots(1, 3, figsize=(12, 4), sharex=True, sharey=True)
for a, col, ttl in zip(ax, ("annual_mean_baseline_ugm3", "annual_mean_intervention_ugm3", "annual_diff_ugm3"), ("baseline", "intervention", "baseline minus intervention")):
    sc = a.scatter(ring.x_m, ring.y_m, c=ring[col], s=60, cmap="viridis_r" if col != "annual_diff_ugm3" else "magma_r", norm=matplotlib.colors.LogNorm(vmin=max(ring[col].min(), 0.05), vmax=ring[col].max()))
    for _, r in ring[ring.x_m.abs().le(900) & ring.y_m.abs().le(900) & ((ring.x_m ** 2 + ring.y_m ** 2) >= 150 ** 2)].iterrows(): a.text(r.x_m, r.y_m + 55, f"{r[col]:.1f}", ha="center", fontsize=6)
    a.plot([-500, 500], [0, 0], color="k", lw=3); a.set_title(ttl); a.set_aspect("equal"); a.set_xlim(-1300, 1300); a.set_ylim(-1300, 1300); a.set_xlabel("east, m")
    plt.colorbar(sc, ax=a, shrink=0.7, label="ug/m3 (annual mean, road increment)")
ax[0].set_ylabel("north, m"); fig.suptitle("Modelled road-dust PM10 increment, central case, " + str(yc) + " (log colour scale)   |   " + TAG, fontsize=9); fig.tight_layout(); fig.savefig(OUTM / "fig3_receptor_map.png"); plt.close(fig)

# 4 decay with distance, south and north rays, with ensemble band
fig, ax = plt.subplots(1, 2, figsize=(10, 3.8), sharey=True)
for a, br, side in zip(ax, (180, 0), ("south of road (downwind of the prevailing northerly)", "north of road")):
    dist, bm, im, bl, bh, il, ih = [], [], [], [], [], [], []
    for dd in CFG["receptors"]["ring_distances_m"]:
        j = names.index(f"ring_{dd}m_{br:03d}"); dist.append(dd)
        bm.append(tab.loc[j, "annual_mean_baseline_ugm3"]); im.append(tab.loc[j, "annual_mean_intervention_ugm3"])
        bl.append(np.percentile(z["ann_base"][:, j], 5)); bh.append(np.percentile(z["ann_base"][:, j], 95)); il.append(np.percentile(z["ann_int"][:, j], 5)); ih.append(np.percentile(z["ann_int"][:, j], 95))
    a.fill_between(dist, bl, bh, color=C0, alpha=0.15); a.fill_between(dist, il, ih, color=C1, alpha=0.15)
    a.plot(dist, bm, "o-", color=C0, label="baseline (central; band = 5-95% of assumed ranges)"); a.plot(dist, im, "o-", color=C1, label="intervention")
    a.set(xscale="log", yscale="log", xlabel="distance from road centreline, m", title=side)
ax[0].set_ylabel("annual-mean PM10 from this road, ug/m3"); ax[0].legend(frameon=False, fontsize=7); fig.suptitle(TAG, fontsize=9, color="#a33"); fig.tight_layout(); fig.savefig(OUTM / "fig4_distance_decay.png"); plt.close(fig)

# 5 sensitivity: Spearman bars for the reduction fraction and for the absolute difference at R2_S100
s = pd.read_csv(OUTM / "sensitivity.csv"); s = s[s.receptor == "R2_S100"].set_index("input")
fig, ax = plt.subplots(1, 2, figsize=(10, 3.6), sharey=True); order = s["spearman_annual_diff"].abs().sort_values().index
for a, col, ttl in zip(ax, ("spearman_annual_diff", "spearman_reduction_frac"), ("absolute difference (ug/m3)", "fractional reduction")):
    a.barh(order, s.loc[order, col], color=["#2a9d8f" if v >= 0 else "#e76f51" for v in s.loc[order, col]]); a.axvline(0, color="k", lw=0.6); a.set_title(f"rank correlation with the {ttl}\nat R2 (100 m south)", fontsize=9); a.set_xlim(-1, 1)
fig.suptitle("What drives the answer: " + TAG, fontsize=9, color="#a33"); fig.tight_layout(); fig.savefig(OUTM / "fig5_sensitivity.png"); plt.close(fig)

# 6 histogram of the ensemble difference at R2 and R5 vs the central value
fig, ax = plt.subplots(1, 2, figsize=(9, 3.4))
for a, rn in zip(ax, ("R2_S100", "R5_E1000")):
    j = names.index(rn); diff = z["ann_base"][:, j] - z["ann_int"][:, j]
    a.hist(diff, bins=60, color="#6c757d"); a.axvline(tab.loc[j, "annual_diff_ugm3"], color="k", ls="--", label="central case"); a.set(title=f"{rn}: annual-mean difference across assumed input ranges", xlabel="ug/m3"); a.legend(frameon=False)
fig.suptitle("Spread = result of the assumed ranges, not a confidence interval. " + TAG, fontsize=8, color="#a33"); fig.tight_layout(); fig.savefig(OUTM / "fig6_ensemble_hist.png"); plt.close(fig)
print("figures written")
