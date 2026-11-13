# What If: simulation architecture (13 Nov 2026)

Status: a design review, written after the first prototype. **No UI work is planned until this is agreed.** The prototype stays on the branch `what-if-air-transport`
(commits `01c8474`, `48eab0f`), not merged and not deployed.

## 1. What the prototype is, and is not

**What it is.** A prototype of a tracer-transport model (`web/src/lib/transport.ts`, page `web/src/pages/SimulatePage.tsx`). Every operating coal mine in Dhanbad releases one unit
of the same made-up tracer an hour. Recorded hourly ERA5 wind at one point carries it as Gaussian puffs and slugs. One mine can stop, run at half or double, or a new one can start; the
run is compared with the baseline under the same wind. It shows where the tracer goes, how it spreads and when it arrives.

**What it is not.** It does not predict changes in actual pollution, in air quality, or in what the people of any place breathe. Its numbers are not µg/m³, not PM2.5 or PM10, and not an
exposure. It is unvalidated: the steady-plume version of the same equations did not rank nearby stations' PM2.5 better than chance, and agreement of the puff code with that earlier code (a test)
is a consistency check, not validation. Wording rule for every screen, document and conversation: say "modelled tracer transport", never "pollution reduction", "impact" or "exposure".

## 2. The questions Vayu Gati should eventually answer

A what-if is: **inputs (sources and weather) go through a model; a scenario changes one input and reruns it; the answer is the change against a baseline run under the same conditions;
and the model has been checked against measurements.** Four different questions hide under "what if", and each needs more than the last.

| # | Question | Needs | Prototype today |
|---|---|---|---|
| Q1 | **Transport.** If a source releases something, where does it go and when does it arrive, in a given day's wind? | Wind, source position | Yes, at screening level, unvalidated |
| Q2 | **Contribution.** If this source's emission changed by X, how much would PM10, PM2.5, SO2 or NO2 change (µg/m³) at a place or station, with an uncertainty range? | Q1 plus **emission rates**, a validated dispersion model, a background | No |
| Q3 | **Exposure.** How would the change in Q2 alter the concentration people live in (population-weighted), and how often would standards be exceeded? | Q2 plus a current population grid, time-activity assumptions | No |
| Q4 | **Health and policy.** What would the change in Q3 mean for health or cost per measure? | Q3 plus concentration-response functions and baseline health data; a separate, heavier claim | No, and not planned soon |

Plus two questions that are not what-ifs but share the machinery: **attribution** ("which sources contribute at this station today", needs speciation or a receptor model) and
**forecast** ("tonight's plume", needs the model validated and fed by forecast weather).

The first honest target is **Q2 for primary coarse and fine dust from coal mining in the Dhanbad-Jharia field**, because it is the question the coalfield's decisions turn on (haul roads, stockpiles,
production, a new mine), it is physically simpler than secondary PM, and our own nodes can test it. Q3 follows once Q2 passes its gate. Q4 is out of scope until Q3 is trusted.

## 3. The physical model

Four modelled layers, kept separate, because they fail in different ways.

### 3.1 Emissions (the layer the prototype does not have)

Emission rate = **activity x emission factor x (1 - control efficiency)**, per process, with a time profile. A coal mine is not one source. It is excavation and drilling, **blasting**, overburden
and coal loading, **haul roads** (usually the largest), crushing and screening, conveyor transfer points, stockpiles and dumps (wind erosion), reclamation areas, and often **underground fires**.
US EPA's AP-42 treats them separately: Chapter 11.9 (western surface coal mining) gives equations for open dust sources (material moisture, silt content, wind speed, drop height, vehicle
weight and speed) and says to use silt content measured at the site, and Section 13.2.2 gives unpaved-road emission from silt content, vehicle weight and speed. Those equations were
derived for US mines: we would use them as a starting range, not as truth, and look for Indian measurements (CSIR-CIMFR, CMPDI and mine environmental reports).
Tonnes mined is an **activity** variable at best: it does not give the dust released. That is why the prototype uses a unit release.

| Source class | Geometry in the model | Activity data needed | Status |
|---|---|---|---|
| Haul roads | line or area, near ground | trucks per day, load, speed, road length, surface silt, watering | not held |
| Excavation, drilling, loading | open-pit or area | overburden and coal moved per hour, moisture | output per mine (GEM) only |
| Blasting | open-pit, instantaneous | blast schedule, charge | not held |
| Stockpiles, dumps | area | area, wind speed threshold, cover | outlines partly (GEM, OSM) |
| Coal fires | area with heat (plume rise) | fire extent, intensity | not held |
| Power plant stacks | point, tall | stack height, diameter, exit speed, emission rate | plant capacity (GEM) only |
| Brick kilns | point or area | location, fuel, output | OSM partial (449 shapes) |
| Traffic, domestic burning | line, area | counts, fuel | not held |

