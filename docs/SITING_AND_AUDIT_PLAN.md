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
| 1. Station status | History for stations in and near the coalfield; two flags (whole-day low variation, our rule; partial-day repeat of identical hours); station card with the raw chart, flags and the rule named. Wording: "suspect", never "faulty"; flags, not deletions (EPA 2021 Best Practices, Level 0) | Run on Asansol and Durgapur (known neighbours); review a sample of flagged days by eye: do they look frozen? Say the 3% threshold is ours (nothing prescribes it) |
| 2. Influence engine and siting | Terrain-aware source-receptor influence per unit emission (no inventory needed), precomputed for wind classes, looked up for a live layer; one ranking per monitoring objective, no blended score; "Plan monitors" panel; export. First question: which towns lie downwind of the Dhanbad-Jharia-Bokaro coalfield and its plants, by season | Bake-off AERMOD against a simple Gaussian baseline; rank agreement with the Asansol-Durgapur stations; results unchanged when the grid origin moves; TROPOMI NO2/SO2 plume direction as a station-free check (resolution not yet checked) |
| 3. 3D view | The influence field draped on terrain, wind particles, time slider; vertical scale labelled. Smoke layers are thin (rice-residue smoke injected about 0.7 km): 3D mostly communicates | Spike first: deck.gl layers do not drape on MapLibre terrain |
| 4. Own sensors | Sensor network twin; our readings feed phases 1 and 2 | Hardware (the Cubic quote expired 12 Nov 2026: status unknown) |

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
