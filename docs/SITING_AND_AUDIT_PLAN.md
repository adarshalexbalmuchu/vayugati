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

### Siting panel v3: zones for our own low-cost nodes, from how the UK and China do it (built 13 Nov 2026)

v1 (three sorts of towns) and v2 (greedy cover at the regulatory station density) were replaced. The owner's steer: place by the literature on dense low-cost networks, using people nearby, wind direction, nearby coal sites and
similar facts; do not size by the regulatory station count or radius. What was read, and what is taken:

- **Breathe London (UK)**, pilot technical report 2018-2020 and the Blueprint guide (EDF, Imperial College, Google, CERC; read in full where cited). Siting criteria: coverage across the whole area; fill gaps in the regulatory network; prioritise sensitive places such as primary
  schools and medical facilities; mix traffic levels and site types; reserve three "gold pods" (six more loaned later) for calibrating the rest by periodic co-location with reference monitors; power, weight, height and permissions. The Blueprint: "You don't need hundreds of monitors to get
  started ... prioritise sensitive and suspect areas ... like schools and hospitals near industrial facilities"; one reference monitor is needed to anchor the sensors. Microscale siting tested at three sites: effect minimal, so small sensors can go where reference stations cannot.
- **Beijing (China)**, Beijing Municipal Environmental Monitoring Center slides, 2018 (read): 1,500 PM2.5 sensors since the 2015 upgrade; layout principles even coverage, high density in key areas, dynamic calibration, elastic layout; 3 x 3 km grid in the plains (8 x 8 km in mountains), one sensor per
  grid cell; sensors compared with standard stations before installation and calibrated against them ("cloud quality control"). Lanzhou (448 micro stations, 500 m grid mapping; Wang et al. 2022, read) shows what dense networks are used for, not how they were sited. A Hebei standard (DB13/T 2545-2017: cells of 2 km or less, nearer the
  higher-emitting sources) and China's HJ 664-2013 (weigh urban area size, population, traffic and sources) were seen only in search summaries: **unverified**.
- **Fattoruso et al. 2020**, Atmosphere 11:1215 (abstract only; the full text was blocked): a site-suitability map for low-cost stations from emission patterns and street-canyon effects, picking hotspots of high spatial variability. We have no emission inventory or street geometry, so this is noted, not used.
- **CPCB 2003, 4.1(iii)** ("monitoring stations should be located in areas that are downwind from the sources") and **IS 5182 (Part 14) 8.1.4** (one upwind and one downwind of a source) for wind; **CPCB Table 4.2** (WHO 1977) for the industrial-side to residential split, 6 of 10 and 3 of 5. The checklist for the spot reuses
  IS 5182 / CPCB clearances (9.1 to 9.4, Tables 4.3 and 4.4) and Breathe London's logistics.

How it works (`web/src/lib/siting.ts`, 15 tests; card `sitingCard.ts`; opened by **Plan monitors** while Dhanbad is open). The user picks the number of nodes (2 prototypes, 6 or 12) and the season of wind (whole year by default):
1. **Calibration**: one node beside each reference-grade station in the district (Jorapokhar, Sardar Patel Nagar), while nodes last.
2. The rest are split 60:40, **source side** to **gap-filling**, alternating gap, source, gap, ...
3. **Gap-filling**: the 1 km square from which a node would newly reach the most people (each Census 2011 place's own count orders the choice; no sum is shown), where a place is covered when a monitor we hold or an earlier node is within 1.5 km (half Beijing's 3 km grid).
4. **Source side**: the square on which operating coal mines and plants within 3 km are most often upwind in the chosen season, preferring squares with a school, college or hospital within 1.5 km (OpenStreetMap, 297 listed around Dhanbad, partial; else squares with a place nearby).
   "Upwind" is the share of all hours the wind blows from the source toward the square (a 22.5 degree compass point), from ERA5 at one point (`wind_rose_belt.json`, built by `wind_rose_belt.py`).
