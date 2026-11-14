import math, sys
from pathlib import Path
import pytest
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from silt_bases import SieveRecord, silt_bases, moisture_pct, pan_converged, STACK_MM

# synthetic worked example (not field data): 1000 g dry sample
REC = SieveRecord(retained_g=[150.0, 200.0, 180.0, 160.0, 120.0, 40.0, 20.0, 15.0], pan_g=115.0, dry_lab_sample_g=1000.0)

def test_three_bases_hand_calculation():
    r = silt_bases(REC)
    assert r["total_sieved_g"] == pytest.approx(1000.0)
    assert r["S_AP42_pct"] == pytest.approx(11.5)                      # 115 / 1000
    assert r["S_4mm_pct"] == pytest.approx(100 * 115 / 650.0)          # finer than 4.00 mm = 1000 - 150 - 200 = 650 g? (180+160+120+40+20+15+115 = 650)
    assert r["S_2mm_pct"] == pytest.approx(100 * 115 / 470.0)
    assert r["S_AP42_pct"] < r["S_4mm_pct"] < r["S_2mm_pct"]           # removing coarse material can only raise the silt percentage
    assert r["mass_balance_ok"] and r["fraction_gt9p5mm_pct"] == pytest.approx(15.0)

def test_mass_balance_flag():
    bad = SieveRecord(retained_g=[150.0, 200.0, 180.0, 160.0, 120.0, 40.0, 20.0, 15.0], pan_g=115.0, dry_lab_sample_g=1040.0)
    assert not silt_bases(bad)["mass_balance_ok"]                       # 4% loss against the 1% tolerance

def test_moisture_wet_and_dry_basis():
    m = moisture_pct(500.0, 480.0)
    assert m["wet_basis_pct"] == pytest.approx(4.0) and m["dry_basis_pct"] == pytest.approx(100 * 20 / 480)
    with pytest.raises(ValueError): moisture_pct(480.0, 500.0)

def test_pan_convergence_rule():
    assert not pan_converged([100.0]) and not pan_converged([100.0, 110.0])
    assert pan_converged([100.0, 102.0])                                # 2 % < 3 %

def test_input_validation():
    with pytest.raises(ValueError): silt_bases(SieveRecord(retained_g=[1.0] * 3, pan_g=1.0, dry_lab_sample_g=10.0))
    with pytest.raises(ValueError): silt_bases(SieveRecord(retained_g=[-1.0] + [1.0] * 7, pan_g=1.0, dry_lab_sample_g=10.0))
