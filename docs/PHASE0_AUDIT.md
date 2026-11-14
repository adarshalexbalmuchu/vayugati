# Phase 0 technical audit (14 Nov 2026)

> **Status (owner decision, 14 Nov 2026):** the Phase 0 modelling is a completed engineering feasibility exercise, not an evaluated environmental model. Next milestone: NICHITPUR_FIELD_PLAN.md (removed 14 Nov 2026, kept in git history up to commit edc3cb7).

Scope: the hypothetical 1 km haul-road experiment in [experiments/phase0_haul_road/](../experiments/phase0_haul_road/README.md). Written for the project owner and technical reviewers. It states what has been demonstrated, what was wrong and is now fixed, what remains unverified, and the next milestone. **No number here is a Jharia result.**

## 1. What has actually been demonstrated

| Claim | Evidence | Status |
|---|---|---|
| AERMOD (v26135) compiled by us reproduces EPA's sample run | 624 of 624 dated result lines identical (`outputs/epa_benchmarks.csv`, `scripts/11_epa_benchmarks.py`) | **demonstrated** |
| AERMET (v26135) compiled by us reproduces EPA's sample run | SFC 9,217 of 9,217 lines identical; PFL 119,808 of 119,808 lines identical token by token | **demonstrated** |
| Rescaling a unit-emission run equals a direct run with hourly emissions | max relative difference in annual mean 9e-6 (AERMET meteorology), 1e-5 (earlier custom meteorology) | **demonstrated** |
| The emission series is arithmetically what the stated model says | an independent scalar-loop recomputation matches every hour (0.0 g/s difference); uncontrolled total equals the closed form 2 × 94 × 364 km × 847 g/VKT = 58.0 t/yr | **demonstrated** (arithmetic only) |
| The plume goes to the right side and the right order of magnitude | 100 m south receptor exceeds the north one in over 97% of northerly hours; against an analytic Gaussian line source (Briggs rural neutral sigma-z, initial sigma-z from the volume set-up) AERMOD is 0.89 to 0.90 times the analytic value, **but only 4 to 5 near-neutral hours qualify** | plausibility only |
| Meteorology processed by the documented AERMET workflow | section 2 | **demonstrated for the ERA5-ONSITE and NWS pathways**, with caveats |
| Any real-world accuracy | none: no measurement was compared with any modelled concentration | **not demonstrated** |

## 2. Meteorology: the highest-priority issue

**Pathways now run through the real AERMET** (`scripts/08_aermet.py`, `09_met_comparison.py`):
- **E:** ERA5 hourly (10 m wind, 2 m temperature, shortwave radiation as insolation, cloud cover as sky cover, pressure, rain, ERA5 boundary-layer height as ONSITE mixing height) written as AERMET ONSITE data, processed by Stage 1 and Stage 2 with surface characteristics albedo 0.2, Bowen ratio 1.0, roughness 0.1 m (assumed; AERSURFACE does not cover India). No NWS surface data, no sounding.
- **S (standard NWS workflow):** ISHD hourly surface observations from Ranchi (Birsa Munda, WMO 427010, 124 km away, about 650 m elevation) and IGRA soundings from Ranchi (00 UTC, 05:30 IST, about 63% of days), with `METHOD REFLEVEL SUBNWS`, same surface characteristics.
- **Custom:** the earlier own conversion, kept for comparison only.

**A bug found and fixed on the way.** Setting the AERMET ONSITE time adjustment to the India value shifted the data 12 hours (AERMET applied it on top of the model clock); the first comparison was therefore invalid. Fixed (ONSITE location time adjustment 0, since the data are already in the model clock) and a regression test added (the SFC wind must equal the ERA5 wind in the same hour).

