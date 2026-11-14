"""Tests of the Chaulya et al. (2002) road equations against the numbers published in the paper (Tables V-XII, XV, XIX). Run: pytest tests -q"""
import math, sys, warnings
from pathlib import Path
import pandas as pd, pytest
ROOT = Path(__file__).resolve().parent.parent; sys.path.insert(0, str(ROOT))
from chaulya2002 import haul_road_gsm, transport_road_gsm, gsm_to_g_per_vkt, source_term_from_concentration
XV = pd.read_csv(ROOT / "data" / "chaulya2002_table_xv_roads.csv", comment="#")
XIX = pd.read_csv(ROOT / "data" / "chaulya2002_table_xix_rajpura.csv", comment="#")
SRC = pd.read_csv(ROOT / "data" / "chaulya2002_table_v_xii_line_sources.csv", comment="#")

def calc(r):
    return haul_road_gsm(r.m_pct, r.s_pct, r.u_ms, r.v_ms, r.f_per_h, r.c_t, warn=False) if r.road == "haul" else transport_road_gsm(r.m_pct, r.s_pct, r.u_ms, r.v_ms, r.f_per_h, warn=False)

def test_hand_arithmetic_sasti_haul_road():
    # ((100-15.2)/15.2)^0.8 * (32/68)^0.1 * 3^0.3 * (2663 + 0.1*(2.7 + 12*35)) * 1e-6, evaluated independently
    expected = (84.8 / 15.2) ** 0.8 * (32 / 68) ** 0.1 * 3 ** 0.3 * (2663 + 0.1 * (2.7 + 420)) * 1e-6
    assert haul_road_gsm(15.2, 32.0, 3.0, 2.7, 12, 35) == pytest.approx(expected, rel=1e-12)
    assert expected == pytest.approx(0.0138, abs=1e-4)                 # published Table XV value for Sasti is 0.0132 (calculated is 4.5% higher)

def test_published_example_rajpura_table_xix_haul_and_transport():
    h = haul_road_gsm(18.5, 32.0, 3.1, 2.5, 11, 35); t = transport_road_gsm(16.1, 30.8, 3.1, 10, 16)
    assert h == pytest.approx(0.0115, rel=0.01)       # published 'calculated value' (Table XIX)
    assert t == pytest.approx(0.0126, rel=0.01)

def test_haul_road_equation_reproduces_table_xv_within_ten_percent():
    d = XV[XV.road == "haul"]
    ratios = [calc(r) / r.E_published_gsm for r in d.itertuples()]
    assert len(ratios) == 8 and all(0.90 <= x <= 1.06 for x in ratios) and abs(sum(ratios) / 8 - 1) < 0.02

def test_transport_road_equation_reproduces_table_xv_except_belpahar():
    d = XV[XV.road == "transport"]
    ratios = {r.mine: calc(r) / r.E_published_gsm for r in d.itertuples()}
    assert all(0.90 <= v <= 1.09 for k, v in ratios.items() if k != "Belpahar")
    # documented deviation: Belpahar transport road (wind speed 1.8 m/s) is under-predicted by more than a factor of two by the paper's own equation
    assert ratios["Belpahar"] < 0.5

def test_published_rates_follow_from_concentration_data_with_a_100_m_influence_length():
    for r in SRC.itertuples():
        sy = 14 if r.sigma_y_m == 148 else r.sigma_y_m          # printed 148 is a typo in the paper
        assert source_term_from_concentration(r.Cx0_ugm3, r.u_ms, sy, r.sigma_z_m, 100.0) == pytest.approx(r.E_published_gsm, rel=0.03)

def test_unit_conversion_to_grams_per_vehicle_km():
    assert gsm_to_g_per_vkt(0.0144, 18) == pytest.approx(2880.0)       # Block II haul road: 0.0144 g/s/m x 3.6e6 / 18 per h
    assert gsm_to_g_per_vkt(0.01, 36) == pytest.approx(1000.0)

def test_moisture_lowers_emission_and_silt_has_a_weak_effect():
    base = dict(s=30.0, u=2.5, v=2.6, f=16, c=35)
    assert haul_road_gsm(m=20, **base, warn=False) < haul_road_gsm(m=10, **base, warn=False)
    lo = haul_road_gsm(m=18, s=18, u=2.5, v=2.6, f=16, c=35, warn=False); hi = haul_road_gsm(m=18, s=34, u=2.5, v=2.6, f=16, c=35, warn=False)
    assert 1.0 < hi / lo < 1.15                                        # 0.1 exponent: silt hardly matters inside the fitted range

def test_warns_when_extrapolating_and_rejects_nonsense():
    with pytest.warns(UserWarning):
        haul_road_gsm(2.4, 8.4, 2.0, 2.6, 16, 20)                       # AP-42-like moisture/silt and a 20 t dumper: far outside the fitted data
    with pytest.raises(ValueError): haul_road_gsm(0.0, 30, 2, 2.6, 16, 35)
    with pytest.raises(ValueError): transport_road_gsm(20, 100, 2, 10, 20)
