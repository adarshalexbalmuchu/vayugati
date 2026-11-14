# Phase 0 technical audit (14 Nov 2026)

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

**Comparison of what the three pipelines do to the result** (annual-mean PM10 from the road, baseline emissions, µg/m³, hours valid in all three pipelines; 2022 and 2023):

| Receptor | custom | AERMET E (ERA5) | E / custom | AERMET S (Ranchi) | S / custom |
|---|---|---|---|---|---|
| R1 100 m N, 2023 | 17.1 | 17.0 | 0.99 | 13.2 | 0.77 |
| R2 100 m S, 2023 | 41.7 | 39.1 | 0.94 | 23.2 | 0.56 |
| R4 400 m S, 2023 | 15.5 | 13.7 | 0.88 | 8.1 | 0.52 |
| R5 1,000 m E, 2023 | 2.7 | 2.2 | 0.80 | 3.2 | 1.18 |
| R2, 2022 | 36.3 | 34.5 | 0.95 | 20.4 | 0.56 |

- **E against custom (same ERA5 inputs): small differences.** Heat flux, friction velocity (rank correlation 0.99) and mixing height (identical in convective hours) agree; the Obukhov length differs in stable hours (median 5.4 m in AERMET against 2.7 m in the custom file) and the mechanical mixing height is a little higher. Near-road receptors move by 1 to 12%, the 1 km receptor by 20 to 29% (it is sensitive to light-wind hours). The causes of the stable-hour difference were not isolated, so we do not claim which implementation is better; the AERMET-processed file is the standard route and is now the primary one.
- **S against E: a factor of about two, driven by the meteorological source, not the processing.** Ranchi observes lower winds than ERA5 at the same point (below), reports calm (below 0.5 m/s) in 31 to 33% of hours, has 2,708 calm or missing hours and lacks a morning sounding on 135 days (only 6,098 of 8,712 hours get boundary-layer values); AERMOD treats calm and missing hours as zero concentration. A plateau airport 124 km away is not Jharia.
- **ERA5 against Ranchi surface observations** (`outputs/era5_vs_ranchi_obs.csv`; this evaluates ERA5 as a product at one station, not at the road): mean wind 2.4 to 2.5 m/s in ERA5 against 1.7 observed (**bias +0.7 m/s, about +44%**), RMSE 1.5 m/s, correlation 0.56 to 0.58; wind direction within 30° in 66 to 69% of hours with wind above 1.5 m/s (median absolute error 19 to 21°); temperature bias -0.2 to 0.0 °C, RMSE 1.5 °C. ERA5 probably over-predicts light-wind ventilation, which would **bias concentrations low** in the model; the size cannot be stated without a local mast.
- **Surface roughness matters more than anything else in the processing** (`outputs/surface_sensitivity.csv`, AERMET-E, 2023): roughness length 0.03, 0.1, 0.3, 0.5 m gives R2 baseline 42.5, 39.2, 31.3, 25.2 µg/m³ and R4 17.5, 13.7, 9.1, 6.6; albedo and Bowen ratio over plausible ranges change it by under 2%. Roughness is not in the ensemble and has no local value: **a gap**.
- **Comparison with local observations: not possible yet.** CMPDI's on-site hourly 2016 series exists in Annexure 7 (scanned; not extracted) and would be the first V-MET check.

## 3. Numerical audit of the reported hypothetical results

Re-run with the AERMET (E) meteorology: R2 (100 m south) annual mean **39.2 µg/m³ baseline, 16.3 intervention, difference 22.9** (earlier custom meteorology: 41.8, 17.1, 24.7). Emissions unchanged: 58.0 t/yr uncontrolled, 28.1 baseline, 13.3 intervention. Ensemble range of the difference at R2: 4.2 / 15.5 / 53.4 (5th / median / 95th percentile).

