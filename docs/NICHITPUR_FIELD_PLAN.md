# Nichitpur field-measurement plan, version 3 (draft for approval, 14 Nov 2026)

> **Superseded in part (14 Nov 2026):** the phasing (1a/1b), PM10 option choice and cost sections of this version are replaced by [PHASE1_PLAN.md](PHASE1_PLAN.md) (three stages, borrowed continuous monitors preferred, shared-infrastructure costs, go/no-go gates). The measurement list, sample counts and QA below remain the reference.

**Status: a plan only.** Nothing has been purchased, installed or measured; no one has been asked for access; Phase 1 has not started. The Phase 0 road-dust model is **a completed engineering feasibility exercise, not an evaluated environmental model**; its numbers are not predictions for Nichitpur. Neither the AP-42 literature nor the Indian studies (Mandal 2012, Chaulya 2002, read in full) let us narrow the silt or emission-factor assumptions ([INDIAN_ROAD_DUST_EVIDENCE.md](INDIAN_ROAD_DUST_EVIDENCE.md)); this plan measures what the model cannot take from literature. Written for the project owner and for the BCCL/CMPDI technical staff who would host it. Companion: [ROAD_SILT_PROTOCOL.md](ROAD_SILT_PROTOCOL.md).

**Changes from version 2** (owner decisions of 14 Nov 2026): the three-basis silt calculation is kept and is now one protocol; **co-located SPM monitoring is optional**, not mandatory; essential and optional work are separated; sample counts, repeats, QA and an itemised cost estimate are added; historical Indian silt values are **not** interchangeable with AP-42 silt unless sampling comparability is demonstrated.

## 1. Scientific questions

| # | Question | Essential measurement | Model input it replaces |
|---|---|---|---|
| Q1 | What is the silt content (AP-42 definition) of this road's loose surface material, and how variable is it? | E1 road silt | silt (assumed 2.8 to 18%) |
| Q2 | How much wetter is the surface after a water pass, and how fast does it dry? | E2 moisture before and after watering | post-pass moisture ratio and drying rate (assumed) |
| Q3 | How many trucks, of what weight, when? | E3 traffic | trips, hours, rest days (assumed) |
| Q4 | What wind, temperature, radiation and rain occur at the road, and how often is it calm? | E4 local meteorology | ERA5 wind (scenario factor 0.35 to 1.3) |
| Q5 | Is there a measurable PM10 increment downwind of the road, and what is the noise between a paired upwind and downwind site? | E5 paired PM10 | the model's concentration; the power calculation's assumed noise |
| Q6 | Which other sources reach the same receptors? | E6 source survey (and the analysis of E4 and E5 by wind sector) | none yet |

## 2. Essential and optional work

**Essential (the plan is not scientifically defensible without these):**

| ID | Measurement | Method (details in section 3 and ROAD_SILT_PROTOCOL.md) |
|---|---|---|
| E0 | Site visit and **surveyed road trace** (GPS), siding and competing sources noted | before anything else; no coordinates are invented in the meantime |
| E1 | **Road silt**, three bases from one sieve analysis (S_AP42 primary, S_4mm, S_2mm), all fractions and masses preserved | AP-42 Appendices C.1 and C.2 |
| E2 | **Road moisture before and after watering**, with spray logs | gravimetric, sequence of tins around each pass |
| E3 | **Truck activity** | BCCL weighbridge records plus 3 days of counts |
| E4 | **Local meteorology** | mast at the road |
| E5 | **Paired PM10** (upwind, near-downwind, far-downwind, plus a regional background) | defensible PM10 method, with gravimetric calibration filters |
| E6 | **Competing-source survey and quality assurance** | walked survey; QA schedule below |

**Optional research activities (valuable, not required for the core question; each adds cost):**

| ID | Activity | Purpose |
|---|---|---|
| O1 | Co-located high-volume SPM (total suspended particulate) samplers at the near-road sites | relate Chaulya-type SPM to PM10 for this road; **optional, not mandatory** |
| O2 | Mandal-replication module (ROAD_SILT_PROTOCOL.md section 7): three road classes, 1 m × 1 m collections, 105 °C moisture on stored samples, optional photosizer | test comparability with Mandal (2012) |
| O3 | 2 to 3 co-located low-cost PM sensors | learn their error for this dust |
| O4 | Filter chemistry (crustal, coal-related tracers) on retained filters | source attribution |
| O5 | A second upwind/downwind pair on the opposite side of the road | handle wind reversals |
| O6 | Sonic anemometer (turbulence) | improve dispersion inputs |
| O7 | Phase 1c intervention trial (needs BCCL to change watering) | V-CAUSAL |

