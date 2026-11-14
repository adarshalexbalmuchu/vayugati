"""Reproduce the published examples and compare Chaulya's SPM road emission with AP-42 13.2.2 (Eq 1a, PM-30 = TSP and PM-10) on the only consistent basis available: total suspended particulate, per vehicle-km.
Writes outputs/chaulya_reproduction.csv, outputs/chaulya_source_term_reconstruction.csv and outputs/chaulya_vs_ap42.csv. Nothing here feeds the Phase 0 simulation."""
from pathlib import Path
import pandas as pd
import numpy as np
from chaulya2002 import haul_road_gsm, transport_road_gsm, gsm_to_g_per_vkt, source_term_from_concentration
import warnings; warnings.simplefilter("ignore")
D = Path(__file__).parent / "data"; O = Path(__file__).parent / "outputs"; O.mkdir(exist_ok=True)
t = pd.read_csv(D / "chaulya2002_table_xv_roads.csv", comment="#")
t["E_calc_gsm"] = [haul_road_gsm(r.m_pct, r.s_pct, r.u_ms, r.v_ms, r.f_per_h, r.c_t) if r.road == "haul" else transport_road_gsm(r.m_pct, r.s_pct, r.u_ms, r.v_ms, r.f_per_h) for r in t.itertuples()]
t["calc_over_published"] = t.E_calc_gsm / t.E_published_gsm
t.to_csv(O / "chaulya_reproduction.csv", index=False)
x = pd.read_csv(D / "chaulya2002_table_xix_rajpura.csv", comment="#")
rp = t[t.mine == "Rajpura"].set_index("road")
x["our_calculated_gsm"] = [rp.loc[r, "E_calc_gsm"] for r in x.road]; x["our_over_published_calculated"] = x.our_calculated_gsm / x.calculated_gsm
print(t[["road", "mine", "E_published_gsm", "E_calc_gsm", "calc_over_published"]].round(4).to_string(index=False)); print(x.round(4).to_string(index=False))
print("haul: mean ratio %.3f, range %.3f-%.3f; transport: mean %.3f, range %.3f-%.3f" % tuple(v for r in ("haul", "transport") for v in (t[t.road == r].calc_over_published.mean(), t[t.road == r].calc_over_published.min(), t[t.road == r].calc_over_published.max())))
# how the published rates were derived
s = pd.read_csv(D / "chaulya2002_table_v_xii_line_sources.csv", comment="#")
s["sigma_y_used"] = np.where(s.sigma_y_m == 148, 14, s.sigma_y_m)
s["E_reconstructed_gsm_100m"] = [source_term_from_concentration(r.Cx0_ugm3, r.u_ms, r.sigma_y_used, r.sigma_z_m, 100.0) for r in s.itertuples()]
s["reconstructed_over_published"] = s.E_reconstructed_gsm_100m / s.E_published_gsm; s.to_csv(O / "chaulya_source_term_reconstruction.csv", index=False)
print(s[["road", "mine", "E_published_gsm", "E_reconstructed_gsm_100m", "reconstructed_over_published"]].round(4).to_string(index=False))
# AP-42 13.2.2 Eq 1a for industrial roads, same inputs: E = k (s/12)^a (W/3)^b lb/VMT x 281.9 g/VKT per lb/VMT; PM-30 (TSP): k 4.9, a 0.7, b 0.45; PM-10: k 1.5, a 0.9, b 0.45
def ap42(k, a, b, silt, w_short_tons): return k * (silt / 12) ** a * (w_short_tons / 3) ** b * 281.9
rows = []
for r in t[t.road == "haul"].itertuples():
    chaulya = gsm_to_g_per_vkt(r.E_published_gsm, r.f_per_h)
    for tare in (20.0, 25.0, 30.0):      # ASSUMED dumper tare weights for a 35 t payload (the paper gives only 'capacity of dumpers 35 t'); mean vehicle weight = tare + payload/2
        w = (tare + r.c_t / 2) * 1.10231
        rows.append(dict(mine=r.mine, coalfield=r.coalfield, tare_t_assumed=tare, silt_pct_measured_by_chaulya=r.s_pct, silt_in_AP42_tested_range_1p8_25p2=1.8 <= r.s_pct <= 25.2, chaulya_SPM_g_per_vkt=chaulya,
                         ap42_PM30_TSP_g_per_vkt=ap42(4.9, 0.7, 0.45, r.s_pct, w), ap42_PM10_g_per_vkt=ap42(1.5, 0.9, 0.45, r.s_pct, w)))
c = pd.DataFrame(rows); c["chaulya_over_ap42_TSP"] = c.chaulya_SPM_g_per_vkt / c.ap42_PM30_TSP_g_per_vkt; c["chaulya_over_ap42_PM10"] = c.chaulya_SPM_g_per_vkt / c.ap42_PM10_g_per_vkt; c.to_csv(O / "chaulya_vs_ap42.csv", index=False)
print(c[c.tare_t_assumed == 25].round(2).to_string(index=False)); print("ratio Chaulya/AP-42 TSP over mines and tare assumptions: min %.2f median %.2f max %.2f" % (c.chaulya_over_ap42_TSP.min(), c.chaulya_over_ap42_TSP.median(), c.chaulya_over_ap42_TSP.max()))
# structural sensitivity: relative change of each equation for the same input change
def rel(f, base, **chg):
    b = f(**base); out = {}
    for k, v in chg.items(): out[k] = f(**{**base, k: v}) / b
    return out
base = dict(m=18.0, s=30.0, u=2.5, v=2.6, f=16, c=35)
print("Chaulya haul road, ratio to base:", {k: round(v, 2) for k, v in rel(lambda **a: haul_road_gsm(**a, warn=False), base, s=18.0, m=9.0, u=1.0).items()})
print("silt dependence over 2.8-18 %%: Chaulya x%.2f; AP-42 PM10 x%.2f; AP-42 TSP x%.2f" % ((18 / 82) ** 0.1 / (2.8 / 97.2) ** 0.1, (18 / 2.8) ** 0.9, (18 / 2.8) ** 0.7))
# moisture response inside the fitted range vs AP-42 Figure 13.2.2-2 (moisture-ratio control curve)
def ap42_ce(M): return 0 if M <= 1 else (75 * (M - 1) if M <= 2 else min(75 + 20 / 3 * (M - 2), 95))
for m1, m2 in ((12.4, 22.3), (12.4, 18.4), (15.0, 22.0)):
    rr = ((100 - m2) / m2) / ((100 - m1) / m1); print(f"moisture {m1}% -> {m2}% (ratio {m2/m1:.2f}): Chaulya emission x{rr**0.8:.2f} (reduction {100*(1-rr**0.8):.0f}%), AP-42 control curve at that ratio {ap42_ce(m2/m1):.0f}%")
