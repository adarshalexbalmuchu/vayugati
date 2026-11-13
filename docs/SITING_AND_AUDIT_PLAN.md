# Siting, station audit and influence engine: plan (13 Nov 2026)

Status: agreed direction, phase 0 built. Follows the platform's rules: only published facts with a named source, "about" for approximations, nothing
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
| 2. Influence engine and siting | Terrain-aware source-receptor influence per unit emission (no inventory needed), precomputed for wind classes, looked up for a live layer; one ranking per monitoring objective, no blended score; "Plan monitors" panel; export. First question: which towns lie downwind of the Dhanbad-Jharia-Bokaro coalfield and its plants, by season | Bake-off AERMOD against a simple Gaussian baseline; rank agreement with the Asansol-Durgapur stations; results unchanged when the grid origin moves; TROPOMI NO2/SO2 plume direction as a station-free check (resolution not yet checked) |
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
