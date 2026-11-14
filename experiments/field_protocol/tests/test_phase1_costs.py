import sys
from pathlib import Path
import pytest
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import phase1_costs as c

def test_personnel_arithmetic():
    lo, hi = c.personnel({"engineer": 2.0, "technician": 4.0})
    assert lo == pytest.approx(0.42 * 2 + 0.28 * 4) and hi == pytest.approx(0.55 * 2 + 0.455 * 4)

def test_stage_totals_add_up_with_contingency():
    for name in c.STAGES:
        t = c.stage_total(name)
        assert t["subtotal"][0] == pytest.approx(sum(v[0] for v in t["by_category"].values()))
        assert t["total"][0] == pytest.approx(t["subtotal"][0] * 1.15) and t["total"][1] > t["total"][0]

def test_more_sharing_costs_less():
    s = c.scenarios()
    mins = [x["minimum_before_longer_campaign"] for x in s]
    assert mins[0][0] < mins[1][0] < mins[2][0] and mins[0][1] < mins[1][1] < mins[2][1]

def test_longer_stage2_costs_more_and_in_kind_not_in_cash():
    assert c.stage2_total(6)["total"][0] > c.stage2_total(4)["total"][0]
    s0 = c.stage_total("Stage 0: access and feasibility (8 weeks)")["total"]; s1 = c.stage_total("Stage 1: limited measurement (8 weeks; paired PM10 for 4 to 6 weeks inside it)")["total"]
    assert c.scenarios()[0]["minimum_before_longer_campaign"][0] == pytest.approx(s0[0] + s1[0])      # lent equipment adds no cash
