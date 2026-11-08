# Air quality sandbox plan (proposal, 9 Nov 2026)

Status: proposal for the owner to choose from. Nothing here is built. It follows the platform's standards: credible sources only,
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
