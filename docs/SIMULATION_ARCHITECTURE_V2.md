# Simulation architecture, version 2 (14 Nov 2026)

Supersedes the technical sections of [WHAT_IF_ARCHITECTURE.md](WHAT_IF_ARCHITECTURE.md) (decisions on tiers and the claim ladder there still stand; its validation thresholds and its 6 to 8% argument do not). The frozen tracer prototype stays as a dev-only transport illustration: **no source-specific concentrations are ever taken from it.** Evidence labels as in [JHARIA_FEASIBILITY.md](JHARIA_FEASIBILITY.md); evidence and sources in [EVIDENCE_REGISTER.md](EVIDENCE_REGISTER.md).

## 1. Separation of parts

| Part | Holds | Never holds |
|---|---|---|
| Emissions | source geometry, activity, emission factors, control efficiency, as hourly rates with their uncertainty | meteorology, concentrations |
| Meteorology | hourly surface and profile data in the form the dispersion model reads, with its provenance | emissions |
| Dispersion | the engine and its run settings; output is concentration per unit emission (chi/Q) | emission assumptions |
| Scenarios | a named change to emissions inputs (and only that) with the base case | new physics |
| Observations | monitors, filters, activity logs, sensors, each with instrument and uncertainty | model output |
| Evaluation | gates V-MET, V-EMI, V-CONC, V-CAUSAL, each on **independent** data | tuning |

In code: `p0lib.emission_series` (emissions and scenarios), `p0lib.boundary_layer`/`write_met` (meteorology), `03_run_unit.py` (dispersion), `05_ensemble.py` (combination), `07_detectability.py` (observation-facing design). The unit tests check the seams (for example that rescaled unit runs equal a direct run).

## 2. What AERMOD and its pre-processors actually require (checked against the EPA user guide and source, v26135)

- **AERMOD does not read ERA5 or any reanalysis directly.** It reads formatted ASCII surface (SFC) and profile (PFL) files "preprocessed by AERMET" (user guide, met-data section). The SFC file carries, each hour: sensible heat flux, friction velocity, convective velocity scale, vertical potential temperature gradient, convective and mechanical mixing heights, Monin-Obukhov length, roughness, Bowen ratio, albedo, reference wind speed, direction and heights, temperature, precipitation code and rate, humidity, pressure, cloud cover. AERMOD also checks an AERMET version string in the header.
- **Three legitimate ways to make those files:** (i) AERMET with surface observations and an upper-air sounding (standard, needs station data); (ii) MMIF from a prognostic model such as WRF (what NEERI used, WRF 3.9 at 12 and 4 km); (iii) a purpose-built conversion. **Phase 0 now uses AERMET itself**: pathway E feeds ERA5 to AERMET as ONSITE data (ERA5 boundary-layer height as ONSITE mixing height), and pathway S runs the standard NWS workflow (ISHD surface + IGRA sounding, Ranchi). The earlier own conversion (iii) is kept only as a comparison; the three are compared in PHASE0_AUDIT.md section 2. ERA5 as ONSITE data is still a model product, not observations, and must be described so wherever a result is shown. AERMET is not run with AERSURFACE (US land cover only): roughness, albedo and Bowen ratio are assumed, and roughness matters a lot.
- **AERMAP** supplies terrain heights and hill-height scales to AERMOD for receptors and sources. Phase 0 runs flat. Open-pit mines are deep depressions; terrain and pit retention (AERMOD has an OPENPIT source type) will matter for real mines and are not tested.
- **A finer receptor grid does not give finer atmospheric resolution.** AERMOD uses one meteorological time series (one point) for the whole domain. Receptor spacing changes where the same plume is sampled; it does not add information about local winds. The ERA5 cell is about 25 km; the point actually used was 23.75 N, 86.5 E.
- **Steady-state, hour by hour:** each hour is independent; calm and very light wind hours are unreliable (AERMOD sets a minimum wind speed and treats lower values as calm; our ERA5 wind was floored at 0.3 m/s). The maximum 1-hour values in the Phase 0 runs come from such floor hours and are **not reported**; annual means and 24-hour statistics are.