**Verification of AERMET inputs and outputs.** Variables read and used (checked in the AERMET reports and the SFC): wind speed and direction, temperature, pressure (used), cloud (as tenths) and insolation, ERA5 mixing height (SFC ZIC equals ERA5 height, capped at AERMET's 4,000 m), precipitation. AERMET notes that "solar angle approach" is used for stability (no Obukhov length supplied), resets sensible heat flux to 0.1 W m⁻² when it computes a non-positive flux in a convective hour (28 such hours in 2023), and caps the convective boundary-layer height at its 4,000 m ceiling in 28 hours (ERA5 gave more). The E file has 8,717 of 8,736 hours with boundary-layer values; 42 calm hours (below the 0.3 m/s threshold). AERMOD read the files without errors.

**Comparison of the three pipelines under consistent valid-hour coverage** (`outputs/met_pipeline_comparison.csv`). A pipeline-to-pipeline comparison is only fair on hours where all three have usable meteorology. AERMOD returns zero for calm and missing hours, so a pipeline with more of them looks "cleaner" even if its dispersion is not. The first version of this table compared annual means with Ranchi's calm and missing hours counted as zeros, and reported a factor of two that was largely a **coverage artefact**; it is replaced. Hours valid in all three pipelines (non-calm wind, boundary-layer parameters present): **5,780 of 8,736 in 2023 (66%) and 5,937 in 2022**, limited by the Ranchi file. Mean over those hours, baseline emissions, µg/m³ (these are valid-hour means, not annual means):

| Receptor | custom | AERMET E (ERA5) | E / custom | AERMET S (Ranchi) | S / custom |
|---|---|---|---|---|---|
| R1 100 m N, 2023 | 16.9 | 16.7 | 0.99 | 19.9 | 1.18 |
| R2 100 m S, 2023 | 31.3 | 30.0 | 0.96 | 34.9 | 1.11 |
| R4 400 m S, 2023 | 10.7 | 9.7 | 0.91 | 12.2 | 1.14 |
| R5 1,000 m E, 2023 | 1.6 | 1.5 | 0.90 | 4.8 | 2.92 |
| R2, 2022 | 26.7 | 25.8 | 0.96 | 29.7 | 1.11 |

- **E against custom (same ERA5 inputs): small differences (0 to 10%).** Heat flux, friction velocity (rank correlation 0.99) and mixing height (identical in convective hours) agree; the Obukhov length differs in stable hours (median 5.4 m in AERMET against 2.7 m in the custom file) and the mechanical mixing height is a little higher. The causes were not isolated, so we do not claim which implementation is better; the AERMET-processed file is the standard route and is primary.
- **S against E, on the same valid hours: Ranchi gives 11 to 18% higher near-road values** (lighter winds and a different direction distribution per valid hour), and 2.9 times at the 1,000 m east receptor (direction-sensitive). The earlier "factor of two lower" came from coverage: the Ranchi file has 31 to 33% calm reports and no morning sounding on 135 days (2023), so only 66% of hours are usable and AERMOD's annual mean over all hours (23.2 against 39.2 µg/m³ at R2) counts the rest as zero. **A standard NWS-only run therefore cannot give an annual mean without a policy for calm and missing hours**; that, not dispersion, is the main difference between the pipelines. A plateau airport 124 km away is still not Jharia.

- **ERA5 against Ranchi surface observations** (`outputs/era5_vs_ranchi_obs.csv`; this evaluates ERA5 as a product at one station, not at the road): mean wind 2.4 to 2.5 m/s in ERA5 against 1.7 observed (**bias +0.7 m/s, about +44%**), RMSE 1.5 m/s, correlation 0.56 to 0.58; wind direction within 30° in 66 to 69% of hours with wind above 1.5 m/s (median absolute error 19 to 21°); temperature bias -0.2 to 0.0 °C, RMSE 1.5 °C. ERA5 probably over-predicts light-wind ventilation, which would **bias concentrations low** in the model; the size cannot be stated without a local mast.
- **Surface roughness matters more than anything else in the processing** (`outputs/surface_sensitivity.csv`, AERMET-E, 2023): roughness length 0.03, 0.1, 0.3, 0.5 m gives R2 baseline 42.5, 39.2, 31.3, 25.2 µg/m³ and R4 17.5, 13.7, 9.1, 6.6; albedo and Bowen ratio over plausible ranges change it by under 2%. Roughness is not in the ensemble and has no local value: **a gap**.
- **Comparison with local observations:** see section 2b (CMPDI 2016 summary against ERA5).

## 2b. CMPDI 2016 on-site meteorology against ERA5 (`scripts/14_cmpdi_met_vs_era5.py`, `outputs/cmpdi_vs_era5*.csv`)

**What the data are.** CMPDI's 2017 road-dust study (Cluster V, Annexure 7; job 094214112) reports a micro-meteorological station on the **roof of the BCCL Dugda Guest House**, hourly records of temperature, humidity, wind speed and direction, cloud cover and rainfall, **1 January to 31 March 2016** (91 days; the wind-rose figure caption says 15 January). **Only summaries are published**: a seasonal speed-by-direction frequency table (Table 1.2) and text statistics. The hourly series is not in the report, so matching "dates, times and locations" can be done only at the level of the whole period, not hour by hour. Dugda is about 23.76 N, 86.15 E from public sources (the guest-house coordinates are not given), about 20 km west of Nichitpur. Mounting height, instrument type and starting threshold, exposure and calibration are not stated. Internal inconsistencies: the text gives calm as "45% of time", Table 1.2 gives 48.40%; Table 1.2 has no entries between 0.5 and 0.6 m/s. Mean pressure 732.3 mmHg (976 hPa) is about 13 hPa below ERA5's (989 to 990 hPa) at the same latitude, which is not explained (a higher site, a roof instrument, or an offset).

**Comparison (ERA5 for 1 Jan to 31 Mar 2016; the Dugda and Nichitpur points fall in the same ERA5 cell, so results are identical):**

| Quantity | CMPDI roof station | ERA5 |
|---|---|---|
| Mean wind speed | 0.69 m/s | 2.0 m/s |
| Calm (below 0.5 m/s) | 48.4% | 2.7% |
| 0.6 to 1.5 / 1.6 to 3.5 / above 3.5 m/s | 37.3 / 14.0 / 0.15% | 25.2 / 66.1 / 6.0% |
| Highest hourly wind | 13.2 m/s | 6.5 m/s |
| Direction | NW 15.7%, W 11.5%, NE 4.7% | NW, WNW, NNW most frequent; shape overlap with CMPDI 0.65 (rank correlation 0.63) |
| Highest / lowest temperature | 39.3 / 6.2 °C | 38.4 / 6.9 °C |
| Daily mean relative humidity | 32 to 65% | 30 to 87% |
| Rainfall in the period | 94.5 mm | 49.0 mm |

**Reading it.** Temperature and the prevailing quarter (north-west) agree; **wind speed does not: ERA5 is about 2.9 times windier on average and has almost no calms**, and ERA5 rainfall is about half the recorded. The CMPDI station is a roof-top instrument of unknown exposure and starting threshold in a built-up area, so it may under-read free-stream wind; ERA5 is a 25 km average that smooths local lulls. **Neither is a ground truth for a haul road**, and this comparison is **not used as a correction**. It does show that ERA5 may over-ventilate near-surface stagnation (two independent stations, Ranchi +44% and Dugda about +190%, point the same way, with very different exposure), which is why the wind-speed factor below spans 0.35 to 1.3 as a scenario. It also means that in this season a large part of the hours would be calm for AERMOD, which gives no concentration in calm hours although real concentrations build up then: the model is **least reliable in exactly the conditions when dust accumulates**. Interannual context: ERA5 Jan to Mar 2023 has the same wind statistics as 2016 (2.0 m/s, 3.1% calm).

## 3. Numerical audit of the reported hypothetical results

Re-run with the AERMET (E) meteorology: R2 (100 m south) annual mean **39.2 µg/m³ baseline, 16.3 intervention, difference 22.9** (earlier custom meteorology: 41.8, 17.1, 24.7). Emissions unchanged: 58.0 t/yr uncontrolled, 28.1 baseline, 13.3 intervention. Ensemble range of the difference at R2: 4.2 / 15.5 / 53.4 (5th / median / 95th percentile).

| Item audited | Finding | Action |
|---|---|---|
| Hourly release profile | traffic on at model-clock 06:00 to 22:00, every one of 364 days, flat; watering passes at the start of the stated hours; **no rest days, shutdowns, shift pattern or monsoon stand-downs** | an assumption, now stated; real data needed |
| Baseline and intervention emissions | arithmetic verified independently. **Nearly half of the baseline control is the rain rule:** with no water passes at all, rain alone gives a mean control of 24.7%, the 2 passes bring it to 51.6%. ERA5 reports at least 0.1 mm in 18.4% of hours (at least 1 mm in 3.7%), which looks like drizzle bias | rain-rule sensitivity added: with a 1 mm/h threshold and ratio 2, baseline control 43.8%, R2 baseline 42.5 (vs 39.2) and difference 26.0 (vs 22.9). **Treat baseline control as soft**; the intervention (76 to 77%) hardly depends on rain |
| 100 m receptor | coordinates verified (0, -100 m from the road centreline, outside the 19 m volume exclusion zone); an analytic line-source cross-check agrees within about 11%, on only 4 to 5 hours | the cross-check is thin; a wind-tunnel or measurement comparison is not available |
| Uncertainty assumptions | the central case is **not** the median (66th percentile of the difference) because inputs are log-uniform; the ensemble is stable (5th to 95th: 4.3 to 4.6 / 16.4 to 16.9 / 56.7 to 61.5 across 1,000 to 6,000 members and four seeds). The ranges are assumed and independent; roughness length, wind-speed scaling and the rain rule were not in this ensemble | now covered by the scenario design in section 3b; the ensemble is reclassified as an exploratory range sample |
| Silt content | AP-42 8.4% is a US coal haul-road mean; the ensemble spans the AP-42 site range 2.8 to 18% | needs a site sample |

## 3b. Is the hypothetical result robust to plausible modelling choices? (`scripts/15_sensitivity.py`, `outputs/sensitivity/`)

**Design.** A deterministic factorial of **physically plausible scenarios**, not a probability model: 4 wind-speed scalings (0.35, 0.7, 1.0, 1.3 times ERA5, applied before AERMET; direction unchanged) × 4 roughness lengths (0.03, 0.1, 0.3, 0.5 m) [each of these 16 needs its own AERMET and AERMOD run] × 4 rain rules (as used; 1 mm/h with ratio 3; 1 mm/h with ratio 2; ignored) × 3 post-pass moisture levels (ratio 1.5, 3, 5) × 3 drying-rate multipliers (0.5, 1, 2) × 3 silt contents (2.8, 8.4, 18%) × 3 traffic levels (43, 94, 120 round trips a day): 5,184 cells at each of three receptors, 2023 meteorology, base source geometry. **Every combination is evaluated, so no independence between inputs is assumed**, and no cell is more probable than another. The wind scaling is a scenario, **not a correction**: the Ranchi (+44%) and CMPDI-Dugda (about +190%) comparisons motivate the range but neither sets a value for Nichitpur. Valid-hour coverage: 95.0 to 99.6% of hours per scenario; 8,303 hours (95%) valid in all 16; restricting each scenario to those common hours changes the annual means by -8% to +5%.

**One input at a time around the reference** (R2, 100 m south; reference: 39.2 baseline, 16.3 intervention, 22.9 difference, 58% reduction):

| Input (range) | Baseline, µg/m³ | Difference, µg/m³ | Fractional reduction |
|---|---|---|---|
| Wind scaling 1.3 to 0.35 | 27.8 to 83.5 | 16.1 to 48.6 | 58 to 58% (no change) |
| Roughness 0.5 to 0.03 m | 25.2 to 42.5 | 14.5 to 24.9 | 58 to 59% |
| Rain rule (as used to ignored) | 39.2 to 43.0 | 22.9 to 26.6 | 58 to 62% |
| Post-pass moisture ratio 5 to 1.5 | 26.3 to 57.8 | 17.6 to 10.4 | 67 to 18% |
| Drying-rate multiplier 0.5 to 2 | 24.3 to 55.9 | 9.1 to 34.1 | 38 to 61% |
| Silt 2.8 to 18% | 14.6 to 77.8 | 8.5 to 45.5 | 58% (no change) |
| Round trips 43 to 120 | 17.6 to 50.5 | 10.2 to 29.6 | 58 to 59% |

**Envelope** (R2): over the whole design the baseline spans **1.0 to 416 µg/m³** (10th to 90th percentile of cells 7.8 to 129; max/min 410) and the intervention difference **0.5 to 236**; meteorology alone (wind and roughness, emissions at reference) gives a baseline of 16 to 88 (a factor 5.5; at 400 m a factor 10), emission and control inputs alone (meteorology at reference) 2.4 to 181 (a factor 76). Two coherent corners: **dusty, poorly ventilated, little control** (wind 0.35, roughness 0.03, no rain credit, moisture 1.5, drying ×2, silt 18%, 120 trips) gives 416 baseline, 337 intervention, difference 80, reduction 19%, and 137 t/yr of emission; **damp, well ventilated, rough, little traffic** gives 1.0, 0.5, 0.5 and 1.9 t/yr. Corners are bounds on the design, not forecasts.

**Shares of variance in the design** (log scale, balanced design: a property of the chosen levels, not of reality): baseline at R2: silt 41%, traffic 17.5%, wind scaling 16.4%, post-pass moisture 10.3%, drying rate 8.4%, roughness 3.0%, rain rule 0.1%, all pairwise interactions under 3% (the model is nearly multiplicative); intervention difference: silt 38%, traffic 16.5%, drying rate 15.9%, wind 15.3%, moisture 6.4%, roughness 3.0%; **fractional reduction: post-pass moisture 87%, drying rate 9%, everything else about 0%**.

**How to read these results: structure versus measurement.** The findings below separate what follows from the mathematical structure of the model from what a measurement could support. **None of the "robust" items is independent validation of watering effectiveness.**
- **Follows from model structure (by construction):** (i) the intervention lowers road PM10 in all 5,184 cells because the model *defines* watering as a reduction in emission (control efficiency is never negative and the intervention has more passes); (ii) the fractional reduction barely changes with meteorology (57 to 59%) because modelled concentration is linear in the hourly emission, so meteorology can only change it through the match between spray hours and hourly dispersion; (iii) the downwind side exceeding the upwind side and the fall with distance follow from the ERA5 wind direction and AERMOD's plume geometry (R2 over R1 at the envelope minimum, median and maximum: 16/9.5, 41/20, 88/68). These are checks that the code behaves as designed, not findings about a road.
- **Not robust (the absolute numbers):** the absolute concentration and difference (two orders of magnitude over the plausible space; meteorology alone a factor 5 to 10), and the fractional benefit itself, which depends on the *assumed* road-moisture response (15 to 77%).
- **Supported by measurement:** none of the Phase 0 outputs. The accessible Indian evidence does not change this (INDIAN_ROAD_DUST_EVIDENCE.md).
- Dependence: wind speed and roughness are physically linked at a real site (a rough, sheltered site has lower wind), and silt, moisture, drying and traffic are linked through how the road is run; the factorial and the two corners cover these combinations, but the **share-of-variance numbers say nothing about real-world correlation**.

**Scenario sensitivity versus probabilistic ensemble.** A probabilistic ensemble needs a distribution backed by evidence for each input. None exists yet:

| Input | Evidence available | Supports a distribution? |
|---|---|---|
| Silt | AP-42: site means 2.8 to 18% (mean 8.4) at 3 US coal-mine sites, 21 samples | No (US, few sites; nothing for Jharia) |
| Traffic | Nichitpur despatch for 3 years 2013 to 16 (HIST) | No (3 values, old) |
| Wind scaling | ERA5 against Ranchi (+44%) and Dugda roof (+190%) | No (two non-comparable stations; neither at the road) |
| Roughness | land-use classes only | No (no local value) |
| Rain rule, moisture, drying | none (AP-42 gives a response curve, no drying law) | No |
| Interannual meteorology | 3 years (2022, 2023, 2025) | No (n = 3) |

**Consequence:** the earlier "ensemble" (uniform and log-uniform sampling of assumed ranges, 5th to 95th percentiles) is **reclassified as an exploratory range sample**; its percentiles are not likelihoods, and no figure here should be quoted as a confidence or credible interval. A probabilistic ensemble can be built only after the measurements listed in section 6.

## 4. The statistical power calculation (the "three months" and "871 days" claims)

**Those two figures are withdrawn as stated.** Review of the earlier calculation (`07_detectability.py`):
1. It used the standard deviation of the *within-day* baseline-minus-intervention difference as the signal's variability. In an alternate-day comparison the noise is the variability of the increment *within each arm* (met-driven), which is larger (24.7 against 18.0 µg/m³ here).
2. The noise terms (instrument error 10% or 35% of the reading, pair noise equal to the observed between-station SD) were assumptions, not varied, and partly double count (the between-station SD of regulatory monitors already contains instrument error and local sources).
3. The "quarter effect" was an arbitrary scaling; observed variability comes from nine regulatory stations in other land uses, not from a purpose-sited pair 100 to 300 m apart.
4. The serial-correlation inflation (lag-1 0.58) and the conversion to calendar days (about 79% of days are downwind at 100 m south) were applied but the days are only illustrative.

**Revised, with the assumptions explicit** (`outputs/aermet_E/audit_power.csv`): two-sided 5% test, 80% power, effect = central modelled daily difference on days with at least 5 µg/m³ from the road at 100 m south (28.9 µg/m³), exposed days needed in total:

| Design and noise | central effect | half | quarter |
|---|---|---|---|
| Alternate-day, reference-grade (10% error assumed), pair noise as observed (23 µg/m³) | 97 | 371 | 1,455 |
| same, analysis adjusted by the model (residual met noise 30% of the increment, assumed) | 70 | 262 | 1,016 |
| same, pair noise half as large (purpose-sited pair, assumed) | 69 / 42 | 258 / 149 | 1,003 / 563 |
| Low-cost nodes (35% error assumed), pair noise as observed | 282 / 255 | 927 / 817 | 3,346 / 2,907 |

Roughly, a central-size effect would take about **3 to 4 months (about 90 to 120 calendar days)** with reference-grade instruments **if the assumptions hold**, half-size effects about 1 to 1.5 years, quarter-size effects several years, and low-cost PM10 nodes alone would need years even at the central effect. The central effect used here is one cell of a design whose difference at R2 spans 0.5 to 236 µg/m³ (section 3b), so the required duration could be far shorter or far longer. **These are planning illustrations of how sensitive the answer is, not field-test requirements**; real variability at a purpose-sited pair, the true effect size and the instrument error must be measured first.

## 5. Which uncertainties dominate, and what can reduce them

Ranked by effect on the **absolute** concentration (variance shares and spans above) and on the **fractional benefit**:

| Rank | Uncertainty | Effect | Reducible from public records? | Needs field measurement? |
|---|---|---|---|---|
| 1 | Road silt content (and the AP-42 applicability) | baseline ×0.37 to ×2.0; 38 to 41% of design variance | **searched, not resolved**: the two priority Indian papers are not readable in full, the one readable Jharia value (20.4%) is not comparable with AP-42 silt (INDIAN_ROAD_DUST_EVIDENCE.md); only a central range of about 4 to 8% (460 to 850 g/VKT, bracketing CMPDI's 530) is defensible, and the 2.8 to 18% range is not narrowed | **yes**: silt sampling (AP-42 App. C.1, C.2) |
| 2 | Traffic on this road (trips, hours, rest days, share of coal) | ×0.45 to ×1.3; 16 to 18% | partly: BCCL weighbridge records by request; Annexure 3 | counts to confirm |
| 3 | Wind speed at the road (ERA5 bias) | ×0.7 to ×2.1; 15 to 16% | **partly**: CMPDI 2016 hourly series (request), other stations; ERA5 bias maps | **yes**: a mast at the road |
| 4 | Road-moisture behaviour after watering (post-pass moisture and drying) | decides the fractional benefit (15 to 77%; 87% of its variance); difference ×0.4 to ×1.5 | no (no data exist) | **yes**: moisture sampling before and after passes, spray logs |
| 5 | Surface roughness | ×0.64 to ×1.09; 3% | **yes**: land-use classification and AERMET/AERSURFACE-type guidance for the land cover around the site | a site description |
| 6 | Rain rule and ERA5 drizzle | ≤ ×1.1 baseline, up to +16% on the difference | **yes**: rain gauges (IMD, CMPDI 2016 gauge: 94.5 mm vs ERA5 49 mm) | optional gauge |
| 7 | Geometry, vehicle height, receptor placement | ±10% | partly | survey |
| 8 | AERMOD near-road and calm-hour behaviour | unquantified; calm hours give no concentration | no | **yes**: paired measurements |

**What cannot be known without measurement:** the real emission rate and its control (ranks 1, 2, 4), the real wind at the road (3) and whether AERMOD reproduces the near-road increment (8).

## 6. Minimum field data before the method is applied to Nichitpur, and next milestones

**Minimum set** (without all of these, any Nichitpur number would be unconstrained by data):
1. **Road facts:** route, length, surface and width on a surveyed trace; trips by month from weighbridge records; operating hours and rest days; spray schedule and volumes.
2. **Emission inputs measured:** road-surface silt samples (several, along the route) and surface moisture before and after water passes (several cycles, hot and cool days).
3. **Wind and radiation:** a mast at the road for at least a month (10 m wind, temperature, solar radiation, rain), to fix the wind scaling and calm frequency and to replace ERA5 in the model.
4. **Concentration pair:** reference-grade (or co-located and calibrated) PM10 at an upwind site and one or two downwind sites 100 to 300 m away, same month, to test whether the modelled increment is reproduced and to measure the real pair noise.
5. **Competing sources:** a survey (Sendra Bansjora 1.0 km, East Bassuriya 1.5 km, Tetulmari 1.8 km, the Bansjora siding, rail, brick kilns) and wind-sector analysis plan.

**Public-record steps first (no approval needed):** (a) request the CMPDI 2016 hourly series (draft A item 5) and re-do the comparison hour by hour; (b) search for published silt and road-dust measurements on Indian coal haul roads; (c) land-cover-based roughness for the Nichitpur surroundings; (d) check ERA5 wind against more stations; (e) only then decide whether any scenario range can be narrowed enough to justify a probabilistic treatment.

**Modelling next:** a WRF-MMIF run for comparison with ERA5; a GRAL or other engine test for low-wind nights; a calm-hour treatment; extend to PM2.5 only after PM10 passes its gates.

## 7. How this fits the wider product
The Nichitpur PM10 experiment is one component of Vayu Gati's environmental intelligence system. Track A (observed conditions), Track B (intervention simulation) and Track C (exposure, health, heat) remain as in the feasibility document; no UI and no health step was started.
