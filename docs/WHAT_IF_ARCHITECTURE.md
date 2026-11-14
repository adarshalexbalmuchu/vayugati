# What If: simulation architecture and pilot roadmap (revised 13 Nov 2026)

> **Update 14 Nov 2026:** the tracer-transport page and its code described below were removed from this branch (git history up to commit edc3cb7). Only the concentration what-if (Phase 0, AERMOD) is kept.

> **Superseded in part (14 Nov 2026).** The technical sections of this document (met pipeline, emission model, validation thresholds, uncertainty, the 6 to 8% argument for the pilot) are replaced by [SIMULATION_ARCHITECTURE_V2.md](SIMULATION_ARCHITECTURE_V2.md) after a critical review; the pilot choice is revisited in [PILOT_SITE_COMPARISON.md](PILOT_SITE_COMPARISON.md). The claim ladder, output tiers and the frozen-prototype rule still stand. Read this file as history for everything else.


Status: a design document. The transport prototype stays frozen on the branch `what-if-air-transport` (commits `01c8474`, `48eab0f`), not merged and not deployed. **No change to the
simulation implementation is planned until the pilot's Phase 0 has produced its outputs.** This revision records the owner's decisions of 13 Nov 2026 and adds the practical roadmap (section 10).

## 0. Decisions of 13 Nov 2026

1. **First target: Q2, concentration change.** Start with **PM10** changes associated with one coal-mine activity: **haul-road dust control**, not a complete mine closure. **PM2.5 is a secondary target.**
2. **Engine: AERMOD first**, for concentration modelling. **GRAL is evaluated** for low-wind, complex-terrain or transient cases. **AERMOD must not be assumed able to reproduce moving plumes after a source shuts down**: it is a steady-state plume model that treats each hour on its own.
3. **Pilot mine: Muraidih-Phularitand** (the "Muraidi Phularitand Coal Mine" in the Global Energy Monitor layer), as a **desk-study candidate**, subject to verification of source boundaries, activity data, access and monitoring feasibility. The focus is one dust-generating activity, not the mine as one point source.
4. **Data: public documents first**: mining plans, environmental-clearance documents, monitoring reports, emission-factor literature. For every variable we say whether it is **observed, estimated or unavailable**. Targeted outreach to the operator stays an option.
5. **Visibility: the transport prototype is restricted to development and technical review.** It is not presented as a validated environmental-impact tool.
6. **Validation: four separate tests**, kept apart: meteorological transport, emission estimates, concentration predictions, and causal intervention effects. Preliminary concentration outputs may be used internally; public claims need evidence appropriate to the claim.

## 1. What the prototype is, and is not

**What it is.** A prototype of a tracer-transport model (`web/src/lib/transport.ts`, page `web/src/pages/SimulatePage.tsx`). Every operating coal mine in Dhanbad releases one unit of the same made-up tracer an hour.
Recorded hourly ERA5 wind at one point carries it as Gaussian puffs and slugs. One mine can stop, run at half or double, or a new one can start, and the run is compared with the baseline under the same wind.
It shows where a tracer goes, how it spreads and when it arrives. It is the only part of Vayu Gati that follows material after a source stops.

**What it is not.** It does not predict changes in actual pollution, in air quality, or in what the people of any place breathe. Its numbers are not µg/m³, not PM10 or PM2.5, and not an exposure. It is unvalidated: the steady-plume version of the
same equations did not rank nearby stations' PM2.5 better than chance, and the puff code's agreement with that earlier code (a test) is a consistency check, not validation. Wording rule for every screen, document and conversation: say
"modelled tracer transport", never "pollution reduction", "impact" or "exposure".

**Visibility (decision 5).** On this branch the page is reachable by the commander and admin roles from a "What If" button in the Overview header and the route `/simulate`. The branch is not deployed (a push may create a Vercel preview, which
should be treated as technical review only). **Before any merge into `main`, the button and route must be placed behind a development flag**; this is a precondition recorded here, not yet done, because the implementation is frozen.

## 2. The questions Vayu Gati should eventually answer

