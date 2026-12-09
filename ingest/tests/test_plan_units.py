"""The sector filing and the cleaning of the units listed in the JSPCB city plans (no PDF needed)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts' / 'jharkhand'))
import plan_units as pu  # noqa: E402


def test_the_product_decides_the_sector():
    assert pu.sector('Ranchi', 99, 'M/s Pragati Chemicals India', 'Food and food processing including fruits') == 'Food and mills'
    assert pu.sector('Ranchi', 99, 'M/s Sethi Reclaimers', 'Tyre Pyrolysis Process') == 'Waste processing'
    assert pu.sector('Jamshedpur', 99, 'X', 'Unit-5- Electricity- 120 MW') == 'Power'
    assert pu.sector('Jamshedpur', 99, 'X', 'PSC Cement- 3.2 MTPA, PPC Cement- 1.4 MTPA') == 'Cement and concrete'


def test_the_name_is_used_only_when_the_product_says_nothing_usable():
    assert pu.sector('Jamshedpur', 99, 'Tata Steel Downstream Products', '-') == 'Steel, metal and foundry'


def test_a_glue_is_not_cement_and_overrides_win():
    assert pu.sector('Ranchi', 18, 'Waxpol', 'Brake fluid Shellac Gasket Cement Glass Cleaner') == 'Chemicals, explosives and fuel'


def test_every_sector_label_is_one_the_site_can_show():
    web = (Path(__file__).resolve().parents[2] / 'web/src/lib/cityPlans.ts').read_text(encoding='utf8')
    for label in {s for s, _ in pu.SECTORS} | set(pu.OVERRIDES.values()):
        assert f"'{label}'" in web, label


def test_every_mapped_unit_is_a_unit_of_the_plan_it_names():
    for district, n in pu.UNIT_SITES:
        assert district in pu.PLANS and n > 0
