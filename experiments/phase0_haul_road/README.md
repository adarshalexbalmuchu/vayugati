# Phase 0: haul-road PM10 intervention experiment (HYPOTHETICAL road)

**Status (owner decision, 14 Nov 2026): a completed engineering feasibility exercise, not an evaluated environmental model. No further hypothetical scenarios are to be added.** The field plan that followed was removed on 14 Nov 2026 (git history up to commit edc3cb7); next focus is the low-cost monitoring node.

**This is not a Jharia result.** The road is invented (1 km, east-west, flat ground). Traffic is scaled to what CMPDI documented for Nichitpur in 2015-16 (94 loaded round trips a day, 20 t dumpers) so the order of magnitude is realistic; nothing else comes from a real road. It tests the workflow: meteorology -> emissions -> AERMOD unit run -> scenario difference at receptors -> uncertainty -> detectability. Not integrated into the public interface.

## Reproduce
```
python3 -m venv .venv && . .venv/bin/activate && pip install -r requirements.txt
scripts/run_all.sh        # about 3 minutes; needs gfortran and (first time only) network
```
Steps: `00_build_aermod.sh` (download and compile EPA AERMOD v26135), `00_build_aermet.sh`, `01_fetch_met.py` (ERA5 via Open-Meteo, 2022, 2023, 2025; the CSV is committed), `02_build_met.py` (the earlier own ERA5 -> SFC/PFL conversion, kept for comparison), `08_aermet.py` (**the real AERMET**: pathway E = ERA5 as ONSITE data, pathway S = Ranchi ISHD + IGRA NWS workflow), `09_met_comparison.py` (pathways through AERMOD; ERA5 vs Ranchi observations), `13_surface_sensitivity.py`, `03_run_unit.py` (with `P0_MET=E` for the AERMET meteorology, written to `outputs/aermet_E/`; 15 AERMOD unit-emission runs: 5 source-geometry variants x 3 met years), `04_central_and_linearity.py` (central emissions; direct AERMOD run with hourly emissions checked against the rescaled unit run), `05_ensemble.py` (receptor tables, 3,000-member plausible-range ensemble, rank-correlation sensitivity), `06_figures.py`, `07_detectability.py` (observed PM10 variability; its power numbers are superseded), `10_audit.py` (independent emission recomputation, rain-rule sensitivity, analytic check, ensemble convergence, revised power analysis), `11_epa_benchmarks.py` (EPA sample runs for AERMOD and AERMET), `14_cmpdi_met_vs_era5.py` (CMPDI 2016 summary vs ERA5), `15_sensitivity.py` and `16_sensitivity_figures.py` (5,184-cell plausible-scenario factorial: wind scaling, roughness, rain, moisture, drying, silt, traffic; each wind/roughness cell is its own AERMET + AERMOD run), `12_nichitpur_candidates.py` (candidate source map, not a road trace). `tests/` has 13 checks. Primary results now use `P0_MET=E`; see `docs/PHASE0_AUDIT.md`.

## Inputs (all in `config/scenario.json`, with their basis)
Road 1 km x 12 m, adjacent volume sources per the EPA Haul Road Workgroup (2012), vehicle height 4 m (assumed); AP-42 13.2.2 Eq 1a PM10 with silt 8.4% (US coal haul-road mean) and 26 t mean vehicle weight; watering: baseline 2 passes a day vs intervention 7 passes (assumed regimes); drying law and its parameters assumed (AP-42 gives none). Meteorology: ERA5 hourly at 23.75 N 86.5 E, model clock UTC+6.

## What ran and what was checked
- AERMOD ran (v26135, our gfortran build); the EPA sample run reproduces EPA's printed results on all 624 dated lines.
- Rescaling a unit run equals an AERMOD run with hourly emissions to 1e-5 (annual mean).
- Sanity: with a northerly wind the receptor south of the road exceeds the north one in over 97% of hours.
- 8 of 8 tests pass. The 15 unit runs have W479 warnings (potential-temperature-gradient range) in some hours (about 3.7% in the one run counted); effect on this near-surface source not assessed.

## Outputs (`outputs/`)
`receptor_table.csv` (all receptors: annual mean baseline, intervention, difference, 24 h 98th percentile and maximum, ensemble 5/50/95), `emission_summary.csv`, `sensitivity.csv`, `ensemble_input_ranges.csv`, `linearity_check.csv`, `met_diagnostics.csv`, `observed_pm10_variability.csv`, `detectability.csv`, `fig1` to `fig6` (emissions and watering, wind rose, receptor maps, distance decay with ensemble band, sensitivity, ensemble histograms), `run_log.txt`. Units: µg/m³ of PM10 **from this road only** (not total ambient); emissions in g/s or t/yr.

## Limits (read before quoting anything)
Hypothetical geometry and activity; ERA5 not checked against a local mast (it is 0.7 m/s windier than Ranchi airport observations); surface roughness assumed and influential; no terrain or pit; AP-42 silt and moisture not measured; watering model assumed; ensemble ranges are assumed, not calibrated, and the spread is not a confidence interval; maximum 1-hour values are not reported because they come from near-calm floor hours; model-only, no observation comparison.