### Defensible meteorological pipeline and its checks

1. Source: for a real site, an on-site or nearby mast (wind 10 m, temperature, sigma-theta or sonic if possible, solar radiation, rain), plus ERA5 or a WRF run for what the mast lacks (boundary-layer height, soundings).
2. Process with AERMET (done for both pathways in Phase 0); deviations to state: ERA5 values stand in for station observations (E); constant albedo 0.2, Bowen ratio 1.0 and roughness 0.1 m, AERSURFACE not run; ERA5 boundary-layer height used as ONSITE mixing height; one-point model clock UTC+6 for IST (AERMET time zone is an integer; ONSITE time adjustment must be 0 for data already in the model clock: a 12 h shift occurred otherwise).
3. **Checks against local observations before any concentration is shown (V-MET):** wind-speed bias and spread by hour; wind-direction difference distribution (what matters for a near-road receptor is whether the plume goes to the right side); frequency of calm hours; day/night stability fractions; diurnal cycle of u* and boundary-layer height; rain hours (ERA5 rain 0.1 mm/h or more occurred in 18 to 24% of hours at the point, which looks like drizzle bias and is a reason to calibrate the rain rule). Available now: CMPDI on-site hourly met for 2016 (Annexure 7, not yet extracted). Phase 0 compares the ERA5 point with nothing local; that is a stated gap.

## 3. Emission model: AP-42 13.2.2 (11/06), verified from the file

- **Industrial unpaved roads, Eq 1a:** E = k (s/12)^a (W/3)^b, E in lb per vehicle mile, s silt %, W mean vehicle weight (short tons); PM10 k = 1.5, a = 0.9, b = 0.45 (PM2.5 k = 0.15; PM30/TSP 4.9, 0.7, 0.45). 1 lb/VMT = 281.9 g/VKT. Coal haul trucks are industrial vehicles, so 1a applies.
- **Public roads, Eq 1b:** E = [k (s/12)^a (S/30)^d / (M/0.5)^c] − C, for light vehicles; PM10 k = 1.8, a = 1, c = 0.2, d = 0.5; the C term removes a 1980s-fleet exhaust, brake and tyre contribution. Not used for haul roads. Whether the 1a tests include exhaust was not examined; Phase 0 treats Eq 1a as the whole road-related PM10 and adds nothing for exhaust (a gap).
- **Ranges the equations were tested over (Table 13.2.2-3):** silt 1.8 to 25.2%, vehicle weight 1.8 to 260 Mg, speed 8 to 69 km/h, 4 to 17 wheels, moisture 0.03 to 13%. Quality rating B inside these ranges; using the default silt value rather than a site value lowers the rating (the rating text and figures to be re-read before any report quotes it). Table 13.2.2-1: western surface coal mining haul road silt mean 8.4% (range 2.8 to 18%, 21 samples at 3 sites). **These are US sites; whether 8.4% suits Jharia dumper roads is unknown** and silt must be measured (AP-42 Appendices C.1 and C.2).
- **Rain:** Eq 2 (annual extrapolation by wet days) applies only to annual inventories; it ignores timing and amount of rain. Hourly work needs a moisture state (below).
- **Watering:** the 11/06 edition has **no closed-form watering equation**. It gives instantaneous control efficiency as a bilinear function of the moisture ratio M (watered over unwatered surface moisture): 0% at M = 1, 75% at M = 2, about 95% at M = 5 (Figure 13.2.2-2, read from the figure), and says efficiency depends on water per unit area, interval, traffic and meteorology, to be established by sampling. A formula of the form C = 100 − 0.8·p·d·t/i that circulates in dust-control literature is **not in this edition and was not verified**; we do not use it.
- **How Phase 0 treats control efficiency (time-dependent, uncertain):** moisture excess (M − 1) is reset by each water pass and by rain, and decays hourly at a rate that grows with shortwave radiation and traffic. The drying law is **an assumption** (AP-42 gives none); its four parameters are sampled over wide stated ranges and the result is reported as conditional on them. Calibration needs moisture sampling between passes.
- **Comparison with CMPDI:** AP-42 Eq 1a with s = 8.4% and a 26 te mean vehicle weight gives about 847 g/VKT; CMPDI's fixed factor is 530 g/VKT (0.63 of it). Neither was measured on a Jharia road.