A what-if is: **inputs (sources and weather) go through a model; a scenario changes one input and reruns it; the answer is the change against a baseline run under the same conditions; and the model has been checked against measurements.**
Four different questions hide under "what if", and each needs more than the last.

| # | Question | Needs | Status |
|---|---|---|---|
| Q1 | **Transport.** If a source releases something, where does it go and when does it arrive, in a given day's wind? | Wind, source position | Prototype, screening level, unvalidated |
| Q2 | **Contribution.** If a source's emission changed by X, how much would PM10 (then PM2.5) change at a place or station, with an uncertainty range? | Q1 plus **emission rates**, a validated dispersion model, a background | **First target; the pilot (section 10)** |
| Q3 | **Exposure.** How would the change in Q2 alter the concentration people live in, and how often would standards be exceeded? | Q2 plus a current population grid | Later, after Q2 passes its gates |
| Q4 | **Health and policy.** What would the change in Q3 mean for health or cost per measure? | Q3 plus concentration-response functions and baseline rates | Not planned |

Not what-ifs but sharing the machinery: **attribution** ("which sources contribute at this station today", needs speciation or a receptor model) and **forecast** ("tonight's plume", needs a validated model fed by forecast weather).

## 3. The physical model

Four modelled layers, kept separate, because they fail in different ways.

### 3.1 Emissions

Emission rate = **activity x emission factor x (1 - control efficiency)**, per process, with a time profile. A coal mine is not one source: excavation and drilling, **blasting**, overburden and coal loading, **haul roads** (often the largest
fugitive source), crushing and screening, transfer points, stockpiles and dumps (wind erosion), reclamation areas, **diesel exhaust** from trucks, and often underground fires. US EPA's AP-42 treats them separately: Chapter 11.9 (western surface coal mining)
gives equations for open dust sources and says to use silt content measured at the site; Section 13.2.2 (unpaved roads) gives road emission from silt content, vehicle weight and speed, and lists measured silt for western surface coal-mine haul roads of
2.8 to 18% (mean 8.4%). These were derived for US mines, so they give a starting range, not a truth. **Tonnes mined is an activity variable at best; it does not give the dust released.** Dust control changes the road-dust term only: it does not change
diesel exhaust PM2.5 or NOx, which matters for the PM2.5 target.

### 3.2 Meteorology

