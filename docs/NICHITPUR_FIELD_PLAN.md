# Nichitpur field-measurement plan (draft for approval, 14 Nov 2026)

**Status: a plan only.** Nothing has been purchased, installed or measured, no one has been asked for access, and no Phase 1 work has started. The Phase 0 road-dust model is **a completed engineering feasibility exercise, not an evaluated environmental model**; its numbers are not predictions for Nichitpur, and the available literature does not support narrowing the Nichitpur silt or emission-factor assumptions ([INDIAN_ROAD_DUST_EVIDENCE.md](INDIAN_ROAD_DUST_EVIDENCE.md)). The purpose of this plan is to measure what the model cannot take from literature. Written for the project owner and BCCL/CMPDI technical staff who would host it.

## 1. Scientific questions, and what each measurement answers

| # | Question | Measurement | Model input it replaces | Audit rank |
|---|---|---|---|---|
| Q1 | What is the silt content of this road's loose surface material (AP-42 definition), and how much does it vary along the road and over weeks? | Road-surface sampling and dry sieving, AP-42 Appendices C.1 and C.2 | silt (assumed 2.8 to 18%) | 1 |
| Q2 | How much wetter is the surface after a water pass, and how fast does it dry under traffic and sun? | Surface-moisture sampling before and after passes, with spray logs | post-pass moisture ratio and drying rate (assumed) | 4 |
| Q3 | How many trucks, of what weight, when? | Weighbridge records plus short manual or video counts | trips, hours, rest days (assumed 94 trips, 06 to 22 h, every day) | 2 |
| Q4 | What wind, temperature, radiation and rain occur at the road, and how often is it calm? Is ERA5 biased there? | A mast at the road | ERA5 wind (scenario factor 0.35 to 1.3) | 3 |
| Q5 | Is there a measurable PM10 increment downwind of the road, does it vary with wind direction, traffic and watering as the model says, and how large is the noise between a paired upwind and downwind site? | Paired reference-grade PM10 with the mast, plus a regional background | the model's concentration, and the power calculation's assumed noise | 8 |
| Q6 | Which other sources reach the same receptors (neighbouring mines, siding, rail, kilns, village burning)? | Source survey and wind-sector analysis | none yet | n/a |

## 2. Measurements: methods, equipment, locations, duration

Distances use the **road trace**, which does not yet exist; nothing below invents one. Item 1 of the verification list in NICHITPUR_EVIDENCE.md comes first.

