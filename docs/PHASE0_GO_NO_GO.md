# Phase 0 results, go/no-go and next steps (14 Nov 2026)

Code, inputs and outputs: [experiments/phase0_haul_road/](../experiments/phase0_haul_road/README.md). Everything below is about a **hypothetical** 1 km haul road (Nichitpur-scale traffic, invented geometry). **No number here is a Jharia result.**

## 1. Did the model actually run?

Yes. AERMOD v26135, compiled by us with gfortran, ran 17 cases (15 unit-emission runs of 8,736 hours each, 2 runs with hourly emissions) in about 9 to 12 seconds each; the whole pipeline reproduces in about 3 minutes (`scripts/run_all.sh`). Checks that passed: our build reproduces EPA's sample-run output on all 624 dated result lines; a run with hourly emissions equals the rescaled unit run to 1e-5 in annual mean; the plume goes to the downwind side (more than 97% of northerly hours); no receptor lies inside the source exclusion zone (a test caught on-road receptors in a first version, which were removed); 8 of 8 tests pass. **Not checked:** anything against a measurement.

## 2. The experiment

- **Change tested:** water passes on the road piece, baseline 2 a day (09 and 15 h) versus intervention 7 a day (06 to 18 h every 2 h); both cases include rain resetting the road surface.
- **Meteorology:** ERA5 hourly, 2022, 2023, 2025 (primary 2023); mean wind about 2.2 m/s, calm (below 0.5 m/s) 1.4 to 1.9% of hours; stable 53%, unstable 44%, neutral 3%; rain 981 to 1,503 mm a year at the point.
- **Emissions (PM10 from the road piece, t/yr):** no control 58 (ensemble 13 to 127); baseline 28 (6 to 69); intervention 13 (3 to 39). Reduction baseline to intervention 51% central, 18 to 64% across the ensemble (5th to 95th percentile).
- **Receptor results, 2023, central case, annual mean PM10 from this road only, µg/m³:**

| Receptor | Baseline | Intervention | Difference | Reduction | Difference across assumed ranges (5th / median / 95th) |
|---|---|---|---|---|---|
| R1, 100 m north | 17.1 | 8.7 | 8.4 | 49% | 1.7 / 6.3 / 23.2 |
| R2, 100 m south (downwind of the northerly) | 41.8 | 17.1 | 24.7 | 59% | 4.5 / 16.4 / 56.6 |
| R3, 400 m north | 4.0 | 2.0 | 2.0 | 49% | 0.5 / 1.7 / 6.5 |
| R4, 400 m south | 15.5 | 6.3 | 9.3 | 60% | 1.6 / 6.0 / 21.2 |
| R5, 1,000 m east (500 m beyond the road end) | 2.7 | 1.0 | 1.7 | 64% | 0.3 / 1.1 / 3.7 |
| R6, 800 m north-east | 1.7 | 0.85 | 0.85 | 50% | 0.2 / 0.7 / 2.5 |

All 40 ring and 6 named receptors, 24 h 98th-percentile and maxima: `outputs/receptor_table.csv`. Plots: `outputs/fig1` to `fig6`. The ensemble spread is the result of **assumed plausible input ranges, not a confidence interval**.

- **What drives the answer (rank correlation at R2):** the *absolute* difference follows silt content (0.61), the factor for departure from AP-42 (0.49) and traffic (0.37); the *fractional* reduction follows almost only the assumed moisture reached after a water pass (0.86). Source geometry (vehicle height, plume width) changes the median difference by about ±10%, met year by about ±15%: small against the emission inputs.
- **Detectability (modelled signal against observed belt variability):** see SIMULATION_ARCHITECTURE_V2 section 8. About 71 exposed days (about 91 calendar days) for an alternate-day crossover with reference-grade PM10 at 100 m if the effect is as central; about 684 days if a quarter as large; low-cost nodes need about 3 to 4 times as many.

## 3. Conclusions

1. The workflow is demonstrated end to end and is reproducible. It can take real inputs when they exist.
2. Under the stated assumptions a road like this can raise annual-mean PM10 by tens of µg/m³ within 100 m and by about 15 at 400 m downwind, and more frequent watering can cut that by roughly half; at 0.8 to 1 km the road contributes about 2 to 3 µg/m³. That is a statement about the model and the assumptions, not about any real road.
3. **The size of the benefit of watering is dominated by one unmeasured quantity** (how wet the road gets and how fast it dries) and the absolute level by silt, traffic and the emission factor. Moisture and silt sampling would reduce the uncertainty more than any further modelling.
4. A field test could see a central-size effect at 100 m in a few months with reference-grade instruments and a paired upwind site; it could not see a quarter-size effect in practice, and low-cost PM10 nodes alone would not do it.

## 4. Go / no-go

| Question | Answer |
|---|---|
| Is a working concentration-modelling workflow demonstrated? | **Yes**, as a technical workflow on a hypothetical road |
| Is any Jharia concentration, benefit or health claim supported? | **No** |
| Go: fund Phase 1 = real-site data collection and a real, non-hypothetical run at Nichitpur | **Go**, conditional on data access (below) |
| Go: public-data work that needs nobody's permission | **Go**, now |
| No-go: integrating this into the public interface | **No-go** until V-MET and V-CONC at one real site pass |
| No-go: exposure, health or heat numbers from these results | **No-go** |

**Unvalidated:** the meteorology at any real site (ERA5 not compared with a mast; AERMET not run); emission factor and silt for any Jharia road; the watering/drying model; the geometry and the volume-source representation near a real road and pit; AERMOD's near-road concentration; every modelled concentration. **Known weaknesses of this build:** derived (not observed) heat flux; no terrain; W479 warnings in 3.7% of hours; the 0.5 to 2 emission-factor multiplier and the moisture range are guesses; instrument-error assumptions in the power analysis.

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
