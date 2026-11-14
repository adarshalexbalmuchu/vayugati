"""Checks on the Phase 0 pipeline. They test arithmetic, directions, bookkeeping and that AERMOD ran as expected; they do NOT test that the model is right about any real road
(that needs measurements). Run after the pipeline: pytest tests -q"""
import sys, math
from pathlib import Path
import numpy as np, pandas as pd
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
from p0lib import CFG, OUT, ap42_pm10_g_per_vkt, mean_weight_short_tons, watering_ce_percent, receptor_list, load_era5, year_slice, central_params, emission_series, road_volumes


def test_ap42_eq1a_hand_calculation():
    # E = 1.5 (s/12)^0.9 (W/3)^0.45 lb/VMT, x 281.9 g/VKT per lb/VMT  (AP-42 13.2.2 Eq 1a, Table 13.2.2-2 PM-10, 11/06)
    w = (16 + 10) * 1.10231
    e_lb = 1.5 * (8.4 / 12) ** 0.9 * (w / 3) ** 0.45
    assert abs(ap42_pm10_g_per_vkt(8.4, mean_weight_short_tons(16, 20)) - e_lb * 281.9) < 1e-9
    assert 840 < ap42_pm10_g_per_vkt(8.4, mean_weight_short_tons(16, 20)) < 855


def test_watering_curve_matches_figure_points():
    ce = watering_ce_percent(np.array([0.5, 1.0, 2.0, 3.0, 5.0, 8.0]))
    assert np.allclose(ce, [0, 0, 75, 75 + 20 / 3, 95, 95])


def test_intervention_never_emits_more_than_uncontrolled_and_less_than_baseline_in_total():
    d = year_slice(load_era5(), CFG["met"]["primary_year"]); p = central_params()
    q = {s: emission_series(d, p, s)[0] for s in ("none", "baseline", "intervention")}
    assert (q["baseline"] <= q["none"] + 1e-12).all() and (q["intervention"] <= q["none"] + 1e-12).all()
    assert q["intervention"].sum() < q["baseline"].sum() < q["none"].sum()
    assert (q["none"][(d["hour_ending"] - 1 < 6) | (d["hour_ending"] - 1 >= 22)] == 0).all()   # no traffic outside operating hours


def test_receptors_outside_volume_exclusion_zone():
    rd = CFG["road"]; wp = rd["width_m"] + rd["plume_extra_width_m"]; pts, _ = road_volumes(rd["length_m"], rd["bearing_deg_from_north"], tuple(rd["origin_xy_m"]), wp)
    excl = wp + 1.0   # 2.15 x sigma_y + 1 m, sigma_y = wp/2.15 (EPA Haul Road Workgroup 2012)
    for name, x, y in receptor_list():
        assert min(math.hypot(x - px, y - py) for px, py in pts) > excl, name


def test_direction_of_plume_follows_the_wind():
    # in hours with a steady northerly (from 345-15 deg, > 2 m/s) the receptor 100 m SOUTH must exceed the one 100 m NORTH of an E-W road
    y = CFG["met"]["primary_year"]; d = year_slice(load_era5(), y); u = np.load(OUT / f"unit_base_{y}.npz")["conc"]; nm = [r[0] for r in receptor_list()]
    wd = d["wind_direction_10m"].to_numpy(); ws = d["wind_speed_10m"].to_numpy(); m = ((wd >= 345) | (wd <= 15)) & (ws > 2)
    assert m.sum() > 50
    assert (u[m, nm.index("R2_S100")] > u[m, nm.index("R1_N100")]).mean() > 0.97


def test_rescaling_reproduces_direct_hourly_emission_run():
    lc = pd.read_csv(OUT / "linearity_check.csv")
    assert lc["rel_diff"].abs().max() < 1e-3          # annual means, 1e-5 observed (rounding of emission file)


def test_met_files_are_complete():
    for y in CFG["met"]["years"]:
        lines = (Path(__file__).resolve().parent.parent / "runs" / "met" / f"{y}.sfc").read_text().splitlines()
        assert "VERSION:" in lines[0] and len(lines) - 1 == 364 * 24
        f = lines[1].split(); assert len(f) == 25 and "nan" not in lines[1].lower()
        assert all("nan" not in l.lower() for l in lines)


def test_ensemble_samples_stay_inside_declared_ranges():
    z = np.load(OUT / "ensemble_arrays.npz", allow_pickle=True); r = pd.read_csv(OUT / "ensemble_input_ranges.csv").set_index("input")
    for k in r.index:
        assert z[k].min() >= r.loc[k, "low"] - 1e-9 and z[k].max() <= r.loc[k, "high"] + 1e-9, k


def test_aermet_onsite_file_keeps_the_era5_clock():
    # regression for a 12-hour shift found when the ONSITE time adjustment was set to -6: the AERMET SFC wind must equal the ERA5 wind in the same model-clock hour
    y = CFG["met"]["primary_year"]; d = year_slice(load_era5(), y).set_index(["date_model", "hour_ending"])
    rows = [l.split() for l in (Path(__file__).resolve().parent.parent / "runs" / "met_aermet" / f"E_{y}.sfc").read_text().splitlines()[1:]]
    ok = tot = 0
    for f in rows[::37]:
        ws = float(f[15])
        if ws >= 900: continue
        key = (pd.Timestamp(int(f[0]), int(f[1]), int(f[2])), int(f[4]))
        tot += 1; ok += abs(d.loc[key, "wind_speed_10m"] - ws) < 0.02
    assert tot > 100 and ok / tot > 0.98


def test_epa_benchmarks_identical():
    p = OUT / "epa_benchmarks.csv"
    if not p.exists():
        import pytest; pytest.skip("run scripts/11_epa_benchmarks.py (needs the 96 MB EPA sample zip)")
    b = pd.read_csv(p); assert (b["n"] == b["n_identical"]).all() and b["same_length"].all()


def test_sensitivity_reference_cell_reproduces_primary_run():
    g = pd.read_csv(OUT / "sensitivity" / "met_grid_R2.csv"); ref = g[(g.wind == 1.0) & (g.z0 == 0.1)].iloc[0]
    prim = pd.read_csv(OUT / "aermet_E" / "receptor_table.csv").set_index("receptor").loc["R2_S100", "annual_mean_baseline_ugm3"]
    assert abs(ref["base"] - prim) / prim < 1e-3


def test_intervention_reduces_concentration_in_every_scenario_cell():
    R = pd.read_csv(OUT / "sensitivity" / "factorial_R2_S100.csv")
    assert len(R) == 5184 and (R["diff"] > 0).all() and (R["interv"] < R["base"]).all()


def test_cmpdi_wind_table_transcription_is_consistent():
    t = pd.read_csv(Path(__file__).resolve().parent.parent / "data" / "cmpdi_2016_wind_table.csv")
    assert (t[["v_0p6_1p5", "v_1p6_3p5", "v_gt3p5"]].sum(axis=1) - t["total_printed"]).abs().max() < 0.05     # rows add to the printed totals (rounding)
    assert abs(t[["v_0p6_1p5", "v_1p6_3p5", "v_gt3p5"]].sum().sum() + 48.40 - 100) < 0.5
