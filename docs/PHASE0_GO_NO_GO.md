# Phase 0 results, go/no-go and next steps (14 Nov 2026)

> **Status (owner decision, 14 Nov 2026):** the Phase 0 results are a **completed engineering feasibility exercise, not an evaluated environmental model**. The literature reviewed does not support narrowing the Nichitpur silt or emission-factor assumptions. The field-measurement plan that followed was removed on 14 Nov 2026 (kept in git history up to commit edc3cb7); the project's focus is now the low-cost monitoring node, which would supply the measurements this model needs.

> **Robustness update (14 Nov 2026, later):** over 5,184 plausible-scenario combinations the absolute concentration is **not robust** (R2 baseline 1 to 416 µg/m³; meteorology alone a factor 5 to 10). That the intervention lowers concentration in every combination, and that its fractional size barely depends on meteorology, **follow from how the model is built** (watering is defined as an emission reduction; concentration is linear in emission) and are **not validation of watering effectiveness**; the fractional size is set by the assumed road-moisture response (15 to 77%); details and the minimum field data in [PHASE0_AUDIT.md](PHASE0_AUDIT.md) sections 3b, 5, 6.
>
> **Updated the same day after the owner's review:** the primary results below now use meteorology processed by the real AERMET (see [PHASE0_AUDIT.md](PHASE0_AUDIT.md)); the earlier custom-meteorology numbers are in the audit's comparison table. The detectability figures of the first version (71 and 684 days) were **withdrawn**; revised values and their assumptions are in the audit, section 4.

Code, inputs and outputs: [experiments/phase0_haul_road/](../experiments/phase0_haul_road/README.md). Everything below is about a **hypothetical** 1 km haul road (Nichitpur-scale traffic, invented geometry). **No number here is a Jharia result.**

## 1. Did the model actually run?

Yes. AERMOD v26135, compiled by us with gfortran, ran 17 cases (plus 16 more with the AERMET meteorology) (15 unit-emission runs of 8,736 hours each, 2 runs with hourly emissions) in about 9 to 12 seconds each; the whole pipeline reproduces in about 3 minutes (`scripts/run_all.sh`). Checks that passed: our build reproduces EPA's sample-run output on all 624 dated result lines; a run with hourly emissions equals the rescaled unit run to 1e-5 in annual mean; the plume goes to the downwind side (more than 97% of northerly hours); no receptor lies inside the source exclusion zone (a test caught on-road receptors in a first version, which were removed); 8 of 8 tests pass. **Not checked:** anything against a measurement.

## 2. The experiment

- **Change tested:** water passes on the road piece, baseline 2 a day (09 and 15 h) versus intervention 7 a day (06 to 18 h every 2 h); both cases include rain resetting the road surface.
- **Meteorology:** ERA5 hourly, 2022, 2023, 2025 (primary 2023); mean wind about 2.2 m/s, calm (below 0.5 m/s) 1.4 to 1.9% of hours; stable 53%, unstable 44%, neutral 3%; rain 981 to 1,503 mm a year at the point.
- **Emissions (PM10 from the road piece, t/yr):** no control 58 (ensemble 13 to 127); baseline 28 (6 to 69); intervention 13 (3 to 39). Reduction baseline to intervention 51% central, 18 to 64% across the ensemble (5th to 95th percentile).
- **Receptor results, 2023, central case, AERMET (ERA5 through ONSITE) meteorology, annual mean PM10 from this road only, µg/m³:**

| Receptor | Baseline | Intervention | Difference | Reduction | Difference across assumed ranges (5th / median / 95th) |
|---|---|---|---|---|---|
| R1, 100 m north | 16.9 | 8.6 | 8.3 | 49% | 1.6 / 6.1 / 22.7 |
| R2, 100 m south (downwind of the northerly) | 39.2 | 16.3 | 22.9 | 58% | 4.2 / 15.5 / 53.4 |
| R3, 400 m north | 3.9 | 2.0 | 1.9 | 49% | 0.4 / 1.6 / 6.0 |
| R4, 400 m south | 13.7 | 5.6 | 8.1 | 59% | 1.4 / 5.3 / 19.1 |
| R5, 1,000 m east (500 m beyond the road end) | 2.1 | 0.8 | 1.3 | 62% | 0.2 / 0.8 / 2.7 |
| R6, 800 m north-east | 1.6 | 0.8 | 0.8 | 50% | 0.2 / 0.6 / 2.3 |

All 40 ring and 6 named receptors, 24 h 98th-percentile and maxima: `outputs/aermet_E/receptor_table.csv` (custom-met version `outputs/receptor_table.csv`). Plots: `outputs/fig1` to `fig6`. The ensemble spread is the result of **assumed plausible input ranges, not a confidence interval**.

- **What drives the answer (rank correlation at R2):** the *absolute* difference follows silt content (0.61), the factor for departure from AP-42 (0.49) and traffic (0.37); the *fractional* reduction follows almost only the assumed moisture reached after a water pass (0.86). Source geometry (vehicle height, plume width) changes the median difference by about ±10%, met year by about ±15%: small against the emission inputs.
- **Detectability:** revised and heavily caveated in PHASE0_AUDIT.md section 4: about 3 to 4 months (90 to 120 calendar days) for a central-size effect with reference-grade instruments if the assumptions hold, years for a quarter-size effect or low-cost nodes alone. Planning illustrations, not requirements.