## 4. Dispersion engine

- **AERMOD first, because:** it is the EPA preferred model for near-field (to 50 km) regulatory work; it has volume, area and open-pit source types; its inputs are explicit and publicly documented; NEERI used it, so results can be compared; the EPA Haul Road Workgroup gives a documented set-up (adjacent volume sources, release height 0.5 × 1.7 × vehicle height, σz0 = plume height/2.15, plume width = road width + 6 m, σy0 = width/2.15; volume sources only where no receptor is inside 2.15σy + 1 m of a source centre). The same guidance calls its choices conservative, with limited model/monitor evidence.
- **Build verification:** our gfortran build reproduces the EPA sample run's printed results (624 of 624 dated result lines identical).
- **GRAL or another engine only for a defined scientific question**, not as a second opinion by default: (a) flow inside or beside deep pits and over terrain where AERMOD's straight-line steady-state assumption is doubtful; (b) low-wind, near-calm hours that dominate stable nights; (c) building or structure wakes. Where two engines are run on the same inputs and disagree, **the disagreement is evidence of structural uncertainty to investigate and to carry into the stated range**, not something to average away; agreement between them is not validation.

## 5. When unit-emission results can be rescaled, and when they cannot

Rescaling is C[h, r] = χ/Q[h, r] × Q[h], with χ/Q from a unit run.

- **Valid** when geometry, release height, initial sigmas, source locations, receptors, met series and the spatial distribution of emission along the source are unchanged and nothing in the model is nonlinear in emission (PM10 with deposition and depletion off, no chemistry). Time-varying control is handled because χ/Q is kept hourly. **Verified:** AERMOD runs with hourly emissions for the baseline and intervention cases agree with the rescaled unit run to 1e-5 in annual mean.
- **Not valid** when any of those change (a different truck height, road width, road shape, adding a source), when emissions differ spatially between sub-segments (each group needs its own unit run), when another year's meteorology is used, or when a statistic of the total is needed that is not linear (percentiles, exceedance counts must be computed from the hourly rescaled series, not rescaled themselves).
- **Dispersion geometry and met year are therefore ensemble members that are run, not scaled:** Phase 0 has 5 geometry variants × 3 met years = 15 unit runs.

## 6. Uncertainty

| Component | Treatment in Phase 0 | What would reduce it |
|---|---|---|
| Source geometry | 5 volume-source variants (vehicle height 3, 4, 5 m; plume extra width 2, 6, 10 m) | surveyed road, vehicle dimensions |
| Activity | trips 43 to 120 per day (documented Nichitpur range and an assumed upward margin) | trip counts, weighbridge logs |
| Emission factor | silt 2.8 to 18% (AP-42 site range); mean weight; an extra multiplicative factor 0.5 to 2 for departure from Eq 1a | site silt, tracer or flux measurements |
| Control efficiency | moisture after pass 1.5 to 5; three drying rates (all assumed) | moisture sampling between passes, spray logs |
| Meteorology | 3 years; no error model for ERA5 | local mast |
| Dispersion model | structural uncertainty not quantified (one engine) | GRAL or measurements |

Output ranges are **spreads across stated plausible scenarios, not confidence intervals**; no probability is attached. Two separate things are kept apart: (1) **physically plausible scenario sensitivity** (a factorial over discrete levels, evaluating every combination, so no independence is assumed; PHASE0_AUDIT.md section 3b), and (2) a **probabilistic ensemble**, which requires an evidence-backed distribution for each input and **does not yet exist** for any input (the earlier uniform-sampled 'ensemble' is an exploratory range sample only). Meteorology and roughness are scenarios of their own, each needing its own AERMET and AERMOD run.

