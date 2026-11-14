"""Shared-infrastructure cost model for the Nichitpur Phase 1 plan (docs/PHASE1_PLAN.md). Every line carries its evidence status; NOTHING here is a quote.
Amounts are INR lakh (1 lakh = 100,000), (low, high). Categories: capital (we buy), rental (cash for hire), lab (services bought), personnel, other cash. In-kind contributions from partners are listed separately at an
indicative avoided-cost value and are NOT added to cash totals.
EVIDENCE codes: LISTING = a price found on a public listing/advert (see docs/PHASE1_PLAN.md section 7); ALLOW = allowance with no price source (to be replaced by a quote); STAFF = derived from 2026 CSIR project-staff adverts (aggregator pages, to be verified)."""
from __future__ import annotations
import csv, sys
from pathlib import Path

# monthly personnel rates, INR lakh per month (low = advert base pay; high = x1.3 for HRA/overheads, an ASSUMPTION)
RATES = {"coordinator": (0.77, 1.00), "engineer": (0.42, 0.55), "technician": (0.28, 0.455), "analyst": (0.35, 0.455)}   # Project Scientist-I 77k; Senior Project Associate 42k; Project Associate-II 28-35k; PA-II 35k (CEERI 2026 adverts)

def personnel(person_months: dict[str, float]) -> tuple[float, float]:
    lo = sum(RATES[k][0] * v for k, v in person_months.items()); hi = sum(RATES[k][1] * v for k, v in person_months.items()); return lo, hi

STAGES = {
    # person-months by role; line items: (category, name, low, high, evidence)
    "Stage 0: access and feasibility (8 weeks)": dict(
        pm={"coordinator": 2.0}, lines=[("other", "site visits, travel, permits and passes", 0.5, 1.0, "ALLOW"), ("capital", "2 handheld GPS units, camera, measuring tape", 0.3, 0.8, "ALLOW")]),
    "Stage 1: limited measurement (8 weeks; paired PM10 for 4 to 6 weeks inside it)": dict(
        pm={"coordinator": 1.0, "engineer": 2.0, "technician": 4.0, "analyst": 1.0}, lines=[
            ("lab", "silt sieving: about 22 composites at INR 1,000 to 3,000 each", 0.22, 0.66, "ALLOW"),
            ("lab", "moisture: about 100 tins at INR 200 to 500 each", 0.20, 0.50, "ALLOW"),
            ("lab", "PM10 calibration filters: about 40 filters at INR 1,200 to 5,000 each (private-lab and state-board bundled rates, an upper bound for weighing alone)", 0.48, 2.00, "LISTING"),
            ("other", "field consumables, PPE, flow-check kit", 0.5, 1.0, "ALLOW"),
            ("other", "power and shelters for the mast and 3 monitors (mains from BCCL if agreed; otherwise solar or generator)", 1.0, 3.0, "ALLOW"),
            ("other", "monitor loan costs: transport, insurance, tape and consumables, calibration and co-location service", 0.6, 2.0, "ALLOW"),
            ("other", "travel and logistics", 0.8, 1.5, "ALLOW"),
            ("capital", "2 traffic cameras (if not bought in Stage 0)", 0.3, 0.8, "ALLOW")]),
}
# optional capital items that depend on partner loans (either borrowed, 0, or bought)
CAPITAL_IF_NOT_LENT = {"mast, sensors, logger, solar power, calibration (research-grade, 10 m)": (4.0, 8.0, "ALLOW; consumer ultrasonic stations list at US$400-900 and a 2-10 m mast at about INR 0.42 lakh without sensors (marketplace listings), neither research grade"),
                       "silt kit: riffle splitter, 8 sieves + pan, shaker, 110 C oven, balances, buckets, tins": (3.0, 6.0, "ALLOW; avoided if a partner laboratory does the silt analysis (then add the lab line above)")}
# Stage 2 per-month running costs (excluding capital): personnel + lab + consumables + travel
STAGE2_PM = {"engineer": 1.0, "technician": 2.0, "analyst": 0.5, "coordinator": 0.25}
STAGE2_MONTHLY_OTHER = [("lab", "monthly silt round (5 composites) + calibration filters about 12 per month per monitor x 3 + blanks", 0.15, 0.45, "ALLOW/LISTING"),
                        ("other", "consumables, tape, servicing, loan costs", 0.3, 0.8, "ALLOW"), ("other", "travel and logistics", 0.2, 0.4, "ALLOW")]
