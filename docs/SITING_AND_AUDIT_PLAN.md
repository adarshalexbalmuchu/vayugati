# Siting, station audit and influence engine: plan (13 Nov 2026)

Status: agreed direction, phases 0 and 1 built; phase 2 engine built and tested, and it did not pass its gate (see below). Follows the platform's rules: only published facts with a named source, "about" for approximations, nothing
we calculate shown as an official figure, simulations stamped "what-if, not a forecast", every layer shows inside an open district only.

## Why this and not another data layer

Aggregated public data is a commodity; a government portal can match it. What a government will not publish about itself, and what a portal does not
answer, is (1) whether its own monitors work, (2) where the next monitors should go, and (3) which sources influence which places. Each is a decision
for a named user (the state pollution board, a city, a funder). Our own sensors, when they run, add data nobody else has.

Prior art, said plainly: network-design studies exist for India (CAP-India, EPFL 2021, for Kanpur, Lucknow, Pune and Nashik: reports, not a tool; a 2025
Science Advances 10 km PM2.5 paper that proposes monitor locations); AERMOD studies of Jharia mines (Kundu and Pal 2018) and a Singrauli validation
that found AERMOD under-predicting (R2 0.38 for PM10); the IITM Decision Support System (WRF-Chem, 10 km) for Delhi. What we found no sign of: an open,
clickable tool for Jharkhand's coalfield that also checks whether the existing monitors work.

## Phases

| Phase | What | Gate |
|---|---|---|
| 0. Register | Monitors named in public records, each with source and how its position is known; a map layer. **Built 13 Nov 2026** (`scripts/jharkhand/monitor_register.py`, layer "Air monitors named in public records") | Each tier B point sits on its named place in the imagery, else it is not drawn (check by eye on the satellite layer) |
| 1. Station status | **Built 13 Nov 2026** (see result below). History for the 9 continuous stations of the belt (`station_history.py`, OpenAQ hourly, 1 Nov 2025 on); three flags in `app/station_checks.py`: A barely moved (a day under 3% spread), B same non-zero value for 12+ hours, C exactly zero for 12+ hours; station card "Our check of its readings" for the two Jharkhand stations (`station_status.py` writes `station_status.json`). Wording: facts and the rules, never "faulty"; flags, not deletions (EPA 2021 Level 0) | Done: run on Asansol and Durgapur and read flagged days by eye (result below) |
| 2. Influence engine and siting (**engine built 13 Nov 2026; gate not passed, see result**) | Terrain-aware source-receptor influence per unit emission (no inventory needed), precomputed for wind classes, looked up for a live layer; one ranking per monitoring objective, no blended score; "Plan monitors" panel; export. First question: which towns lie downwind of the Dhanbad-Jharia-Bokaro coalfield and its plants, by season | Bake-off AERMOD against a simple Gaussian baseline; rank agreement with the Asansol-Durgapur stations; results unchanged when the grid origin moves; TROPOMI NO2/SO2 plume direction as a station-free check (resolution not yet checked) |
| 3. 3D view | The influence field draped on terrain, wind particles, time slider; vertical scale labelled. Smoke layers are thin (rice-residue smoke injected about 0.7 km): 3D mostly communicates | Spike first: deck.gl layers do not drape on MapLibre terrain |
| 4. Own sensors | Sensor network twin; our readings feed phases 1 and 2 | Hardware (the Cubic quote expired 12 Nov 2026: status unknown) |

### Phase 1 result (13 Nov 2026, 1 Nov 2025 to 13 Nov 2026, hourly OpenAQ values)

Share of days with any reading flagged, per pollutant, at the 7 stations of Asansol and Durgapur (taken as comparison stations) against the two Jharkhand stations:

- PM2.5, PM10, CO, O3: the comparison stations are almost clean (check A 0-3% of days for PM and CO, up to 9% for O3 at one station; B and C at most 3.3%).
  Jorapokhar: CO barely moved on 70% of days, NO2 on 71%, PM2.5 on 11%. Sardar Patel Nagar: CO had exactly zero for 12+ hours on 26% of days.