| Item audited | Finding | Action |
|---|---|---|
| Hourly release profile | traffic on at model-clock 06:00 to 22:00, every one of 364 days, flat; watering passes at the start of the stated hours; **no rest days, shutdowns, shift pattern or monsoon stand-downs** | an assumption, now stated; real data needed |
| Baseline and intervention emissions | arithmetic verified independently. **Nearly half of the baseline control is the rain rule:** with no water passes at all, rain alone gives a mean control of 24.7%, the 2 passes bring it to 51.6%. ERA5 reports at least 0.1 mm in 18.4% of hours (at least 1 mm in 3.7%), which looks like drizzle bias | rain-rule sensitivity added: with a 1 mm/h threshold and ratio 2, baseline control 43.8%, R2 baseline 42.5 (vs 39.2) and difference 26.0 (vs 22.9). **Treat baseline control as soft**; the intervention (76 to 77%) hardly depends on rain |
| 100 m receptor | coordinates verified (0, -100 m from the road centreline, outside the 19 m volume exclusion zone); an analytic line-source cross-check agrees within about 11%, on only 4 to 5 hours | the cross-check is thin; a wind-tunnel or measurement comparison is not available |
| Uncertainty assumptions | the central case is **not** the median (66th percentile of the difference) because inputs are log-uniform; the ensemble is stable (5th to 95th: 4.3 to 4.6 / 16.4 to 16.9 / 56.7 to 61.5 across 1,000 to 6,000 members and four seeds). The ranges are assumed and independent; **roughness length, wind-speed bias and the rain rule are not in the ensemble** | documented; these three are the next additions |
| Silt content | AP-42 8.4% is a US coal haul-road mean; the ensemble spans the AP-42 site range 2.8 to 18% | needs a site sample |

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

Roughly, a central-size effect would take about **3 to 4 months (about 90 to 120 calendar days)** with reference-grade instruments **if the assumptions hold**, half-size effects about 1 to 1.5 years, quarter-size effects several years, and low-cost PM10 nodes alone would need years even at the central effect. **These are planning illustrations of how sensitive the answer is, not field-test requirements**; real variability at a purpose-sited pair, the true effect size and the instrument error must be measured first.

## 5. Unverified scientific assumptions (ranked by effect on the answer)

1. Emission factor: AP-42 Eq 1a with US silt; Jharia silt and the factor's applicability are untested (CMPDI uses 530 g/VKT, 0.63 of ours).
2. The watering/drying law and the post-pass moisture (it alone sets the fractional benefit, rank correlation 0.86).
3. Roughness length and wind speed bias (section 2): each moves the result by tens of per cent.
4. Traffic: the 94 round trips a day, the 364-day schedule, and that this road carries that share of Nichitpur coal.
5. The ERA5 point (23.75 N, 86.5 E) represents the road; no local mast.
6. AERMOD volume-source representation and flat terrain near a real pit and haul road.
7. The rain rule and ERA5 drizzle.
8. Instrument errors and pair noise in the power calculation.

## 6. Next milestones

**Modelling (public data, no approval needed):** (a) extract CMPDI's 2016 on-site meteorology and run the first V-MET comparison against ERA5 and the AERMET files; (b) add roughness length, wind-speed bias and the rain rule to the ensemble; (c) check ERA5 against more stations (Asansol, Durgapur, Purulia if hourly data exist) and consider a WRF-MMIF run for the winter and summer windows NEERI used; (d) re-run once the Nichitpur road, traffic and spray data arrive, and drop "hypothetical" only for the inputs actually supplied.
**Field-data milestone (needs BCCL access):** one month of paired measurements at a purpose-sited upwind/downwind pair with a wind and radiation mast, silt and moisture samples, traffic counts and spray logs; its purpose is to measure the real pair noise, the real moisture-drying behaviour and the real emission rate, after which a V-CONC test and the power calculation can be redone on real numbers.
**Requests:** drafts in [DATA_REQUEST_DRAFTS.md](DATA_REQUEST_DRAFTS.md) (unsent); Nichitpur evidence in [NICHITPUR_EVIDENCE.md](NICHITPUR_EVIDENCE.md).

## 7. How this fits the wider product
The Nichitpur PM10 experiment is one component of Vayu Gati's environmental intelligence system. Track A (observed conditions), Track B (intervention simulation) and Track C (exposure, health, heat) remain as in the feasibility document; no UI and no health step was started.
