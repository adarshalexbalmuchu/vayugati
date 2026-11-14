"""Road-silt and moisture bookkeeping for the Nichitpur field protocol (docs/ROAD_SILT_PROTOCOL.md). Pure arithmetic on recorded masses; no data are embedded.

THREE SILT BASES from one dry sieve analysis (all as percent by mass of dry material, silt = finer than 75 um = US No. 200):
  S_AP42  = m(<75 um) / m(all material in the sieved laboratory sample)      the AP-42 13.2.2 / Appendix C.2 definition and the ONLY value that may be used in AP-42 Eq 1a
  S_4mm   = m(<75 um) / m(material finer than 4.00 mm)                         the basis closest to Mandal et al. (2012) as we read it (sample after removing larger particles; sieve stack 4 mm, 2 mm, 425 um, 75 um)
  S_2mm   = m(<75 um) / m(material finer than 2.00 mm)
Historical Indian silt values are NOT interchangeable with S_AP42; S_4mm and S_2mm exist so that a measured, site-specific conversion between bases can be reported (and only for this material).
Moisture (AP-42 C.2.2): (initial wet mass - oven-dry mass) / initial wet mass x 100 (wet basis); the dry-basis value is also returned.
"""
from __future__ import annotations
from dataclasses import dataclass

# nominal sieve openings (mm), coarse to fine, for the primary stack: 3/8 in, 4.00 (No.5), 2.00 (No.10), 0.850 (No.20, mandatory in AP-42), 0.425 (No.40), 0.150 (No.100), 0.106 (No.140), 0.075 (No.200), pan
STACK_MM = [9.5, 4.0, 2.0, 0.850, 0.425, 0.150, 0.106, 0.075]


@dataclass
class SieveRecord:
    """Net masses in grams retained on each sieve (tare subtracted), in the order of STACK_MM, plus the pan (<75 um)."""
    retained_g: list[float]
    pan_g: float
    dry_lab_sample_g: float          # oven-dry mass of the laboratory sample put on the top sieve


def moisture_pct(wet_g: float, dry_g: float) -> dict:
    if wet_g <= 0 or dry_g <= 0 or dry_g > wet_g * 1.0000001:
        raise ValueError("need 0 < dry mass <= wet mass")
    return {"wet_basis_pct": 100.0 * (wet_g - dry_g) / wet_g, "dry_basis_pct": 100.0 * (wet_g - dry_g) / dry_g}


def silt_bases(rec: SieveRecord, balance_tolerance_pct: float = 1.0) -> dict:
    if len(rec.retained_g) != len(STACK_MM):
        raise ValueError(f"expected {len(STACK_MM)} sieve masses ({STACK_MM} mm), got {len(rec.retained_g)}")
    if min(rec.retained_g + [rec.pan_g]) < 0:
        raise ValueError("negative mass")
    total = sum(rec.retained_g) + rec.pan_g
    if total <= 0:
        raise ValueError("no sieved mass")
    loss_pct = 100.0 * (rec.dry_lab_sample_g - total) / rec.dry_lab_sample_g
    lt4 = sum(rec.retained_g[2:]) + rec.pan_g          # everything on the 2.0 mm sieve and finer = finer than 4.00 mm
    lt2 = sum(rec.retained_g[3:]) + rec.pan_g
    out = {
        "total_sieved_g": total, "mass_balance_loss_pct": loss_pct, "mass_balance_ok": abs(loss_pct) <= balance_tolerance_pct,
        "S_AP42_pct": 100.0 * rec.pan_g / total, "S_4mm_pct": 100.0 * rec.pan_g / lt4 if lt4 > 0 else float("nan"), "S_2mm_pct": 100.0 * rec.pan_g / lt2 if lt2 > 0 else float("nan"),
        "fraction_gt9p5mm_pct": 100.0 * rec.retained_g[0] / total, "fraction_lt4mm_pct": 100.0 * lt4 / total, "fraction_lt2mm_pct": 100.0 * lt2 / total,
    }
    out["ratio_S4mm_over_S_AP42"] = out["S_4mm_pct"] / out["S_AP42_pct"] if out["S_AP42_pct"] > 0 else float("nan")
    return out


def pan_converged(pan_cycle_masses_g: list[float], threshold_pct: float = 3.0) -> bool:
    """AP-42 C.2.3 step 7: repeat 10-minute sieving cycles until two successive pan weighings differ by less than 3.0 % (not longer than 40 min = 4 cycles)."""
    if len(pan_cycle_masses_g) < 2:
        return False
    a, b = pan_cycle_masses_g[-2], pan_cycle_masses_g[-1]
    return b > 0 and abs(b - a) / b * 100.0 < threshold_pct