### 3.2 Meteorology

Hourly wind direction and speed, turbulence (stability), the depth of the mixing layer, temperature and rain, at the height and place of the sources. The prototype has one ERA5 10 m wind
(a ~25 km grid) for the whole district, which cannot represent a pit, a valley or a 1 km gap, and has no mixing height. For Q2 we need at least a **1 to 3 km hourly wind field** (a WRF run
driven by ERA5, or ERA5-Land plus local stations), boundary-layer height, and meteorological pre-processing (AERMET-style similarity profiles). Our own nodes should include a wind sensor.

### 3.3 Dispersion, deposition and background

| Candidate | Fit for a coalfield | Notes |
|---|---|---|
| **AERMOD** (US EPA, regulatory) | Good for primary dust from area, volume and **open-pit** sources, with terrain and dry deposition. Steady-state hourly plumes | AERMOD has an OPENPIT source type, and EPA workshop material describes it for pit and blast emissions. A published AERMOD study of Singrauli under-predicted PM10 (R2 0.38). Needs hourly met and emissions |
| **GRAL** (Lagrangian, GPL) | Good in light wind and complex terrain, which pits and valleys create | Flow solver to build; our earlier plan was a bake-off |
| **CALPUFF** (puff, non-steady) | Handles calms, recirculation and wind that changes over the run, which a steady plume cannot | Heavier setup |
| **HYSPLIT / FLEXPART** (particles, puffs) | Good for episodes and back-trajectories; unit-release dispersion factors are standard practice when the release rate is unknown | NOAA documents that a unit release gives a dispersion factor, not a concentration |
| **CMAQ, WRF-Chem, CAMx** (Eulerian) | Needed for **secondary** PM (sulfate and nitrate from SO2 and NOx) and the regional background | Too coarse for pit-scale dust; a heavy service |

Choice for Q2 on dust: a validated near-field engine (AERMOD or GRAL, decided by a bake-off on the same inputs) for the mine-scale increment, **added to a background** taken from observations
(our nodes and the national stations) and, later, a regional model. Dust needs particle size classes with settling and deposition; the prototype has none. Secondary PM and chemistry are out of
scope until the primary model works.

### 3.4 The key architectural idea: keep dispersion and emissions apart

For an inert primary pollutant the model is **linear in emissions**: the concentration at a receptor is the sum over sources of (emission) x (dispersion factor, chi/Q). The prototype's unit
release is exactly a chi/Q field. So:

1. **Dispersion factors** (chi/Q, per source, per receptor, per hour) are physics. They can be computed once per engine and weather period, stored, and tested against measurements.
2. **Emissions** are the uncertain part, with ranges. They are inputs the user or analyst can change, each carrying its source and range.
3. A **scenario** is a change in emissions (a delta). Its effect is the sum of delta-emission x chi/Q, which is instant and needs no rerun of the dispersion model. This is how an interactive
   tool can be fast without being a black-box approximation, and it keeps the two kinds of error separate.
4. Uncertainty is carried by an **ensemble** (draw emission factors and met errors from their ranges), reported as an interval, not a single number.

## 4. Scenario inputs: the real levers

A scenario is a set of changes to emissions, with a start time and duration, run in a stated weather period. The levers that matter in this coalfield:

| Lever | Parameter | Effect on emission | Evidence needed |
|---|---|---|---|
| Mine production up, down, stop, new mine | output, OB removed, start date, location and pit geometry | activity of excavation, loading, haulage | project documents (environmental clearance, mine plans) |
| Haul-road dust control | watering frequency, paving, speed limit, load limit, route change | control efficiency or lower activity on road segments | published efficiencies with ranges; a field trial |
| Covering trucks, rail instead of road | share of coal moved | haul-road activity | transport records |
| Stockpile and dump management | cover, wind break, wetting, moisture | wind-erosion factor | site practice |
| Backfilling and reclamation | area, date | removes an open-surface source | area records |
| Coal fire control | extinguished area | area source with heat | fire maps |
| Power plant change | unit off, controls, stack | point source rate | stack monitoring |
| Brick kiln change | closure, zig-zag conversion | kiln rate | kiln inventory |
| **Weather** (not a lever) | a chosen historical day, an episode, or a typical-year ensemble | none | recorded or modelled met |