## 3. Methods, locations, sample counts and repeats

Positions are set from the E0 road trace; the distances below are starting points only.

| ID | Method | Where | Counts and repeats | When and how long |
|---|---|---|---|---|
| **E1 silt** | ROAD_SILT_PROTOCOL.md: 0.3 m strips, loose material from the wheel track, composite of at least 3 increments, one composite per 0.8 km of road | Nichitpur-Bansjora route and the PM10 pair section | **5 composites per round** (about 2.8 km: 4 segments plus the pair section); **Phase 1a: 4 rounds** (dry day, after grading, after rain, ordinary day) = 20; **Phase 1b: monthly** = 4 rounds = 20; **total about 40 composites**; **duplicates on 1 in 10** (4); 1 in 10 also gets a drying-curve check | Phase 1a over 4 to 6 weeks; then monthly |
| **E2 moisture** | tins from the wheel track just before and about 5, 15, 30, 60 and 120 min after a water pass; gravimetric (AP-42 C.2.2, 110 °C; 1.5 h for coal-bearing dust, drying-curve check on 1 in 10); full spray log | **2 stations** on the route | **at least 6 spray cycles** (3 hot and dry, 3 cooler or humid) × 6 samples × 2 stations = **72 tins**, plus **1 unwatered reference day** (6 × 2 = 12), plus 20% duplicates: **about 100 tins** | Phase 1a; repeat a few cycles in Phase 1b at another season |
| **E3 traffic** | weighbridge records (Nichitpur weighbridge and Bansjora siding weighbridge: trips, gross and tare, time stamps); counts of passes in both directions by truck type, with speed estimate | the route; counts at the PM10 pair | records for the whole campaign; **3 count days × 16 h**, one of them a rest-day or shift change if one exists | continuous (records); counts in Phase 1a |
| **E4 meteorology** | 10 m mast, wind speed (starting threshold at or below 0.3 m/s so calms are seen) and direction, temperature, humidity, pressure, solar radiation, rain; logger, 1 to 10 min values; calibration certificates | beside the PM10 pair, clear of buildings and dumps | **continuous**; at least **4 weeks before** PM10 starts | Phase 1a through 1b (5 to 6 months) |
| **E5 PM10** | see options A and B below | **3 sites on a line across the road along the prevailing wind** (upwind about 30 to 50 m; near-downwind about 30 to 50 m; far-downwind about 100 to 150 m, the model's 100 m receptor) **plus 1 regional background** 1 to 2 km away outside the plume (or the CMPDI A8 data, if obtainable) | **side-by-side co-location of all monitors for 5 to 7 days before deployment**; **at least 90 to 120 calendar days** (the audit's planning illustration for a central-size effect; re-do the power calculation after Phase 1a with measured noise); calibration filters as below | Phase 1b |
| **E6 survey and QA** | walked inventory with photos and coordinates within 3 km: Sendra Bansjora (1.0 km SSW), East Bassuriya (1.5 km E), Tetulmari (1.8 km NW), the Bansjora siding, rail, brick kilns, village burning; QA schedule below | within 3 km | before E5, updated monthly | throughout |