- SO2 and NO2: **the comparison stations are not clean controls.** SO2 barely moved on 70% of days at Sidhu Kanhu (Durgapur), 51% at Evelyn Lodge, 31% at
  PCBL; NO2 on 26% at Mahabir Colliery (Asansol). Read by eye these days are flat (SO2 near 20.0 for hours; NO2 near 1.65 all day), so the flags look
  right, but it means **no false-positive rate can be measured for SO2 and NO2 from these stations**, and "working neighbour" cannot be assumed. Without
  the operators' calibration logs we cannot say why they are flat.
- Jorapokhar SO2 holds exactly one non-zero value (3.27) for 12+ hours on 193 days; NO2 jitters about 6.3 all day; both match the earlier "NO2 stuck" finding,
  and CO is new.
- Zero runs are a separate pattern (check C): all pollutants read exactly 0 on 1-2 Nov 2025 at Jorapokhar; Sardar Patel Nagar CO reads exactly 0 for 18 hours
  on some days. Zero can be a placeholder for a dead feed or a clipped baseline, so it is counted apart from a repeated non-zero value.
- Sardar Patel Nagar stopped reporting PM10 on 22 Aug 2026 and SO2 on 19 Oct 2026 (the card says "last reading" for a pollutant that stopped earlier).
- Check B alone had counted zero runs and could exceed the number of days with readings; fixed (days with any reading are the denominator; zero runs are check C).

### Phase 2 result so far (13 Nov 2026): the plume baseline does not pass its gate

Built: `app/influence.py` (screening Gaussian plume, Briggs 1973 curves, wind classes; 7 tests), `scripts/jharkhand/influence_sources.py` (131 operating coal mines and
plants from Global Energy Monitor, Jharkhand and the Raniganj side of West Bengal), `belt_wind.py` (hourly ERA5 10 m wind, 2015 to 7 Nov 2026, one point at the coalfield),
`influence_check.py` (the gate test) and `influence_q1.py` (the downwind question). Wind for the 9 stations is that one point: ERA5 is a 25 km grid.

**Gate test** (primary setting fixed before looking: open-country curves, neutral class D, 1 m/s floor, all sources equal). For each day with 6 or more of the 9 stations
trustworthy (18+ hourly values, none of the Phase 1 flags), rank the stations by observed daily PM2.5 and by the model's daily influence, and take the rank correlation.
- Median daily correlation +0.107 (59% of 316 days positive); the null, the same observed days paired with the model of random other days, has mean +0.094 and 95th percentile +0.143. **Not above the null.**
  So which station is dirtiest on a day is not explained by which one the wind puts downwind of the mines and plants; the small positive value comes from the fixed geography (the
  null has it too). Variants (urban curves, day C / night E, mines only, size weights, PM10) are all inside the null; two "plants only" variants clear a null whose 95th percentile is 0.000, with correlations of
  +0.04 and +0.01, which is nothing.
- **The test could have seen a real signal:** with synthetic readings built from the model plus noise, it finds +0.49 to +0.82 against a null near +0.2.
- Second test, hour by hour: after removing month, hour of day and wind speed, the model's direction factor correlates +0.01 to +0.08 with PM2.5 at the 9 stations. Three stations
  (Sidhu Kanhu, PCBL, Evelyn Lodge, all Durgapur or Asansol) are just above their chance range, none below, and none of the Jharkhand stations (Jorapokhar +0.01, Sardar Patel Nagar -0.01). An effect that small explains well under 1% of the hourly variation.
- Reading: with these 9 stations and PM, a wind-and-distance plume model adds nothing we can show. Likely reasons (not tested): 7 of the 9 stations are in one 40 km cluster at Asansol and Durgapur; PM2.5 is dominated by regional
  and local sources (traffic, cooking, burning) the model lacks; no emission inventory; one ERA5 wind for the whole area; pit inversions. SO2 and NO2, which would suit coal sources better, are flat at several stations (Phase 1), so they cannot be the test.