## 7. Observed concentration versus modelled source increment; background

- Observed ambient PM10 = background + all sources. The model gives the increment of **one** source group. The two are different quantities.
- **Do not add a modelled baseline increment to an observed total** to make a "baseline" (it double counts that source). To show a scenario concentration use: observed total − (baseline increment − scenario increment), i.e. apply the modelled *difference* to the observation, with the uncertainty of the difference. To compare model and measurement, compare increments: downwind minus upwind at the same times.
- Any use of regional monitor data as "background" must state which monitor, period and that it already contains the studied source's regional share.

## 8. Validation, redesigned (gates kept separate)

Fixed numerical pass marks borrowed from general model-evaluation practice (v1) are **withdrawn**. A criterion is set from the decision the output informs and from the measured noise, written before the data are looked at. Model-to-model agreement, a seasonal average match or a handful of statistics never count as validation. Evaluation data must not have been used to estimate emissions or tune parameters.

| Gate | Question | Independent data | Criterion form |
|---|---|---|---|
| **V-MET** | Does the met file reproduce the local wind and stability? | on-site mast hourly; CMPDI 2016 series for a first check | direction error small against the receptor sector width; speed bias small against 0.5 m/s; stability and calm fractions within sampling error |
| **V-EMI** | Is the emission rate right? | road silt and moisture samples, truck weights, trip counts, spray logs; flux methods are not independent of dispersion | error that would not change the decision (stated with the decision) |
| **V-CONC** | Does the model reproduce the **increment** at receptors? | reference-grade PM10 at upwind site and two or three downwind distances, 3 months or more, with the mast and activity log | paired in time, increment bias and correlation by wind sector; thresholds set from the measured instrument and between-site noise |
| **V-CAUSAL** | Did the intervention change PM10? | randomised alternate-day crossover or before-after-control-impact, same sites | pre-registered effect size and power analysis done **before** deployment |

**Separating a haul-road signal from other mining and traffic:** wind-sector (polar) analysis with an upwind reference; the distance gradient (concentration should fall roughly as the model says over 50 to 500 m); timing (traffic and shift patterns, weekday versus rest day, water-pass times); composition on filters (crustal and coal-related tracers) where analysable. A signal that follows none of these is not attributed to the road.

**Detectability:** worked through in PHASE0_AUDIT.md section 4, with every assumption listed (observed belt variability: between-station daily PM10 difference median SD 23 µg/m³, daily PM10 SD 40, lag-1 autocorrelation 0.58; instrument errors assumed). The first version's figures (71 and 684 days) were withdrawn. Planning illustration only: about 3 to 4 months with reference-grade instruments for a central-size effect at 100 m, years for a quarter-size effect or low-cost nodes alone.

**What low-cost nodes can and cannot validate:** a co-located comparison against a reference instrument is needed before any use. Optical low-cost sensors are known to read humidity-dependent and under-read coarse particles, so PM10 from them is the weakest quantity: they can support *relative* statements (upwind/downwind ratio, time pattern against truck passes) after co-location, not the absolute increment that V-CONC tests, and not V-CAUSAL at the effect sizes above. (This is from general knowledge of the technology; node-specific performance was not tested here.)

## 9. Claim ladder and output tiers
Unchanged from the earlier document: L0 transport illustration, L1 relative source influence, L2 modelled increments with ranges, L3 supported by V-CONC and V-CAUSAL. **Phase 0 sits at L2-hypothetical: no Jharia claim.** Exposure, health and heat remain above L3 and are Track C.

## 10. Placement of the three tracks
Track A (observations) feeds V-MET, V-CONC and context; Track B (this document) produces increments and intervention differences; Track C (exposure, health, heat) takes only Track B outputs that have passed their gates. LST is not air temperature and no causal link from dust to heat is assumed.