**E5 options.** *Option A (continuous):* four reference-equivalent continuous PM10 monitors (beta attenuation or equivalent; the type approval to be checked against CPCB's recognised list), with **co-located 24 h gravimetric filters every third day at each site** (about 35 per site) for calibration and field blanks (1 in 10). Hourly data allow wind-sector and truck-pass analysis. *Option B (gravimetric only):* four low-volume PM10 gravimetric samplers (IS 5182 Part 23, the method CMPDI already uses), **one 24 h filter per site per day** (about 120 days × 4 = 480 filters plus blanks). Cheaper, labour heavy, daily resolution only (wind-sector analysis at daily level, no truck-pass timing). **Recommendation:** Option A if monitors can be borrowed (CMPDI RI-II or CPCB) or funded; otherwise Option B as the minimum defensible design, accepting that it cannot resolve hourly structure. The choice is the owner's.

**Quality assurance (all essential work):**
- *Silt:* duplicates 1 in 10, mass balance within 1%, pan-convergence rule, balance and sieve checks, oven temperature log, chain of custody, two-person data entry (ROAD_SILT_PROTOCOL.md section 5).
- *Moisture:* duplicate tins 1 in 5; drying curve on 1 in 10.
- *Meteorology:* factory calibration certificates; field check of the anemometer and wind direction (compass alignment) at install and end; rain gauge volume check; data-gap log.
- *PM10:* co-location of all units before deployment; flow and leak checks at install and monthly; field blanks 1 in 10 filters; filter weighing in a conditioned laboratory under a stated procedure; instrument-versus-gravimetric slope and intercept tracked; log of power cuts and maintenance.
- *Traffic:* the count days compared with the weighbridge records for the same hours.
- *General:* a data dictionary, version-controlled raw data, scanned field sheets the same day; a named QA lead who does not collect the data.

## 4. Permissions and logistics (all needed before any field work)

- **BCCL:** written permission and a point of contact from the Environment Department (HQ) and Sijua Area management; mine-area access with safety induction and PPE; escort and passes on the haul road; agreement on **where equipment may stand**, on power and security; access to weighbridge and spray records; data-sharing and publication terms (BCCL to see results before publication).
- **CMPDI RI-II:** BCCL's monitoring contractor; consult on co-location with station A8, sharing its fortnightly data, laboratory capacity for filters and sieving, and borrowing monitors.
- **Mine safety (DGMS) and BCCL rules:** a risk assessment for work beside an operating road; no work on the carriageway without a spotter; electrical safety for mains power.
- **Off-lease sites:** landowner or panchayat consent; notify JSPCB's Dhanbad regional office if a monitor stands near a regulatory station.
- **Laboratory:** a named partner for sieving and filter weighing and its accreditation status.
- **Timing:** monsoon (about June to September) and winter fog change roads and instruments; Phase 1b should cover at least one dry-season month and, if possible, the start of the rains. Phase 1b needs a continuous power supply for Option A.

## 5. Itemised cost estimate (planning allowances, **not quotes**)

**Basis and caveats.** Price evidence found: one dealer lists a beta-attenuation PM10 monitor at about US$7,500 (single reseller; accessories, shipping and duty extra; price unconfirmed); Indian gravimetric respirable-dust samplers are listed at about ₹50,000 to 65,000; consumer ultrasonic weather stations list at about US$400 to 900 (not research grade). **Every other line is an allowance with no price source** and must be replaced by supplier quotes. Imported items converted at **₹88 per US$ (a planning assumption, not checked today)**. Amounts in ₹ lakh (1 lakh = 100,000), low to high. Staff costs are not researched.

**Phase 1a: characterisation, essential (6 weeks; no PM10 monitors yet)**

| Line | Item | ₹ lakh | Basis |
|---|---|---|---|
| a1 | E0 and E6: GPS units, camera, survey time | 0.3 to 0.8 | allowance |
| a2 | E1 silt kit: riffle splitter, 8 sieves plus pan, sieve shaker, oven (110 °C), balances (0.01 g bench, 0.1 g field), buckets with liners, tins, brooms, labels | 3 to 6 | allowance (or use a partner laboratory and pay fees, about 1 to 2.5) |
| a3 | E2 moisture tins, scoops, cooler boxes | 0.3 to 0.6 | allowance |
| a4 | E3 traffic: 2 cameras, tripods, memory, batteries | 0.3 to 0.8 | allowance |
| a5 | E4 mast, anemometer and vane, T/RH, pyranometer, rain gauge, barometer, logger, solar power, calibration | 4 to 8 | allowance; consumer stations US$400 to 900 are not research grade |
| a6 | power, enclosures, lock-up and security for the mast site | 1 to 2 | allowance |
| a7 | staff for 6 weeks (field engineer, technician) | 2 to 3 | allowance |
| a8 | travel, site logistics, PPE | 1 to 2 | allowance |
| a9 | calibration certificates, laboratory fees, QA consumables | 1 to 2.5 | allowance |
| | **Subtotal 1a** | **12.9 to 25.7** | |

**Phase 1b: paired PM10 (about 4 months), essential; choose one option**

| Line | Option B: gravimetric only (4 samplers) | ₹ lakh | Basis |
|---|---|---|---|
| b1 | 4 PM10 gravimetric samplers | 2.0 to 2.6 | listing ₹50,000 to 65,000 each |
| b2 | filters, about 530 including blanks | 1.6 to 4.2 | allowance ₹300 to 800 each |
| b3 | filter weighing: laboratory fees or microbalance access | 1 to 3 | allowance |
| b4 | power and enclosures at 4 sites | 2 to 4 | allowance |
| b5 | staff for 4 months (engineer, 2 technicians, part-time analyst) | 8 to 14 | allowance |
| b6 | travel and logistics | 1 to 2 | allowance |
| b7 | co-location, calibration, QA materials | 0.5 to 1 | allowance |
| | **Subtotal 1b, Option B** | **16.1 to 30.8** | |

| Line | Option A: continuous monitors plus calibration filters | ₹ lakh | Basis |
|---|---|---|---|
| c1 | 4 continuous PM10 monitors (US$30,000 at the listing = ₹26.4 lakh, plus 25 to 40% for accessories, shipping, duty and GST) | 33 to 37 | one dealer listing; **omit if monitors are borrowed** |
| c2 | 4 gravimetric samplers for co-located calibration | 2.0 to 2.6 | listing |
| c3 | filters, about 180 including blanks | 0.6 to 1.5 | allowance |
| c4 | filter weighing | 0.5 to 1.5 | allowance |
| c5 | enclosures, mains power or generators, shelters for 4 sites | 4 to 7 | allowance |
| c6 | staff for 4 months | 8 to 14 | allowance |
| c7 | travel and logistics | 1 to 2 | allowance |
| c8 | consumables and servicing (tape, pumps) | 1 to 2 | allowance |
| c9 | co-location, calibration, QA | 0.5 to 1 | allowance |
| | **Subtotal 1b, Option A** | **50.6 to 68.6** (**17.6 to 31.6 without line c1**) | |

**Totals including a 15% contingency (rounded):**

| Plan | ₹ lakh |
|---|---|
| Phase 1a alone | **about 15 to 30** |
| Phase 1a + 1b, **Option B** (gravimetric) | **about 33 to 65** |
| Phase 1a + 1b, **Option A with borrowed monitors** | **about 35 to 66** |
| Phase 1a + 1b, **Option A, monitors purchased** | **about 73 to 108** |

(The earlier rough figure of ₹5 to 12 lakh for Phase 1a was too low: it omitted the mast, security and staff.)

**Optional research activities (additional to the totals above; allowances)**

| ID | Activity | ₹ lakh | Basis |
|---|---|---|---|
| O1 | 2 high-volume SPM samplers plus filters | 1.5 to 3 | allowance, not researched |
| O2 | Mandal-replication module: extra 9 composites per round for 3 rounds, 105 °C drying, optional photosizer outsourcing | 1 to 3 | allowance |
| O3 | 2 to 3 low-cost sensors | 0.5 to 2 | allowance |
| O4 | filter chemistry on about 60 filters | 3 to 6 | allowance |
| O5 | second upwind/downwind pair | +4 to 6 (Option B) or +40 to 52 (Option A, purchased) | derived from the lines above |
| O6 | sonic anemometer | 4 to 6 | allowance |
| O7 | Phase 1c intervention trial operations | 3 to 6 | allowance; needs BCCL agreement |

## 6. What each result would change

| If we measure ... | We can ... |
|---|---|
| S_AP42 inside or outside 2.8 to 18%, and its spread (E1) | replace the assumed range with a measured, site-specific one (the largest single driver of the absolute level); report S_4mm/S_AP42 and S_2mm/S_AP42 so Indian literature values can be related to Nichitpur material only |
| moisture ratio and drying after passes (E2) | give the watering effect an evidence base, or show it is smaller or larger than assumed |
| trips and hours (E3) | replace the assumed traffic profile |
| wind and calms at the road (E4) | test the ERA5 factor (0.35 to 1.3) and the calm-hour treatment |
| the paired PM10 increment and its noise (E5) | do the first real V-CONC test; redo the power calculation; decide whether an intervention trial is feasible |
| the competing-source picture (E6) | decide whether the site is clean enough for attribution to the road |

## 7. Decisions needed from the owner before Phase 1
1. Approve Phase 1a only, or 1a and 1b; and **Option A or Option B** for PM10 (and whether monitors can be borrowed).
2. Who leads the field work (project team, CMPDI RI-II, IIT(ISM), jointly) and who pays; the laboratory partner.
3. Which optional activities, if any, to fund (O1 to O7).
4. When to ask BCCL for access: after the reply to the current data request, or in the same conversation.

**Not done:** no purchase, no site visit, no deployment, no fieldwork, no contact with BCCL beyond the existing thread, no author emails sent, no new scenarios, no change to the public simulation or interface. Phase 1 will not begin until this plan is approved.