**What this means for the plan**
- The model is not shown as a result anywhere, and AERMOD is not worth building next: a better plume code does not fix missing emissions and nine similar stations. The model becomes testable when our own sensors
  (phase 4) give co-located readings near sources, or if TROPOMI NO2 plume direction around the power plants (not yet checked, needs an Earth Engine run) shows the geometry is right.
- Siting (the "Plan monitors" panel) uses only criteria that need no model, as the S1 gate in `AIR_SANDBOX_PLAN.md` says: people living nearby (Census, WorldPop), distance to the operating sources, gaps between existing
  monitors, spacing. One ranking per objective, no blended score.
- The first question (towns downwind of the coalfield) is answered as a wind fact, not as exposure: `influence_q1.py` counts the hours in each season the wind blows from an operating source within 40 km toward a town (a 22.5 degree sector,
  the width of one wind-rose point). The ordering holds when the radius changes (rank correlation 0.86 to 0.94 between 20, 40 and 80 km). Examples (share of hours): Dhanbad city 43% in winter, 64% pre-monsoon, 73% monsoon; Bokaro Steel City 64% winter, 40% monsoon;
  Chas 64% winter; Ranchi 34% winter and 13% monsoon (nearest source 30 km); Hazaribag 9% winter, 51% monsoon; Deoghar 0% (nearest source 45 km). The highest values are small places inside the coalfield, which says where mines are as much as where the wind goes. Not yet a layer: it has no
  validation, and the platform's rule is no weak features.

Before phase 2: read CPCB's 2003 guideline and IS 5182 (Part 14) to fix the objective categories. The "three objectives" (population exposure, compliance,
source characterisation) are CAP-India's grouping of CPCB's objectives, not CPCB's own list; the EU classes (traffic, industrial, urban and rural
background) differ.

## Rules decided

- Per-objective rankings plus an overlap view ("high on more than one objective"); no blended score. A weighted composite would need weights we would
  have to invent and needs a sensitivity test (OECD/JRC composite-indicator handbook).
- Station status shows flagged-day counts with the rule named and the raw chart beside them, labelled as derived by us. It never says a monitor is
  faulty. Monitors not in the national feed show the plain fact "not in the national feed, status unknown".
- Influence, not concentration: without emission data and validation, only relative influence and ranking are shown (AERMOD under-predicts across
  whole coalfields, and pit inversions are not captured).
- No outreach is assumed. Letters or RTI to JSPCB and the Dhanbad Municipal Corporation (coordinates, status, calibration logs, planned sites) are parked
  until the owner decides; everything above works without them.

## Public records found 13 Nov 2026 (see also the memory note and `monitor_register.py`)

- NGT filing, OA 687/2023 (Nov 2023): the 10 municipal continuous monitors by name and place, no coordinates, "Completed".
- Dhanbad NCAP city action plan: 5 NAMP stations with coordinates (operational since 2009-10), one CAAQMS at Digwadih, two more sanctioned.
- Press, not read in full: 12 real-time stations planned in the Kolhan region (2022); "over two dozen" real-time stations in the state, mostly PPP (2024).
- Not yet read: parliamentary annexures with state-wise station lists (the sansad.in link returned a web page, not the PDF); JSPCB's own website.

## Open questions

1. Does CPCB's own data-validation protocol include a constant-value test we should cite instead of our 3%?
2. Should the documented-but-unconfirmed monitors with only a locality name stay off the map until positions arrive (current choice: yes)?
3. Is the Delhi stuck-rule comparison (our 24 h rule flags 0.1-1.9% of station-days; a 12-hour exact-repeat rule flags 0.5-0.8%, mostly different days)
   repeated on Jharkhand-area data? Not yet.