FIXED_STAGE2 = [("other", "power and shelters extension for the longer campaign (if different from Stage 1)", 0.0, 1.5, "ALLOW")]
IN_KIND = {"3 continuous PM10 monitors on loan (listing US$7,500 each at INR 88 per US$, plus 25-40%: avoided cost)": (26.4 * 0.75 * 1.25, 26.4 * 0.75 * 1.40),
           "laboratory time for sieving, drying and filter weighing (avoided cost; per-sample listings INR 1,200-5,000)": (0.5, 2.0),
           "field escort, mains power, weighbridge and spray records, safety induction": (0.5, 2.0)}

def stage_total(name: str) -> dict:
    s = STAGES[name]; pl, ph = personnel(s["pm"]); cats = {"personnel": [pl, ph], "capital": [0.0, 0.0], "lab": [0.0, 0.0], "rental": [0.0, 0.0], "other": [0.0, 0.0]}
    for cat, _, lo, hi, _e in s["lines"]: cats[cat][0] += lo; cats[cat][1] += hi
    sub = (sum(v[0] for v in cats.values()), sum(v[1] for v in cats.values())); cont = (sub[0] * 0.15, sub[1] * 0.15)
    return {"by_category": cats, "subtotal": sub, "contingency15": cont, "total": (sub[0] + cont[0], sub[1] + cont[1])}

def stage2_total(months: int) -> dict:
    pl, ph = personnel({k: v * months for k, v in STAGE2_PM.items()}); lo = pl; hi = ph; lab = [0, 0]; other = [0, 0]
    for cat, _, l, h, _e in STAGE2_MONTHLY_OTHER:
        (lab if cat == "lab" else other)[0] += l * months; (lab if cat == "lab" else other)[1] += h * months
    for cat, _, l, h, _e in FIXED_STAGE2: other[0] += l; other[1] += h
    sub = (pl + lab[0] + other[0], ph + lab[1] + other[1]); return {"personnel": (pl, ph), "lab": tuple(lab), "other": tuple(other), "subtotal": sub, "total": (sub[0] * 1.15, sub[1] * 1.15)}

def scenarios() -> list[dict]:
    s0 = stage_total("Stage 0: access and feasibility (8 weeks)")["total"]; s1 = stage_total("Stage 1: limited measurement (8 weeks; paired PM10 for 4 to 6 weeks inside it)")["total"]
    mast, kit = CAPITAL_IF_NOT_LENT.values()
    out = []
    for label, cap_lo, cap_hi in (("S-A: partners lend mast, laboratory and monitors", 0.0, 0.0), ("S-B: monitors and laboratory lent; mast bought", mast[0], mast[1]), ("S-C: only monitors lent; mast and silt kit bought", mast[0] + kit[0], mast[1] + kit[1])):
        cl, ch = cap_lo * 1.15, cap_hi * 1.15
        out.append({"scenario": label, "stage0": s0, "stage1": s1, "extra_capital_with_contingency": (cl, ch), "minimum_before_longer_campaign": (s0[0] + s1[0] + cl, s0[1] + s1[1] + ch)})
    return out

if __name__ == "__main__":
    out = Path(__file__).parent / "outputs"; out.mkdir(exist_ok=True)
    rows = []
    for name in STAGES:
        t = stage_total(name); print(name, {k: tuple(round(x, 2) for x in v) for k, v in t["by_category"].items()}, "subtotal", tuple(round(x, 2) for x in t["subtotal"]), "total with 15% contingency", tuple(round(x, 2) for x in t["total"]))
        rows.append([name, *[round(x, 2) for x in t["total"]]])
    for m in (4, 6):
        t = stage2_total(m); print(f"Stage 2, {m} months:", {k: tuple(round(x, 2) for x in v) for k, v in t.items()}); rows.append([f"Stage 2 ({m} months)", *[round(x, 2) for x in t["total"]]])
    for s in scenarios():
        print(s["scenario"], "minimum before longer campaign:", tuple(round(x, 1) for x in s["minimum_before_longer_campaign"])); rows.append([s["scenario"] + " (Stage 0 + Stage 1 + capital)", *[round(x, 2) for x in s["minimum_before_longer_campaign"]]])
    with (out / "phase1_cost_summary.csv").open("w", newline="") as f:
        w = csv.writer(f); w.writerow(["item", "low_inr_lakh", "high_inr_lakh"]); w.writerows(rows)
    for k, (lo, hi) in IN_KIND.items(): print("IN-KIND (not cash):", k, round(lo, 1), round(hi, 1))