Scenario discipline: change one input at a time unless the user combines them on purpose, run baseline and scenario under identical weather and assumptions, report the difference with its range,
and **never run a scenario for which the lever has no emission model** (for example "convert kilns" has none yet): the page must say so instead of drawing a plume.

## 5. Outputs, by how much we can honestly claim

| Tier | Output | Needs | May say | Must not say |
|---|---|---|---|---|
| **T0** (prototype now) | Relative tracer fields, arrival time, difference maps | unit release, recorded wind | "modelled tracer transport; direction and timing" | any pollution, exposure, or health number |
| **T1** | chi/Q fields for real source geometries, with particle size classes and deposition | geometry, met field | "dispersion factors for the mine's sources" | concentrations |
| **T2** | Change in PM10 and PM2.5 (µg/m³) at places and nodes, hourly and 24 h, with intervals; exceedances of the 24 h standards | emission ranges, validated engine, baseline | "modelled change in dust at this place, +/- range" | "pollution will fall by X" as a promise; any figure before gate V3 |
| **T3** | Population-weighted change in concentration; days above a standard | T2 and a current population grid | "modelled change in concentration people live in" | deaths, illness, or "lives saved" |
| **T4** | Health or cost effects | T3 plus concentration-response functions and baseline rates | only with cited functions | any figure without them |

Every number on the page carries a provenance label (Observed, Derived, Modelled, Estimated, Reference), as in `docs/AIR_SANDBOX_PLAN.md`. The tier of a result is shown, and the UI refuses to show a higher tier than has passed its gate.

## 6. Data: what we have, what is missing, how to get it without letters

| Need | Have | Missing | Route (no outreach assumed) |
|---|---|---|---|
| Source locations | GEM mines and boundaries (some from a BCCL report), OSM outlines, 131 mines and plants | pit geometry and depth, haul routes, dumps, stockpiles | satellite imagery and the DEM; BCCL and CCL public environmental monitoring reports; OSM |
| Activity data | GEM output and capacity per mine | OB removal, trips per day, blasting | company annual reports; environmental clearance documents (public); later a request, parked |
| Emission factors | none | factors for Indian coal dust | AP-42 as a first range; CSIR-CIMFR and CMPDI studies |
| Meteorology | ERA5 hourly 10 m wind, one point | 1 to 3 km field, mixing height, local wind | WRF run; add a wind sensor to our nodes |
| Terrain, land cover | FABDEM 30 m, WorldCover | pit-scale terrain (bare-earth DEMs smooth pits) | LiDAR or drone survey of one pit |
| Observations to test against | 2 CPCB stations in Jharkhand (with data-quality problems found in Phase 1) and 8 across the border | nodes near sources | **our own nodes**, calibrated beside reference stations |
| Speciation | none | coal-dust markers to separate sources | filter sampling in a campaign |
| Population | Census 2011 at place centres | a current grid | state estimates; WorldPop was dropped on 9 Nov as overstating, so a grid needs a fresh decision |

## 7. Validation: gates set before results are seen

| Gate | Test | Pass condition (fixed in advance) |
|---|---|---|
| **V0 numerics** | unit tests; mass conserved; steady-state limit equals the analytic plume | done for the prototype; a consistency check only |
| **V1 benchmark** | the engine against a reference model (AERMOD, GRAL, HYSPLIT) on identical simple cases, flat terrain, unit release | agreement in dispersion factors within a stated factor over the cases |
| **V2 field evaluation** | modelled against observed concentrations at nodes: paired in time and place; **upwind-downwind increments** around one mine; by wind sector (observed concentration against wind direction from the mine) | model-evaluation metrics commonly used for dispersion models: fraction of predictions within a factor of 2 (FAC2 at least 0.5), fractional bias within +/- 0.3, normalised mean square error at most 1.5 (the criteria usually attributed to Chang and Hanna, 2004; to be checked against the paper before we fix them), plus rank agreement |
| **V3 event test** | natural experiments: a mine shutdown, a holiday, the monsoon; compare the modelled change with the observed change, with control sites (difference in differences) | the sign and rough size of the change match, within the stated range |
| **V4 intervention trial** | a real intervention (for example watering one haul-road segment) with before and after monitoring and a control site | modelled and observed change agree within the interval |
| **Uncertainty** | do the 90% intervals contain about 90% of observations? | coverage near the stated level |

Until V3 is passed, no T2 number is shown. Until V2, no concentration of any kind is shown. A model that fails V2 is changed or dropped, not relabelled. Today the screening plume has **failed** a coarse form of V2
(station ranking), which is why the prototype shows only tracer.

## 8. Target architecture