Hourly wind, turbulence (stability), the depth of the mixing layer, temperature, cloud and rain at the sources. The prototype has one ERA5 10 m wind (a ~25 km grid) for the district, which cannot represent a pit or a valley and has no mixing height.
AERMOD needs processed hourly meteorology (AERMET) with surface roughness, albedo and Bowen ratio for the site. Sources: ERA5 reprocessed for AERMET as a first pass; a 1 to 3 km WRF run (with a converter such as EPA's MMIF, to be verified) as an upgrade;
nearest IMD observations; and an on-site wind sensor with our nodes.

### 3.3 Dispersion, deposition and background (decision 2)

| Engine | Role | Reason and limits |
|---|---|---|
| **AERMOD** (US EPA, regulatory) | **Initial engine** for PM10 and PM2.5 from the haul-road segments | Has area, volume and open-pit sources; EPA's Haul Road Workgroup report (2012) is a best-practice guide for haul roads in AERMOD (a series of volume sources sized from the truck, or an area source). **Steady-state: each hour is computed alone, so it cannot carry material from one hour to the next, and it cannot reproduce a plume that keeps moving after a source stops.** It handles light wind and calms poorly. A published AERMOD study of Singrauli under-predicted PM10 (R2 0.38) |
| **GRAL** (Lagrangian, GPL) | **Evaluated** for low-wind nights, pits and complex terrain, and for transient cases | A benchmark on selected episodes decides where it replaces AERMOD |
| CALPUFF, HYSPLIT, FLEXPART | Candidates for transients (a source that stops, a changing wind). HYSPLIT documents that a unit release gives a dispersion factor, not a concentration | The prototype's idea, done with a reference model |
| CMAQ, WRF-Chem, CAMx | Secondary PM and regional background | Out of scope until the primary model works |

A closure scenario, where tracer already released keeps travelling, is **not** an AERMOD question; haul-road control is, because it changes a continuous emission and, at 1 to 3 km, material reaches the receptor in under an hour in ordinary wind.
Dust needs particle-size classes, settling and deposition. Background PM10 comes from observations (our nodes, national stations, buffer-zone monitoring), since the haul-road increment sits on top of it.

### 3.4 The key architectural idea: keep dispersion and emissions apart

For an inert primary pollutant the model is **linear in emissions**: the concentration at a receptor is the sum over sources of (emission) x (dispersion factor, chi/Q). AERMOD run with a unit emission gives chi/Q. So:

1. **chi/Q** (per source group, receptor, hour) is physics: computed once per engine and weather period, stored, benchmarked and tested.
2. **Emissions** are the uncertain part, entered as ranges with a source for each.
3. A **scenario** is a change in emissions. Its effect is the sum of (delta emission) x chi/Q, instant and without rerunning the engine.
4. Uncertainty is carried by an **ensemble** (draw emission inputs from their ranges), cheap because of the linearity. Results are intervals, not single numbers.

## 4. Scenario inputs

A scenario is a set of changes to emissions, with a start time and a duration, run in a stated weather period. **The first lever is haul-road dust control on named road segments** (decision 1).

| Lever | Parameters | Effect | Evidence status |
|---|---|---|---|
| **Haul-road dust control (first)** | segment, watering frequency or dose, additive, speed limit, load limit, route | control efficiency on that segment's road-dust emission | published efficiency for water sprinkling is a wide range (a mining review gives about 30 to 50% for respirable dust; it is general, not haul-road specific); a laboratory study at a BCCL mine shows polymer additives hold moisture longer but gives no emission reduction; **no field-measured Indian haul-road value found** |
| Covering trucks, rail instead of road | share of coal moved | haul-road activity | transport records |
| Mine production up, down, stop, new mine | output, overburden removed, dates | activity | project documents |
| Stockpile and dump management | cover, wind break, wetting | wind-erosion term | site practice |
| Backfilling and reclamation | area, date | removes an open surface | area records |
| Coal-fire control | extinguished area | area source with heat | fire maps |
| Power plant, kiln changes | unit off, controls, conversion | point or area source | stack data; kiln inventory |
| **Weather** (not a lever) | a historical day, an episode or a year | none | recorded or modelled met |

Rules: change one input at a time unless combined on purpose; run baseline and scenario under identical weather and assumptions; report the difference with its range; **refuse a scenario whose lever has no emission model** instead of drawing a plume.

## 5. Outputs, by how much we can honestly claim

| Tier | Output | Needs | May say | Must not say |
|---|---|---|---|---|
| **T0** (prototype now) | Relative tracer fields, arrival time, difference maps | unit release, recorded wind | "modelled tracer transport; direction and timing" | any pollution, exposure or health number |
| **T1** | chi/Q for real source geometries, with particle-size classes and deposition | geometry, met field | "dispersion factors for these road segments" | concentrations |
| **T2** | Change in PM10 (then PM2.5) in µg/m³ at receptors, hourly and 24 h, with intervals; exceedances of the 24 h standards | emission ranges, evaluated engine, a baseline | "modelled change in dust at this receptor, with a range" | "pollution will fall by X" as a promise; any figure before its gate |
| **T3** | Population-weighted change; days above a standard | T2 and a current population grid | "modelled change in the concentration people live in" | deaths, illness, "lives saved" |
| **T4** | Health or cost effects | T3 and cited concentration-response functions | only with those functions | any figure without them |

Every number carries a provenance label (Observed, Derived, Modelled, Estimated, Reference; see `docs/AIR_SANDBOX_PLAN.md`), and the UI refuses to show a higher tier than has passed its gate.

## 6. Data, in general

| Need | Have | Missing | Route (no outreach assumed) |
|---|---|---|---|
| Source locations | GEM mine points and 12 boundaries; OSM outlines | pit and dump geometry, haul routes, stockpiles | satellite imagery and the DEM; public mine documents |
| Activity | GEM output per mine | overburden removed, trips per day, blasting | company annual reports; environmental-clearance documents; a request (parked) |
| Emission factors | none | factors for Indian coal dust | AP-42 as a first range; Indian studies (CSIR-CIMFR, CMPDI) |
| Meteorology | ERA5 hourly 10 m wind at one point (1 Jan 2025 to 7 Nov 2026) | AERMET inputs, a 1 to 3 km field, mixing height, local wind | ERA5 reprocessing; WRF; an on-site wind sensor |
| Terrain | FABDEM 30 m, WorldCover | pit-scale terrain (bare-earth DEMs smooth pits) | drone or LiDAR survey of one pit |
| Observations | 2 CPCB stations in Jharkhand (data-quality problems found in Phase 1), 8 across the border | readings near sources | **our own nodes**, calibrated beside a reference; public mine-monitoring reports |
| Speciation | none | coal-dust markers | filter sampling in a campaign |
| Population | Census 2011 at place centres | a current grid | WorldPop was dropped on 9 Nov as overstating; a grid needs a fresh decision |

## 7. Validation: four separate tests, in order

The four tests ask different questions and fail for different reasons; a pass on one says nothing about the next. Pass conditions are **fixed before results are seen** and are proposals until the owner approves them.

| Test | Question | Method | Pass condition (proposed) |
|---|---|---|---|
| **V-MET** meteorological transport | Do the wind, stability and mixing height we use match what happens at the site? | Compare the reanalysis or WRF series with observed wind from a nearby IMD station and an on-site sensor (3 to 6 months): direction by sector, speed bias, share of hours under 1 m/s, a day and night split | median direction error under about 30 degrees and speed bias within about 1 m/s, and the low-wind share within a stated margin; otherwise the met is improved before any concentration is read |
| **V-EMI** emission estimates | Is the estimated emission rate of the road segment about right? | (a) a trip count for sample hours; (b) road silt samples by the AP-42 method; (c) **inverse dispersion**: upwind and downwind PM10 increments with calibrated monitors, divided by chi/Q, give an emission rate to compare with the AP-42 range; (d) literature ranges | the measured-based estimate falls inside the AP-42-based 90% range, and the range narrows to a ratio (95th to 5th percentile) of about 3 |
| **V-CONC** concentration predictions | Does the model reproduce observed PM10 around the road, increments included? | At nodes and public monitoring stations: paired model and observation at hourly and 24 h scales; **wind-sector analysis** (observed PM10 against wind direction from the road); upwind-downwind increments. Metrics commonly used for dispersion models: fraction of predictions within a factor of 2 (FAC2) of at least 0.5, fractional bias within +/- 0.3, normalised mean square error at most 1.5 (usually attributed to Chang and Hanna, 2004; **to be checked in the paper**), plus rank agreement | thresholds met over a stated period (at least one season) and a visible wind-sector signature of the road in the observations |
| **V-CAUSAL** intervention effects | Does the control measure change PM10, by about what the model says? | A **before, after, control, impact** trial: change the practice on one road segment and keep a comparable segment or period as control; compare PM10 at downwind receptors only in hours when the wind carries the road's dust to them; pre-register the analysis and the number of weeks | the observed change lies inside the modelled interval, and the trial had enough power to detect the predicted change |

**What may be said at each level (decision 6).**

| Level | Evidence | Who sees it | Wording |
|---|---|---|---|
| L0 exploratory | Phase 0 modelling with estimated inputs | internal | "modelled range, estimated inputs, not evaluated" |
| L1 indicative | V-MET passed and the plausibility check against public monitoring reports passed | technical reviewers | "indicative modelled change for this road, assumptions stated" |
| L2 evaluated | V-EMI and V-CONC passed | may be shown publicly, with the range and the evaluation | "modelled change in dust at these receptors; the model reproduces observations to this extent" |
| L3 causal | V-CAUSAL passed | public | "evidence that this control reduced PM10 at these receptors" |

PM2.5 follows PM10 by the same ladder, using AP-42 size fractions for dust; diesel exhaust and secondary particles are not changed by dust control and are stated as outside the model.

## 8. Target architecture

```
activity data + factors + controls  ->  EMISSION module  (E(t) per source group, with ranges and provenance)
recorded / forecast weather         ->  METEOROLOGY module (AERMET-ready hourly series; later a 1 to 3 km field; mixing height)
source geometry + terrain           ->  DISPERSION engine (AERMOD first; GRAL for low wind and complex terrain; the prototype puff code for transport demos)  -> chi/Q per source group, receptor, hour
scenario (delta E, timing)          ->  SCENARIO engine   (sum of dE x chi/Q, ensemble over input ranges)
stations + nodes                    ->  BASELINE and BIAS correction (background; evaluation)
population grid                     ->  EXPOSURE module   (later)
all of the above + observations     ->  EVALUATION harness (V-MET, V-EMI, V-CONC, V-CAUSAL metrics, rerun as the model changes)
                                        UI = read-only consumer: shows level, provenance label and range for every number
```

chi/Q for a season of hours runs as a batch job on a server; the browser (when the time comes) reads stored chi/Q and does the linear scenario sum.

## 9. What the prototype keeps and what must change

| Keep | Change |
|---|---|
| The unit-release idea (it is chi/Q) | Real source geometries: roads as volume-source series, pits and dumps as areas or open-pit sources |
| Baseline, scenario and difference under identical weather; the time slider | Emissions as separate, sourced, ranged inputs; chi/Q stored apart from them |
| The "prototype, unvalidated" labelling | An evaluated engine; particle size, settling, deposition; mixing height |
| The 12-hour spin-up and persisting tracer: **kept for the transport demo only**, since AERMOD cannot do it | A 1 to 3 km wind field instead of one 10 m point |
| The recorded-wind approach | An evaluation harness against node data from the start |

## 10. Practical technical roadmap: the pilot

### 10.1 The pilot question

> If dust control on named haul-road segments of the Muraidih-Phularitand mine were stepped up from its current practice, how much would PM10 (24 h and annual) change at named receptors, within what range, and can we show it?

PM2.5 is secondary. Haul roads come first because they are usually the largest fugitive source at an open-pit mine, the lever is concrete and controllable, EPA has a best-practice guide for modelling them in AERMOD, and a continuous emission suits a steady-state engine.

### 10.2 Verifying the pilot mine (a desk task, decision 3)

What the public sources say now, and what is unclear:

- The Global Energy Monitor layer: "Muraidi Phularitand Coal Mine", Bharat Coking Coal Ltd, surface, open pit, Jharia coalfield, **4.86 Mt in 2024**, 1,666 workers, position exact, at 23.7817 N, 86.2272 E. It has **no boundary polygon** among the 12 GEM boundaries.
- BCCL's [Barora Area page](https://bcclweb.in/?lang=en&page_id=6213) describes the Amalgamated Muraidih Phularitand (AMP) Colliery: environmental clearance obtained, a leasehold of 23 ha and mineable reserves of 458.7 Mt (as of 1 April 2022), and **development delayed by a pending forest clearance**. A Wikipedia article gives Phularitand OCP a normative capacity of 3 Mt a year.
  **These do not obviously agree with a 4.86 Mt output in 2024: reconciling them is the first task.**
- The CMPDI monitoring report for BCCL's Cluster XV is reported (in search results) to cover Kharkharee, Madhuband, Phularitand and Dharmaband; which cluster report covers Muraidih must be confirmed. **I could not open it** (a certificate error on bcclweb.in, and no archive copy), so its station list and values are unread.

| Verify | How | Done when |
|---|---|---|
| Identity: are GEM's mine, BCCL's AMP Colliery and the Phularitand OCP the same operation, and which block is active | BCCL area pages, environmental-clearance letters, annual reports | one named active pit with a source |
| Boundaries: pit, dumps, haul roads, stockpiles, loading points | satellite imagery over several dates; OSM; the DEM | segments digitised, with dates |
| Activity: output, overburden removed, dumpers (number, payload), shifts | annual reports; the clearance and mining-plan documents | a range for each, with a source |
| Access and monitoring: public land near the road and near villages, power, safety, permission | imagery; a site visit; the operator if needed | at least two candidate node sites per side of the road |
| Other sources nearby: the cluster's other mines, a power plant, roads, villages | GEM, OSM, imagery | a map of competing sources, to judge how well a haul-road signal can be isolated |

Known risk: the mine sits at the western edge of Dhanbad district among other mines of the same cluster (Kharkharee and others), so the background is not clean. If the pilot mine cannot be verified or isolated, the fallback is another open-pit mine with a longer public record, or a generic haul-road experiment.

### 10.3 Minimum data for the first experiment

Status uses three words: **observed** (measured at the site or by an instrument), **estimated** (derived from a factor, a range or a document), **unavailable** (not found, so a range is assumed and flagged).

| Variable | Used for | Status now | Public source or way to estimate |
|---|---|---|---|
| Haul-road segment geometry (route, length, width, surface) | source layout | unavailable; **estimable** from imagery | satellite imagery, OSM, DEM |
| Trips per day, dumper payload and weight, speed | road emission | unavailable; **estimable** from output, payload and haul distance | annual reports, mining plan, clearance documents; dumper specifications |
| Road silt content | road emission | unavailable; **estimable** (AP-42 range 2.8 to 18%, mean 8.4%, from US coal mines) | AP-42 13.2.2 range now; samples later |
| Current dust control (watering rounds, sprinkler and tanker numbers, additives) | baseline control efficiency | unavailable; may appear in compliance reports | BCCL environmental-clearance compliance reports |
| Control efficiency of watering and of the improved practice | scenario | **estimated, weak** (about 30 to 50% for respirable dust in a general mining review; no Indian haul-road field value found) | literature; later a measured trial |
| Hourly wind, temperature, cloud, mixing height | AERMET | observed only as reanalysis (**modelled**); on-site: unavailable | ERA5; IMD; our wind sensor |
| Site surface roughness, albedo, Bowen ratio | AERMET | estimable | land cover, AERMET defaults by land use |
| Terrain | AERMAP | observed (30 m FABDEM), pit shape unavailable | FABDEM; a survey later |
| Receptors: monitoring stations of the mine's compliance programme, villages, candidate node sites | where concentrations are computed and compared | stations unread; villages: Census 2011 centre points (observed positions are approximate) | monitoring reports; Census; OSM |
| Observed PM10 near the mine | plausibility check and later V-CONC | **stations unread**; reports are public in principle | CMPDI reports on bcclweb.in; later our nodes |
| Regional background PM10 | baseline | partly (two CPCB stations 11 km and more away, data-quality issues) | our nodes upwind; national stations |
| Blasting, stockpile and loading emissions | other sources in the same pit | unavailable | assumed outside the pilot, listed as unmodelled |

### 10.4 The first modelling experiment (Exp-1): no hardware

**Name:** AERMOD haul-road PM10 sensitivity study at Muraidih-Phularitand. **Purpose:** find out what the answer could look like, how wide it is, and which unknowns dominate it, before spending on field work.

1. **Source set-up.** One to three haul-road segments from imagery. Each is a series of volume sources following EPA's Haul Road Workgroup guidance (source size from the truck), with an area-source alternative as a check. A **unit emission** per segment.
2. **Emission model.** AP-42 13.2.2 for industrial roads: PM10 per vehicle-kilometre from silt, vehicle weight (and speed where the form allows), times vehicle-kilometres per day from the activity range, times (1 - control efficiency). Inputs are drawn from their ranges (section 10.3), not fixed.
3. **Meteorology.** One full year of hourly data (2025) from ERA5 processed with AERMET and the site's surface characteristics. Treatment of calm and missing hours recorded.
4. **Dispersion.** AERMOD for PM10 with a unit emission per segment, terrain from the DEM. Receptors: a 100 m grid to 2 km and a 250 m grid to 5 km, plus the named receptors (monitoring stations, villages, candidate node sites). Store hourly chi/Q per segment and receptor.
5. **Scenarios and ensemble.** Baseline practice against the improved practice for each lever setting; **Latin-hypercube draws of the uncertain inputs** (silt, weight, trips, baseline and new control efficiency). Because the model is linear in emissions, the ensemble is a rescaling of stored chi/Q, not new AERMOD runs.
6. **Plausibility check.** Compare the modelled baseline road increment at receptors with observed PM10 in the mine's public monitoring reports (once read). Flag a mismatch.
7. **GRAL benchmark.** Run selected episodes (stable, low-wind nights; a few windy days) in GRAL and compare chi/Q with AERMOD at the receptors. Decide for which regimes AERMOD is not trusted.
8. **Sensitivity ranking.** Which input drives the spread of the modelled change most (rank correlation or variance decomposition), which tells us what to measure first.

Tools: AERMOD, AERMET and AERMAP are US EPA public-domain software; GRAL is free (GPL). Effort is estimated at several weeks of part-time desk work for Exp-1 (a guess, to be refined once the data in 10.2 are in hand).

### 10.5 Expected outputs of Exp-1 (internal, level L0)

| Output | Form |
|---|---|
| Input register | every input with its value or range, status (observed, estimated, unavailable), source and date |
| Emission range per road segment | g/s per kilometre with a 90% range and the inputs that drive it |
| chi/Q maps | annual mean and highest 24 h, per segment, with the receptor table |
| Modelled change in PM10 | maps and receptor tables for each control scenario: annual mean and 24 h, as a median and a 90% interval |
| Sensitivity ranking | which unknowns matter most, in order |
| AERMOD against GRAL | chi/Q ratios for the benchmark episodes, and the regimes where they disagree |
| Plausibility note | how the modelled increment compares with observed PM10 in the public reports |
| Data and field plan | what to measure first (silt, trips, wind, upwind and downwind PM10), and where nodes and the wind sensor would stand |

What Exp-1 does **not** produce: any public statement that dust control would reduce pollution, any exposure or health figure, or a result for the whole mine.

### 10.6 Phases and gates

| Phase | What | Needs | Gate to continue |
|---|---|---|---|
| **P0 Desk** | verify the mine (10.2); read the public monitoring reports; build the input register; run Exp-1 | public documents, imagery | the pilot is judged against the failure conditions below at the end of P0 |
| **P1 Calibrate and measure** | co-locate prototype nodes with a reference station; install an on-site wind sensor; short trip counts and silt samples; an upwind-downwind pair at the road | 2 prototype nodes, a wind sensor, permission | V-MET passed; a first V-EMI inverse-dispersion estimate falls within or near the Exp-1 range |
| **P2 Evaluate** | a season of node and station data against the model (V-CONC), by sector and increment | up to 12 nodes | V-CONC thresholds met |
| **P3 Trial** | one real change in road dust control with a control segment (V-CAUSAL) | operator cooperation | the observed effect matches the interval; only then are other mines and other levers considered |

### 10.7 When the pilot is considered unsuccessful

Thresholds are proposals for the owner to confirm before any result is seen. Any one of the first five at the end of P0, or any later one, **stops the concentration pilot** for this road and falls back to transport-only (T0) and the siting tools.

1. **Emission uncertainty too wide.** The 95th to 5th percentile ratio of the modelled change in PM10 at the key receptors stays above about 10 even after the public data are used, so the result cannot inform a decision; or the interval includes "no change" at receptors that are meant to benefit.
2. **Inconsistent with public observations.** The modelled baseline road increment exceeds the observed total PM10 at nearby monitoring points by more than about a factor of 3, or is under about 1/20 of it while observations show a strong direction-dependence toward the road.
3. **The engines disagree.** AERMOD and GRAL chi/Q differ by more than about a factor of 2 in most low-wind and stable hours at the receptors, so the near-field structure is not understood well enough to rely on either.
4. **No data route.** The site's road geometry or activity cannot be bounded from public sources and the operator does not cooperate, or the verification in 10.2 shows the mine is not the active operation expected. The fallback is another mine.
5. **No feasible monitoring.** There is no permitted, safe place for receptors and a wind sensor, or the nodes cannot be calibrated against a reference.
6. **Field evaluation fails (P2).** FAC2 below 0.5 or fractional bias beyond +/- 0.3 over a season, or **no wind-sector signature of the road above the background**, so the road's contribution cannot be seen in the data.
7. **The trial cannot show it (P3).** The trial lacked the power to detect the predicted change, or the observed change differs from the modelled interval and the model cannot be corrected on the evidence.

A failure is reported as a failure, with the reason, and the page keeps showing transport only.

### 10.8 Wording rules (decisions 5 and 6)

Until a level is reached, no output may use the words "reduction in pollution", "impact on health", "exposure" or "predicts". L0 and L1 outputs are called "modelled ranges from estimated inputs". The transport prototype keeps its "prototype, unvalidated" label and is not shown outside development and technical review.

## 11. Decisions still open

1. Confirm the proposed pass and fail thresholds in 7 and 10.7 (they are fixed before results are seen).
2. Whether Exp-1 should wait for P0's document reading, or start with a generic haul-road case while the documents are fetched.
3. Who can read the public monitoring reports and mine documents that this machine could not open (the bcclweb.in certificate error), and whether a request to the operator, now optional, is sent for the missing activity data.
4. The population grid for later exposure work (WorldPop was dropped on 9 Nov as overstating).
5. When the development flag on the What If button and route is added, which must happen before any merge.

## Sources read or checked, 13 Nov 2026

- US EPA AP-42: [Chapter 11.9, Western Surface Coal Mining](https://www3.epa.gov/ttnchie1/ap42/ch11/final/c11s09.pdf) and [Section 13.2.2, Unpaved Roads](https://www.epa.gov/sites/default/files/2020-10/documents/13.2.2_unpaved_roads.pdf): equations and constants **not yet taken from the files**; the silt range and mean above are from a summary.
- US EPA, [Haul Road Workgroup Final Report](https://www.epa.gov/sites/default/files/2020-10/documents/haul_road_workgroup-final_report_package-20120302.pdf) (2012): best practice for haul roads in AERMOD; EPA states its recommendations are not the definitive method. Read as a summary only.
- US EPA, [AERMOD user's guide](https://gaftp.epa.gov/air/aqmg/SCRAM/models/preferred/aermod/aermod_userguide.pdf): source types including open pit; the statement that AERMOD is a steady-state plume model is standard EPA description, to be quoted from the guide. **MMIF** (WRF to AERMOD meteorology) is from memory and to be verified.
- NOAA ARL, [HYSPLIT limitations](https://www.hysplit-pub.noaa.gov/hysplitpublic/limitations.html) and [User's Guide](https://ready2.arl.noaa.gov/hysplitusersguide/S441.htm): a unit release gives a dispersion factor, not a concentration.
- BCCL, [Barora Area page](https://bcclweb.in/?lang=en&page_id=6213) (the AMP Colliery: clearance, leasehold, forest-clearance delay); Wikipedia's Barora Area article (3 Mt normative capacity, secondary).
- BCCL's CMPDI environmental monitoring reports by cluster, for example [Cluster XV](https://www.bcclweb.in/environment/15ClusterXV-061124.pdf): **could not be opened here (certificate error)**; content known from search results only.
- Dust-suppression evidence: the [MINEIACP newsletter 122](https://people.iitism.ac.in/~download/departnewsletter/MINEIACP%20Newsletter%20122%20%5BSeptember,%202024%5D.pdf) (sprinkling about 30 to 50% for respirable dust, a general statement), and a [guar-gum polymer study at a BCCL mine](https://www.informaticsjournals.com/index.php/jmmf/article/view/27744) (moisture retention, not an emission reduction). No Indian field-measured haul-road efficiency found.
- Chang and Hanna (2004), "Air quality model performance evaluation", Meteorology and Atmospheric Physics 87:167-196 ([DOI](https://www.doi.org/10.1007/S00703-003-0070-7)): thresholds above come from secondary sources and **must be checked in the paper**.
- Earlier in this project: Breathe London, Beijing's sensor network, IS 5182 (Part 14), the CPCB 2003 guideline and the Phase 2 screening-plume test (`docs/SITING_AND_AUDIT_PLAN.md`).
