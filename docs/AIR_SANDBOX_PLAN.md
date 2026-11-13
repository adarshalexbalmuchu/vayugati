# Air quality sandbox plan (proposal, 9 Nov 2026)

Status: proposal for the owner to choose from. **First slice built 13 Nov 2026** (see "Built so far" at the end): a coal-mine what-if on the Dhanbad map. The rest is not built. It follows the platform's standards: credible sources only,
every source credited, simulations labelled as what-if (never forecasts), inputs and limits listed, no made-up precision.

## 1. What a sandbox means here

A tool where a user changes one thing (a source, a monitor position, the wind) and sees what a stated model says would change, with
the inputs, the limits and an uncertainty range beside it. Every run carries the stamp **"Simulation: what-if, not a forecast"** and a
provenance label on each number (Observed, Derived, Modelled, Estimated, Reference; the labels Jala Drishti uses). Until a model has
been checked against measurements in Jharkhand, results are shown as **relative** change and ranking, not as absolute µg/m3.

## 2. Starting point

**Already in the repository**
- VayuTrace: a forward model (emissions to estimated concentration, Gaussian kernel with wind and distance weights, dust module, Monte
  Carlo bands), a validation harness (`ingest/scripts/validate_vayutrace.py`: does a higher score mean a higher observed value?), sigma
  calibration, a stuck-sensor QC, forecasts. It cannot validate the source split (no speciation): never claim it does.
- Jharkhand layers that act as inputs: coal mines and plants (Global Energy Monitor), OSM roads, satellite heat detections (FIRMS),
  Census villages and WorldPop density, terrain, land cover, a 3 km Dhanbad grid, 3D scene, scenario panel design (3D plan, Phase 4).

**Missing** (no open source found yet): an emission inventory for the Dhanbad-Jharia coal belt (output by mine, haul routes, traffic
counts), brick kiln locations, coal fire areas, street-scale meteorology, and any measured series to check a model against. Measured
air data in Jharkhand is thin: 4 continuous stations (Jorapokhar, 2 in Dhanbad, Pathardih), a few manual ones; Jorapokhar's NO2 is stuck.
Phase 1 hardware (2 prototypes, then 12 six-pollutant nodes) is planned, quotes pending.

**Landscape.** Airawat (IIT Kanpur) claims hyperlocal monitoring and a decision-support system in Delhi and UP. Position: open methods,
independent validation, states outside their footprint (see the competitor note).

## 3. The sandbox types