## 3. Conclusions

1. The workflow is demonstrated end to end and is reproducible. It can take real inputs when they exist.
2. Under the stated assumptions a road like this can raise annual-mean PM10 by tens of µg/m³ within 100 m and by about 14 at 400 m downwind, and more frequent watering can cut that by roughly half; at 0.8 to 1 km the road contributes about 2 to 3 µg/m³. That is a statement about the model and the assumptions, not about any real road.
3. **The size of the benefit of watering is dominated by one unmeasured quantity** (how wet the road gets and how fast it dries) and the absolute level by silt, traffic and the emission factor. Moisture and silt sampling would reduce the uncertainty more than any further modelling.
4. Under stated and unmeasured assumptions a field test could see a central-size effect at 100 m in a few months with reference-grade instruments and a paired upwind site; a quarter-size effect would take years, and low-cost PM10 nodes alone would not do it (audit, section 4).

## 4. Go / no-go

| Question | Answer |
|---|---|
| Is a working concentration-modelling workflow demonstrated? | **Yes**, as a technical workflow on a hypothetical road |
| Is any Jharia concentration, benefit or health claim supported? | **No** |
| Go: fund Phase 1 = real-site data collection and a real, non-hypothetical run at Nichitpur | **Go**, conditional on data access (below) |
| Go: public-data work that needs nobody's permission | **Go**, now |
| No-go: integrating this into the public interface | **No-go** until V-MET and V-CONC at one real site pass |
| No-go: exposure, health or heat numbers from these results | **No-go** |

**Unvalidated:** the meteorology at any real site (ERA5 is 0.7 m/s windier than the Ranchi airport observations and has not been compared with a mast at the road); emission factor and silt for any Jharia road; the watering/drying model; the geometry and the volume-source representation near a real road and pit; AERMOD's near-road concentration; every modelled concentration. **Known weaknesses of this build:** ERA5 reanalysis rather than local observations; assumed surface roughness (a large effect); no terrain; W479 warnings in 3.7% of hours; the 0.5 to 2 emission-factor multiplier and the moisture range are guesses; instrument-error assumptions in the power analysis.

**What to measure next, in order of value per effort:** road silt and surface moisture before and after passes (AP-42 Appendices C.1 and C.2); traffic counts and spray logs; a wind and radiation mast at the road; reference-grade PM10 upwind and at 100 and 300 m downwind; then co-located low-cost nodes beside the reference to learn their error for this dust.

## 5. Prioritised next steps

### A. Public-data work (no approval needed; ordered)
1. Extract CMPDI's 2016 on-site hourly meteorology (Cluster V Annexure 7, scanned) and compare with the ERA5 point: first V-MET result.
2. Read the remaining Cluster V annexures and the Annexure 11 mine-wise fire table; read the other BCCL clusters for road studies (Cluster II was a stub); add to the evidence register.
3. Obtain Roy et al. (2021) full text and the EEA guidebook factor table (settles whether NEERI's PM2.5 = 0.5 × PM10 is a factor artefact).
4. Run AERMET properly on an IMD or other station plus a sounding to test how much the derived-ERA5 file differs; try ERA5 pressure-level or direct CDS fields for heat flux.
5. Add the observed-conditions layers of Track A (monitor register, fire areas 2022 to 2024, mine locations) to the platform's data, each dated and labelled, still without the simulation.
6. Extend Phase 0 only where it answers a question: paved-road emissions (AP-42 13.2.1, not read), an OPENPIT source test, a GRAL comparison for low-wind nights.

### B. Field measurement (needs a site and people)
Silt and moisture sampling; mast; reference-grade upwind/downwind PM10; traffic counter; spray log; filter chemistry for source separation; then the alternate-day crossover with the power analysis re-done on the first month of real variability.

### C. Institutional cooperation (draft requests below; **nothing sent**)
1. **NEERI (via BCCL):** per-sample PM10/PM2.5 and chemistry with site coordinates; CMB input/output files and the profile list; the inventory workbook with factors, activity and years behind Table 2.7; which of §4.2 and Figures 4.2/4.3 is final.
2. **BCCL Sijua Area and Block II Area / CMPDI:** current despatch and haul-road records by road for Nichitpur (and Muraidih/Phularitand OCP), road traces, spray schedules; the Cluster II annexures; permission and access for a measurement campaign.
3. **JSPCB:** coordinates and instrument type for the Dhanbad stations; gap history of the Sardar Patel Nagar series.

*Draft text (for the owner to edit and send):* "We are building a public, documented model of air quality around the Jharia coalfield for Dhanbad residents and officials. To avoid inventing inputs, could you share [item], in any form, with its dates and units? We will cite the source, show its limits, and send you what we produce for correction before publishing."

## 6. Constraints honoured
Work is on branch `what-if-air-transport`, committed locally only; nothing merged to main, deployed or pushed in this phase; the tracer prototype and the interface are untouched; no outreach was made.