5. Nodes at least 3 km apart (Beijing's grid), at least 1.5 km from any monitor we hold (including the 8 continuous stations across the border at Asansol and Durgapur, counted for coverage only). Squares in a lake or a mine outline are skipped; a road through a square is a hint.
Output: numbered squares on the map in three colours (calibration, gap, source side) with a 1.5 km circle; a card where each zone says why it is there (places newly reached, coal sites upwind with how often, schools and hospitals near, nearest monitor), the checklist with clauses, a folded basis, and a CSV.
What it shows (12 nodes, whole year): 2 calibration, then alternating gap and source-side zones; the first gap zone is the eastern towns (Chirkunda, Siuliban), 17 km from the nearest monitor; source-side zones fall near Rajpura, Mahlidih, Kairidih and other mines. In winter (wind from NNW, peak 335 degrees) the source side moves to the south-east of the
mines; in the monsoon (from ESE) to the north-west.

Limits, stated on the card: it places zones, not spots, and the spot is chosen on site; the wind is one ERA5 point for the whole district and is direction only. **The wind criterion is not validated here**: a plume model on the same wind did not rank nearby stations' PM2.5 better than chance (Phase 2 result), so source-side zones are
places to check, not proven hot spots, and the node data should decide. Places are Census centre points (village positions approximate); sensitive sites are volunteer-mapped; monitors we do not hold are not counted; the coal list is not complete; sources are the operating ones in Jharkhand, so sources across the border are missing.
Not done: a plan for several districts (the register of monitors exists only for Dhanbad); the full district-cover test (`test:cover`); an upwind and downwind pair as its own design; moving the nodes as the prototypes show how much the air varies across 1 to 2 km (the 1.5 km coverage and 3 km spacing are Beijing's, not measured here).
Hardware count: the plan assumes 2 prototypes then 12 nodes (AIR_SANDBOX_PLAN); the quote expired on 12 Nov 2026 and the current count is unknown, so the node count is an input.

### How far does one monitor speak for its surroundings? What our nine stations show (13 Nov 2026)

The 1.5 km coverage and 3 km spacing in the panel are Beijing's grid, a design choice, not a measured range for our nodes. The only local evidence is the nine continuous stations: `scripts/jharkhand/station_agreement.py` takes every pair (36), hourly PM2.5 and PM10 from 1 Nov 2025 on,
drops the days the Phase 1 checks flag, and measures the coefficient of divergence (COD: 0 identical, 0.2 and under conventionally called homogeneous, a convention from memory and not checked), the typical relative gap and the rank correlation, against the distance between the pair.
- Asansol and Durgapur only (21 pairs, 1.4 to 47 km): agreement barely changes with distance. PM2.5 median COD 0.28 for pairs 0-5 km, 5-20 km and 20-60 km apart (typical gap 27%, 31%, 38%; rank correlation 0.87, 0.79, 0.75). PM10 0.22, 0.24, 0.23. Even the two pairs 1.4 km apart differ typically by 27-35% (PM2.5)
  and 16-29% (PM10): a floor of siting and instrument differences, and PM there is mostly a regional level over tens of km.
- The two Jharkhand stations are different: Sardar Patel Nagar and Jorapokhar, 11 km apart, have PM2.5 COD 0.68 (typical gap 130%, rank correlation 0.00) and PM10 0.39 (rank correlation 0.25). Pairs with a Jharkhand station have median PM2.5 COD 0.48, against 0.28 among the Asansol and Durgapur stations. Air in the coalfield may vary a lot over about 10 km,
  which would favour hyperlocal nodes, but Jorapokhar's PM2.5 is uncorrelated with every station (and Phase 1 flagged 11% of its days), so this may be a data problem and not real variation. It cannot be told apart yet.
- Limits: 36 pairs, one Jharkhand pair, none between 8 and 11 km inside Jharkhand, nothing under 1.4 km; stations differ in siting and instruments, so a gap is not only distance.
So no range for a node can be read from this. The first 2 prototypes should measure it: a few nodes at about 1, 3 and 10 km apart in the coalfield for several weeks beside a reference station, then fit how agreement falls with distance and set the panel's radius and spacing from that (IS 5182 9.1 asks for the same kind of temporary simultaneous measurement).

Read 13 Nov 2026: CPCB 2003 lists five monitoring objectives (background data, status and trend, exposure level determination, scavenging behaviour, air quality management; 3.1) and IS 5182 (Part 14) lists seven, (a) to (g), of which the last is outside its scope (4.2). The "three objectives" are CAP-India's grouping, not either document's, and the station types are A to F (IS Table 1).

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