| # | Measurement | Method and minimum equipment | Where | When and how long |
|---|---|---|---|---|
| M1 | **Road silt** (v2: on three bases from the same samples: AP-42 whole-sample dry sieve; below 4 mm; below 2 mm, to bridge Indian literature values) | AP-42 C.1: loose material from a 0.3 m wide strip across the wheel track, swept with a whisk broom, **one sample per 0.8 km of road** (composite of at least 3 increments per 4.8 km), gross sample 5 to 23 kg, at least 400 g for analysis; AP-42 C.2: split with a riffle, oven-dry at about 110 °C, dry-sieve (ASTM C-136), silt = fraction passing 200 mesh (75 µm). Kit: broom, pans, buckets with liners, riffle splitter, oven, balance, 200-mesh and other sieves, sieve shaker | the Nichitpur-to-siding route and the section where the PM10 pair stands; extra samples at the pair | at least 4 sampling rounds over the 4 to 6 weeks of Phase 1a (dry day, after grading, after rain, a normal day); repeat monthly in Phase 1b. Pair with a nearby non-haul road of different surface to see the spread |
| M2 | **Road moisture before and after watering** | Surface samples from the same wheel-track strip at fixed points: just before a water pass, then about 5, 15, 30, 60 and 120 min after, in sealed containers; oven-dry gravimetric moisture (ASTM D2216); record each pass (time, tanker volume, route, speed) and the same hour's sun, temperature and truck count. Kit: sealed tins, balance, oven (or a calibrated moisture meter checked against the oven) | 2 stations on the route | at least 6 spray cycles, three on hot, dry days and three cooler or humid; ideally also a day with no watering as the unwatered reference (needed for the moisture ratio) |
| M3 | **Truck activity** | BCCL weighbridge records at the Nichitpur weighbridge and at the Bansjora siding (trips, gross and tare weight, time stamp); 3 days of video or manual counts on the route to check against the records; truck type and capacity; shift and rest-day pattern | records from BCCL; counts at the PM10 pair | records for the whole campaign; counts on 3 days |
| M4 | **Local meteorology** | Mast with wind speed and direction (10 m, starting threshold at or below 0.3 m/s, so calms are seen), temperature and humidity, pyranometer, rain gauge, pressure; data logger, 1 to 10 min averages; solar or mine-supply power; calibration certificate | beside the PM10 pair, clear of buildings and dumps | install first; run at least 4 weeks before and during all PM10 measurements |
| M5 | **Paired PM10** (v2: add a co-located high-volume SPM sampler at each site so Chaulya-type SPM and AP-42-type PM10 can be related for this road; record vehicle passes in both directions per hour, dumper payload and tare) | Reference-grade or equivalence-demonstrated continuous PM10 (beta attenuation or equivalent) with **co-located 24 h gravimetric filters** (IS 5182 Part 23 / the CMPDI respirable-dust method) for calibration; filters retained for later chemistry. Minimum 3 monitors at the road: **upwind**, **downwind near** and **downwind far**, on a line across the road along the prevailing wind, plus a **regional background** monitor 1 to 2 km away outside the plume or the existing CMPDI station A8 if its data can be had. Because wind reverses, a second upwind/downwind pair on the opposite side is the preferred upgrade. Suggested distances to start from: near 30 to 50 m, far 100 to 150 m (the model's 100 m receptor), to be set from the trace and a site visit | on the route, away from junctions, the siding, other mines' roads and kilns; positions decided on site | at least **90 to 120 calendar days** (the audit's illustration for a central-size effect with reference-grade instruments), longer if the measured pair noise or effect is worse; re-do the power calculation after Phase 1a with real noise |
| M6 | **Co-located low-cost PM sensors** (optional) | 2 to 3 units beside a reference monitor to learn their error for this dust before any wider use | at M5 sites | whole PM10 period |
| M7 | **Competing-source survey** | Walked inventory with photographs and coordinates within 3 km: Sendra Bansjora (1.0 km SSW), East Bassuriya (1.5 km E), Tetulmari (1.8 km NW), the Bansjora siding and rail, brick kilns, village burning; a plan for wind-sector analysis | within 3 km | once before M5, updated monthly |
| M8 | **Quality control** | Flow and leak checks, field blanks, filter handling log, balance checks, mast calibration, co-location of the PM10 units for a few days before deployment, chain of custody | all | throughout |

**Phasing and gates.** *Phase 1a (4 to 6 weeks):* M1 to M4, M7 only (no PM10 yet) and a site visit; **gate:** is there a usable trace, do the silt and moisture values fall inside the assumed ranges, are the records obtainable? *Phase 1b (about 4 months):* M5 (with M6) alongside M1 to M4 and M8; **gate:** power calculation re-done on measured noise before any intervention comparison. *Phase 1c (optional, needs BCCL to change operations):* randomised alternate-day or period-by-period watering regimes, analysed as in the audit. A concentration-model comparison is made only after Phase 1b, and any statement about Nichitpur is limited to what these measurements support.

## 3. Permissions and logistics (all needed before any field work)

- **BCCL:** written permission and a point of contact from Environment Department (HQ) and Sijua Area management; mine-area access with safety induction and PPE; escort and vehicle passes on the haul road; **agreement on where equipment may stand**, on power, and on security of the equipment; access to weighbridge and spray records; agreement on data sharing and publication (BCCL to see results before publication).
- **CMPDI RI-II:** BCCL's existing monitoring contractor; consult it on co-location with station A8, sharing its fortnightly data, and lab capacity for gravimetric filters and sieving.
- **Mine safety rules (DGMS)** and BCCL's own: siting near an operating road needs a risk assessment; no work on the carriageway without a spotter.
- **Off-lease sites (village side):** landowner or panchayat consent; and a note to JSPCB's Dhanbad regional office if a monitor stands near a regulatory station.
- **Data and ethics:** no human subjects; community communication about what is being measured and why.
- **Timing:** monsoon (about June to September) and winter fog both change roads and instruments; choose Phase 1b to cover at least one dry-season month and, if possible, the start of the rains.

## 4. Indicative costs (planning allowances, not quotes; nothing has been priced with a supplier)

| Item | Basis | Allowance |
|---|---|---|
| Silt kit (riffle splitter, sieves, shaker, oven, balance, containers) | not researched; allowance for ordinary laboratory equipment, or do the sieving at a CMPDI/IIT(ISM) laboratory | ₹1 to 3 lakh, or lab fees |
| Moisture sampling (tins, balance; oven shared with the silt kit) | allowance | ₹0.2 to 0.5 lakh |
| Traffic counts (a camera or two) and staff time for 3 count days | allowance | ₹0.3 to 1 lakh |
| Mast, anemometer, pyranometer, rain gauge, logger, power | consumer ultrasonic stations list for about US$400 to 900 but are not research grade; research-grade mast with calibration is not researched | ₹3 to 8 lakh |
| Reference PM10 monitors, 3 to 4 | one dealer lists a beta-attenuation monitor at about US$7,500 (single reseller, accessories and import extra, price unconfirmed); Indian gravimetric respirable-dust samplers are listed at about ₹50,000 to 65,000 each | **about US$25,000 to 35,000 for continuous monitors** plus ₹2 to 3 lakh for 3 to 4 gravimetric samplers; hiring or borrowing from CMPDI/IIT(ISM) is the alternative |
| Low-cost sensors (optional) | not researched | ₹0.5 to 2 lakh |
| Filter, lab and consumables (weighing, later chemistry) | not researched | ₹2 to 5 lakh |
| Staff, travel, site work for about 5 to 6 months | not estimated | the largest uncertain item |

**Order of magnitude (assumptions, not a budget):** Phase 1a alone (M1 to M4, M7) about **₹5 to 12 lakh** plus staff; the full Phase 1b with purchased reference-grade monitors likely **several tens of lakh rupees** (very roughly ₹40 to 70 lakh including staff), much less if BCCL/CMPDI lend monitors and laboratory time. Prices need supplier quotes before any decision.

## 4b. What each result would change

| If we measure ... | We can ... |
|---|---|
| silt in or outside 2.8 to 18%, and its spread | replace the assumed range with a measured, site-specific range (the largest single driver of the absolute level) |
| moisture ratio and drying rate after passes | give the watering effect an evidence base, or show it is smaller or larger than assumed |
| trips and hours | replace the assumed traffic profile |
| wind and calms at the road | test the ERA5 factor (0.35 to 1.3) and calm-hour treatment |
| the paired PM10 increment and its noise | do the first real V-CONC test; redo the power calculation; decide whether an intervention trial is feasible |
| the competing-source picture | decide whether the site is clean enough for attribution to the road |

## 5. Decisions needed from the owner before Phase 1 starts
1. Approve Phase 1a only (characterisation, no PM10 purchase), or Phases 1a and 1b.
2. Who leads the field work (project team, CMPDI RI-II, IIT(ISM), jointly) and who pays.
3. Whether to ask BCCL for permission after the reply to the current data request, or in the same conversation.
4. Hire or borrow versus buy the reference PM10 monitors.

**Not done:** no purchase, no site visit, no contact with BCCL beyond the existing thread, no new scenarios, no change to the public simulation or interface. Phase 1 will not begin until this plan is reported and approved.