| # | Sandbox | Question it answers | Needs | Evidence base | When |
|---|---|---|---|---|---|
| S1 | **Network design** | Where should the 12 nodes go, and what would N nodes see or miss? | Sources, population, wind, roads, terrain, existing monitors | Observing-system simulation experiments (OSSE) and network-design methods; precedents Breathe London, RIVM Samen Meten (to verify) | **Now** (no hardware) |
| S2 | **Sensor network twin** | Will our QC and calibration plan catch stuck, drifting or humidity-biased sensors? How much co-location is enough? | A model field plus injected faults; the existing QC rules | Low-cost sensor correction literature (humidity effects, co-location), our own stuck-sensor findings (to verify) | When prototypes arrive |
| S3 | **Source what-if** | If this source is cut by X% (dust control on a haul road, a cluster closed), how much does PM change nearby, in relative terms? | Emission weights, intervention efficiency ranges from papers, validation from node data | Forward dispersion modelling; ISRM-style scenarios (the model's native use) | After about 3-6 months of node data |
| S4 | **Wind footprint** | Where would dust or smoke from this mine or fire go in tonight's wind? | Wind (ERA5 / Open-Meteo), boundary layer height, source point | Plume or footprint models; shown as **illustrative** only | Any time, low credibility; useful for siting |
| S5 | **Exposure** | How many people live in the affected area under a scenario? | S3 fields, WorldPop, Census | Population-weighted exposure; health burden needs concentration-response functions (a separate, heavier claim) | After S3 |
| S6 | **Intervention portfolio** | Which measures give the most reduction per rupee across a town? | Unit costs, efficiencies, S3 | NCAP-style planning | Later |

## 4. Recommendation and gates

**Start with S1 (network design), with S4 as a supporting view.** It serves the decision in front of us (where to put the nodes and how
to defend the choice to funders), needs no hardware, is backed by established methods, and is new for Jharkhand. S3 only becomes
credible with measurements, so it waits.

- **Phase A, S1 now.** Candidate grid over the Dhanbad-Jharia coalfield; score sites on population served, closeness to and spread
  across sources, downwind coverage, spacing, power and access. Output: ranked candidate sites with the reason for each, and a "what 6,
  12, 20 nodes see" comparison. **Gate:** if the modelled field has rank skill against the existing stations, scores may use it; if not,
  design uses only robust criteria (population, source proximity, spacing) and says so.
- **Phase B, S2 when prototypes arrive.** Inject faults into a synthetic field, test QC rules and the co-location plan, then repeat with
  real co-location data. **Gate:** QC catches the injected faults above a stated rate, else change rules before deployment.
- **Phase C, S3 with node data.** Relative what-if only; rank agreement with the nodes decides whether it is shown as a result or kept
  illustrative. **Gate:** no absolute numbers until calibrated against nodes.
- **Phase D, S5 and S6.**

## 5. Rules for every run

Stamp, inputs, sources, limits and uncertainty band shown; provenance label per number; relative change and ranking before absolute
values; the district rule applies; scenario links work inside the platform only; no health numbers without cited concentration-response
functions; any literature named here is checked (numbered reference) before it is cited anywhere.

## 6. First build, S1 (about 3 sessions)

1. Inputs as map layers (already there for the Jharkhand pack), plus the candidate grid and wind rose (ERA5, credited).
2. Scoring and greedy selection in a worker; constraints for spacing and co-location with a continuous station.
3. A "Plan monitors" panel on the Dhanbad map: N slider, ranked sites with reasons, what N nodes cover and miss, the stamp and the
   limits; export of the site list.
4. Tests for the scoring (known toy cases) and a check that results do not change with the grid origin.

## 7. Decisions needed from the owner

1. Which question comes first: where to put the nodes, or what to do about sources?
2. Who uses the sandbox first: funders and reviewers, town administrations (ULBs, JSPCB), or the public?
3. Hardware timeline (quotes expire 12 Nov 2026), which sets when S2 can start.
4. May S1 use a model tuned on Delhi, labelled as such, or only criteria that need no model?
5. Do we request emission data (coal output, haul routes) from the mine operators and JSPCB, knowing the answer may be slow?


## Built so far (13 Nov 2026)

> The architecture behind this prototype (the physical model, real scenario inputs, outputs by tier, data and validation gates) is in [WHAT_IF_ARCHITECTURE.md](WHAT_IF_ARCHITECTURE.md). The prototype is frozen until that is agreed.

**"What If: Air Transport"** (a prototype of a tracer-transport model; it does not predict changes in actual pollution, air quality or community exposure; its own page, `/simulate`, opened by the **What If** button in the Overview header before Refresh; `web/src/lib/transport.ts`, 18 tests; simulation and panels `components/map/context/whatIfCard.ts`; layout `pages/SimulatePage.tsx`; wind in `wind_hourly_belt.json`).
The first version was a steady-plume footprint with "share of mine air" percentages; it was replaced the same night after review (no baseline and no change, percentages that read as pollution reductions, mine output used as if it were emission, season-average wind only, no model skill). What a what-if simulation is: inputs
(sources and weather) go through a model; a scenario changes one input and reruns it; the result is the change against a baseline run under the same conditions, with a check against measurements. This page does the first three and is honest about the fourth.
- **Baseline:** every operating coal mine mapped in Dhanbad releases one unit of tracer an hour (a unit release, as NOAA HYSPLIT does when the release rate is unknown: the result is a dispersion factor, not a concentration). Mine output is NOT used: tonnes mined do not say how much dust is released, and a mine is many sources (excavation, loading, haul roads, stockpiles, blasting; EPA's AP-42 treats them separately).
- **Scenario:** one mine stops, runs at half or at double from a chosen hour, or a new mine starts at a spot clicked on the map. The same recorded wind is used for both runs; the run starts 12 hours before the change, so tracer already released keeps travelling after a mine stops.
- **Transport:** a Gaussian puff model with slugs (CALPUFF-style: the tracer released between two puffs is spread along the line between them, so the plume is smooth). A puff is released every 15 minutes, carried by the recorded hourly ERA5 10 m wind (one point, components interpolated between hours), and widens with the distance travelled by the Briggs (1973) open-country curves, neutral air, wind floor 1 m/s,
  initial size 200 m. A test checks that a long release reproduces the steady plume of `ingest/app/influence.py` within 15%, which another test checks against the Python numbers.
- **What you see:** the day and hour (1 Jan 2025 to 7 Nov 2026, IST), 12 or 24 hours, then Baseline / After the change / Difference on the map, frame by frame (30 minutes), with a play button and slider, the recorded wind at each frame, and the places that get less (or more) tracer ranked by how much the change reaches them, each with when it peaks. No percentages: bars compare places with each other only. A place within 2 km of the mine is flagged: wind from a 25 km grid cannot say where the air goes at that range. Census 2011 counts are shown with their year.
- **Not modelled (on the card):** wind that differs across the district or with height; the mixing-layer depth; particle settling and deposition; pits and their night-time inversions; plume rise; rain; chemistry; mines outside the district (the Raniganj mines across the border matter for the east); coal power plants (tall stacks need a different model); separate activities within a mine.
- **Not validated.** The steady version of this model did not rank nearby stations' PM2.5 better than chance. To become a concentration what-if it needs a release rate per activity (an emission inventory) and a baseline calibrated against our own node data; that waits for the nodes.
- **Next, in order:** compare a run against a day of node data when nodes exist; haul-road and stockpile sources as separate releases; vertical mixing and settling for dust; a spatially varying wind; a 3D view once the model is trusted.

**Layout of the page (redesigned the same night after a second review).** A map-first workspace, not a stack of cards: a simple header (one title, one line of description, an amber "Unvalidated" badge, a "Method and limits" panel that holds the scientific text); a fixed 320 px **Scenario setup** panel on the left (Source, Change, Weather as day, hour and 12 or 24 hours, and one **Run scenario** button; a notice when the setup has changed since the last run);
the map filling the rest, with the **Baseline / After the change / Difference** switch and the legend on it (blue = less modelled tracer, orange = more, "the direction of modelled change, not better or worse air", one fixed scale for all hours so the animation does not exaggerate), and the **playback bar** along its bottom (play, slider, "Hour 3 of 12", the date and the recorded wind);
and a short **places strip** under the map (a one-line summary, the ranked list when opened, capped at 30% of the height so the map stays large). The first run happens by itself and plays once from the moment of the change. On a screen narrower than 768 px the setup panel is a drawer behind a "Scenario setup" button.
Tested in headless Chrome at 1300, 820 and 390 px wide (no horizontal overflow; map 980x767, 500x603 and 390x417 respectively). The old in-map What if button and card were removed; the page is the only way in.
Checkpoint rule: not merged or deployed until the page has been looked at by a person on real devices, and until a run has been compared with node data once nodes exist. Agreement of the puff model with the earlier steady-plume code (a test) is a consistency check, not validation.
