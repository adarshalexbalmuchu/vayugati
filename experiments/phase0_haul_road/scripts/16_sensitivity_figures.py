"""Step 16: figures for the sensitivity design (scenario spans, not probabilities)."""
import numpy as np, pandas as pd
import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
from p0lib import OUT
OS = OUT / "sensitivity"; oat = pd.read_csv(OS / "oat.csv"); oat = oat[oat.receptor == "R2_S100"]; g = pd.read_csv(OS / "met_grid_R2.csv"); R = pd.read_csv(OS / "factorial_R2_S100.csv")
plt.rcParams.update({"font.size": 9, "axes.spines.top": False, "axes.spines.right": False, "figure.dpi": 130}); TAG = "HYPOTHETICAL road, scenario spans (not probabilities)"
fig, ax = plt.subplots(1, 3, figsize=(13, 4.2), sharey=True)
for a, col, ttl in zip(ax, ("baseline_vs_ref", "diff_vs_ref", "reduction_pct"), ("baseline concentration / reference", "intervention difference / reference", "fractional reduction, %")):
    for i, (f, sub) in enumerate(oat.groupby("factor", sort=False)):
        v = sub[col].to_numpy(); a.plot([v.min(), v.max()], [i, i], color="#1b6ca8", lw=7, alpha=0.7, solid_capstyle="butt"); a.text(v.max(), i, f"  {f}", va="center", fontsize=7, color="#555")
    a.set_title(ttl, fontsize=9)
    if col != "reduction_pct": a.axvline(1, color="k", lw=0.8); a.set_xscale("log")
    else: a.axvline(oat[(oat.factor == "wind") & (oat.level.astype(str) == "1.0")].reduction_pct.iloc[0], color="k", lw=0.8)
ax[0].set_yticks([]); fig.suptitle("One-at-a-time spans at R2 (100 m south), AERMET-E meteorology 2023. " + TAG, fontsize=9, color="#a33"); fig.tight_layout(); fig.savefig(OS / "fig7_oat_spans.png"); plt.close(fig)
fig, ax = plt.subplots(1, 2, figsize=(9.5, 3.8))
for a, col, ttl in zip(ax, ("base", "diff"), ("baseline annual mean at R2, ug/m3", "intervention difference at R2, ug/m3")):
    M = g.pivot(index="z0", columns="wind", values=col); im = a.imshow(M.values, origin="lower", cmap="viridis_r", aspect="auto")
    a.set_xticks(range(len(M.columns))); a.set_xticklabels(M.columns); a.set_yticks(range(len(M.index))); a.set_yticklabels(M.index); a.set(xlabel="ERA5 wind speed scaling (scenario)", ylabel="roughness length z0, m", title=ttl)
    for i in range(M.shape[0]):
        for j in range(M.shape[1]): a.text(j, i, f"{M.values[i, j]:.0f}", ha="center", va="center", color="w", fontsize=8)
fig.suptitle("Meteorological scenarios with reference emissions. " + TAG, fontsize=9, color="#a33"); fig.tight_layout(); fig.savefig(OS / "fig8_met_grid.png"); plt.close(fig)
fig, ax = plt.subplots(figsize=(6.5, 3.8)); ax.hist(np.log10(R.base), bins=60, color="#6c757d", alpha=0.8, label="baseline"); ax.hist(np.log10(R["diff"]), bins=60, color="#2a9d8f", alpha=0.7, label="difference")
ax.set(xlabel="log10 of annual mean at R2, ug/m3", ylabel="number of design cells (equal weight, NOT probability)", title="Spread over the whole 5,184-cell factorial design"); ax.legend(frameon=False); fig.suptitle(TAG, fontsize=8, color="#a33"); fig.tight_layout(); fig.savefig(OS / "fig9_factorial_spread.png"); plt.close(fig)
print("ok")