```
activity data + factors + controls  ->  EMISSION module  (E(t) per source, with ranges and provenance)
recorded / forecast weather         ->  METEOROLOGY module (hourly field, mixing height, uncertainty)
sources geometry + terrain          ->  DISPERSION engine (pluggable: prototype puff | AERMOD | GRAL | HYSPLIT)  -> chi/Q per source, receptor, hour
scenario (delta E, timing)          ->  SCENARIO engine   (sum of dE x chi/Q, ensemble over ranges)
stations + nodes                    ->  BASELINE and BIAS correction (background; assimilate observations)
population grid                     ->  EXPOSURE module   (population-weighted change, exceedances)
all of the above + observations     ->  EVALUATION harness (V0 to V4 metrics, kept as the model changes)
                                        UI = read-only consumer: shows tier, provenance label and range for every number
```

Compute: chi/Q for a season of hours per source runs as a batch job (server), not in the browser; the browser reads stored chi/Q and does the linear scenario sum, which is what makes it interactive.

## 9. What the prototype keeps and what must change

| Keep | Change |
|---|---|
| The unit-release idea (it is chi/Q) | Real source geometries: roads as lines, pits and dumps as areas or open-pit sources, stacks as tall points |
| Baseline, scenario and difference under identical weather; the time slider | Emissions as separate, sourced, ranged inputs; chi/Q stored apart from them |
| Honest labelling and the "unvalidated" badge | A validated engine; particle size, settling and deposition; mixing height |
| The 12 hour spin-up (tracer already released keeps moving) | A 1 to 3 km wind field instead of one 10 m point |
| The hourly recorded-wind approach | An evaluation harness against node data from the start |

## 10. Staged roadmap with stop conditions

1. **Now (no hardware):** freeze the prototype; build the source inventory of one mine from public documents and imagery (geometry, haul routes, practices); pick the engine by bake-off on that mine (V1); draw up the field campaign.
2. **With 2 prototype nodes:** co-locate with a reference station (calibration); a short upwind-downwind pair around one mine; first V2 look with a wind sensor. **Stop** if the engine cannot reproduce wind-sector patterns of observed dust around the mine.
3. **With 12 nodes:** season-long V2 and V3 (natural experiments); calibrate the baseline; first T2 outputs for that mine only, with intervals, behind the gate.
4. **A trial:** one real haul-road intervention with a control (V4). Only after it does the page offer intervention what-ifs for other mines.
5. **Later:** exposure (T3) with a current population grid; secondary PM through a regional model; health only with cited functions.

## 11. Decisions needed from the owner

1. Confirm the first target question: **Q2, primary dust change from one coal mine's activities**, validated at one mine before any other.
2. Engine: bake-off between AERMOD and GRAL (and HYSPLIT as a benchmark), or start from AERMOD for its open-pit source type and regulatory standing.
3. Which mine to start with, chosen by access (where could a node pair and a wind sensor stand) as much as by size.
4. Whether outreach (to mine operators and the pollution board for activity data) stays parked; the plan above works from public documents first.
5. Whether the prototype page stays visible to commanders (labelled) or is hidden until V2.

## Sources read or checked, 13 Nov 2026

- US EPA AP-42, [Chapter 11.9 Western Surface Coal Mining](https://www3.epa.gov/ttnchie1/ap42/ch11/final/c11s09.pdf) and [Section 13.2.2 Unpaved Roads](https://www.epa.gov/sites/default/files/2020-10/documents/13.2.2_unpaved_roads.pdf): summaries only; equations and constants to be taken from the current files.
- US EPA, AERMOD user's guide ([EPA-454/B-24-007](https://gaftp.epa.gov/air/aqmg/SCRAM/models/preferred/aermod/aermod_userguide.pdf)) and a 2019 modelers' workshop presentation on OPENPIT and blast sources: the OPENPIT source type was seen in third-party and workshop material; check the keyword in the current guide.
- NOAA ARL, [HYSPLIT model limitations](https://www.hysplit-pub.noaa.gov/hysplitpublic/limitations.html) and [User's Guide](https://ready2.arl.noaa.gov/hysplitusersguide/S441.htm): a unit release gives a dispersion factor, not a concentration.
- Chang and Hanna (2004), "Air quality model performance evaluation", Meteorology and Atmospheric Physics 87:167-196 ([DOI](https://www.doi.org/10.1007/S00703-003-0070-7)): thresholds above come from secondary sources that cite it and **must be checked in the paper**.
- Earlier in this project: Breathe London, Beijing's sensor network, IS 5182 (Part 14) and the CPCB 2003 guideline (see `docs/SITING_AND_AUDIT_PLAN.md`); the Phase 2 test of the screening plume (same file).
