# Indian coal-mine road-dust evidence: technical note, version 2 (14 Nov 2026)

Written for the project owner and technical reviewers. **Version 2 replaces version 1, which could only use abstracts.** Both priority papers have now been read in full: Mandal et al. (2012), *Environ Monit Assess* 184:3427-3441 (17-page author's offprint) and Chaulya et al. (2002), *Water, Air and Soil Pollution* 140:21-55 (35 pages). The copyrighted PDFs are not in the repository; only our extraction (`experiments/indian_road_dust/data/`), calculations and analysis are. Internal; nothing here is a Nichitpur concentration or health claim, and the Phase 0 simulation was **not** rerun.

**Bottom line.** These are real Jharia and Jharkhand-adjacent field data and a real Indian haul-road equation, and they are worth having. But they measure **different quantities by different methods** from AP-42's PM10 factor, and they **do not improve the reliability of our PM10 approach**: Chaulya gives winter-season total suspended particulate (SPM) with no size information and explicitly forbids use for annual or fine-particle emission; Mandal's silt is a particle-size fraction of road dust sampled on an unspecified basis, internally inconsistent with its own second size measurement. They sharpen what we must measure at Nichitpur; they do not let us narrow the silt or emission-factor range.

## Corrections to version 1 (found by reading the originals)

| Version 1 said | The paper says |
|---|---|
| "Silt and clay 39 to 45% on haul roads, one Jamunia sample about 26%, minimum 10.55%" (from garbled search snippets) | **Wrong.** Mandal Table 4: silt and clay (below 75 µm) on haul roads is **10.55 to 18.21%** (Jamunia 16.11%); the highest value in the paper is 23.99% (Jamunia transport road). The 39 to 45% figures matched nothing in the paper |
| Mandal's sites include Block II and Kusunda | No. Mandal has Tara, Jamunia, Lakhanpur and Jhingurdah. **Block II and Kusunda are in Chaulya (2002)**, not in Mandal; Jamunia's coordinates in Mandal (23°46'05" N, 86°12'31" E) are **identical** to Chaulya's Block II, i.e. an area-level location |
| "Central silt could sit between about 4 and 8%" | Withdrawn: Mandal's Jharia haul-road value (16.1%) is of the opposite tendency if it were comparable (it probably is biased high, section 2), so the evidence does not support a central estimate narrower than the AP-42 range |
| Chaulya in *Environ Monit Assess* | Corrected earlier: *Water, Air and Soil Pollution* |

## 1. Measured silt and moisture values

**Mandal et al. (2012)**: Tara (Bengal EMTA, Raniganj), **Jamunia (BCCL, Jharia)**, Lakhanpur (MCL, Ib Valley), Jhingurdah (NCL, Singrauli); January to June 2009. Means; "HR/TR/CR" haul, transport and communication road.

| Mine | Road | Moisture, % | Silt and clay below 75 µm, % | Dust on road, t/km |
|---|---|---|---|---|
| Tara | HR / TR / CR | 0.5 / 0.7 / 0.8 | 10.55 / 11.94 / 11.51 | 124.5 / 48.0 / 45.3 |
| **Jamunia** | HR / TR / CR | **1.3** / 0.7 / 0.6 | **16.11** / 23.99 / 20.61 | 96.2 / 64.5 / 38.7 |
| Lakhanpur | HR / TR / CR | 3.0 / 2.4 / 1.4 | 14.29 / 16.51 / 15.16 | 78.4 / 51.7 / 42.6 |
| Jhingurdah | HR / TR / CR | 2.2 / 1.4 / 0.5 | 18.21 / 20.16 / 20.46 | 116.0 / 98.2 / 50.3 |

**Chaulya et al. (2002)** (Table XV; winter 1997-98; 35 t dumpers; haul road / transport road): the Jharia mines are **Block II** and **Kusunda** (BCCL).

| Mine | Coalfield | Haul-road dust moisture, % | Haul-road silt, % | Transport-road moisture / silt, % | Vehicle movements per hour (haul) |
|---|---|---|---|---|---|
| **Block II** | Jharia | **12.4** | **34.5** | 9.8 / 30.0 | 18 |
| **Kusunda** | Jharia | **18.4** | **30.0** | 17.0 / 27.5 | 16 |
| Sasti, Lakhanpur, Belpahar, Ananta, Jagannath, Rajpura | various | 15.2, 22.3, 22.0, 20.9, 20.6, 18.5 | 32.0, 29.0, 30.6, 32.4, 31.5, 32.0 | 10.5 to 20.2 / 26.0 to 30.8 | 11 to 22 |

**What stands out.** The two Indian studies disagree strongly at the same place: Jamunia/Block II haul road silt **16.1% (2009) against 34.5% (1997-98)** and moisture **1.3% against 12.4%**; across all sites Chaulya's haul-road moisture (12 to 22%) is 7 to 30 times Mandal's (0.5 to 3.0%, Jamunia 1.3%) and AP-42's haul-truck mean (2.4%), and Chaulya's silt (26 to 34.5%) is above the top of AP-42's tested range (25.2%) and of Table 13.2.2-1 (18%). Different years, seasons, methods and definitions are all possible reasons; **the papers do not allow us to tell which**.

Other Mandal findings: haul roads carry the most dust (78 to 125 t per km of road: a mass per length from 1 m lengths, **not** a silt loading in g/m², and not usable in AP-42 Eq 1a); the paper cites **Singh (1997): haul roads produce 0.25 to 0.70 kg of dust per kilometre travelled by a dumper** (size fraction unstated; secondary citation) and Ghose and Majee (2000a): moisture below 1 to 2% in Jharia road dust (secondary citation).

## 2. Sampling methods, and comparability with AP-42 silt

**AP-42 silt (13.2.2, Appendices C.1 and C.2).** Loose surface material from a 0.3 m strip across the wheel track, swept (broom, dustpan), one sample per 0.8 km of road; 5 to 23 kg gross; split with a riffle; oven-dried at about 110 °C; dry-sieved (ASTM C-136); silt = **mass fraction of the dry sample passing 200 mesh (75 µm)**.

| | Sample | Silt measurement | Comparable with AP-42 silt? |
|---|---|---|---|
| **Mandal 2012** | 3 samples per road type per site, each from a 1 m × 1 m length of road (collection method not described), bagged "after removing larger particles" (cut size not stated) | sieve stack 4 mm, 2 mm, 425 µm, 75 µm; four fractions add to 100% (so the base is material below about 4 mm); "silt and clay" is the below-75 µm fraction; whether the sample was dried before sieving is not stated (moisture separately by oven drying at 105 °C) | **Same 75 µm cut, different basis. Not directly comparable, probably biased high:** 3 small samples, coarse particles above about 4 mm excluded from the base, no road-surface or traffic description. **No sieving was done on a whole sample as AP-42 does** |
| **Chaulya 2002** | haul road dust "collected and analysed for silt content", one mean per mine | **method, sieve size and drying not stated**; "moisture content analysis was carried out at the respective site" (method not stated) | **No**: silt values 26 to 34.5% exceed AP-42's tested range; definition unknown |
| Mandal's photosizer data | micron photosize analyser for groups of 2.5, 2.5 to 10, 10 to 100, above 100 µm | fractions add to 100% **including the above-100 µm group** | **Internally inconsistent with the sieve data**: particles at or below 10 µm are **34 to 53%** of the dust by photosizer, **1.8 to 4.6 times** the below-75 µm share by sieve (10.6 to 24%), which cannot both describe the same material. **The "PM2.5 6 to 22%" and "PM10" fractions of road dust are therefore not used.** They are in any case size fractions of the dust on the road, not of the aerosol that vehicles emit |
| Mandal's moisture | oven drying at 105 °C of bagged samples (stored before analysis); 0.5 to 3.0% | | **Not the quantity our model needs** (post-water-pass moisture relative to unwatered): nothing is said about when samples were taken relative to watering or rain |

**Conclusion on comparability.** No Indian silt or moisture value can be placed on AP-42's basis without a bridging measurement. Mandal's 10.6 to 18.2% for haul roads is *of the same order as the upper part of AP-42's range (2.8 to 18%)* and, if anything, suggests the upper bound is not too high; it does not support a narrower or a lower central value.

## 3. Chaulya's equations (Table XVI, p. 47) and their applicability

Symbols: m moisture of the road dust (%), s silt of the road dust (%), u wind speed (m/s), v average vehicle speed (m/s), f frequency of vehicle movement (number per hour), c dumper capacity (t); E in **g per second per metre of road**.

- **Haul road:** E = [ ((100-m)/m)^0.8 · (s/(100-s))^0.1 · u^0.3 · (2663 + 0.1(v + f·c)) · 10^-6 ]
- **Transport road:** E = [ ((100-m)·s / (m·(100-s)))^0.1 · u^1.6 · (1.64 + 0.01(v + f)) · 10^-3 ]

**Units and form:** E is **SPM** (total suspended particulate from a high-volume sampler, no size cut). The bracket adds v (m/s) to f·c (tonnes per hour) as printed; the equations are empirical and dimensionally inconsistent by design. **Applicability (from the paper):** fitted to **seven mines** (one mean value per mine, so 7 data points per equation), Sasti, Lakhanpur, Belpahar, Ananta, Jagannath, **Block II** and **Kusunda**; validated at **Rajpura** (Raniganj); **winter season 1997-98 only**; ranges of the Table XV inputs (the seven fitting mines and the validation mine): moisture 12.4 to 22.3% (haul), silt 29 to 34.5%, wind 1.8 to 3.1 m/s, vehicle speed 2.5 to 2.7 m/s (haul) and about 10 m/s (transport), 11 to 28 movements per hour, **35 t dumpers only**.

**How the published rates were derived (reconstructed here, not stated in the paper).** Q = π·u·σy·σz·C(x,0), with C the downwind (higher of two samplers) minus upwind SPM concentration, σy and σz read from a graph (14 m and 8 m in most mines), then divided by an "influencing zone" that the paper does not give. **A 100 m length reproduces all 16 published haul- and transport-road rates within 2%** (`outputs/chaulya_source_term_reconstruction.csv`).

## 4. Independent numerical checks (`experiments/indian_road_dust/`, 8 tests pass)

- **Hand arithmetic** for the Sasti haul road reproduces the module (0.0138 g/s/m; the published Table XV value is 0.0132).
- **Table XV, haul road, all 8 mines:** calculated over published 0.91 to 1.05, mean **1.00**.
- **Table XIX (the paper's own validation example, Rajpura):** our values **0.0115 and 0.0126** equal the paper's "calculated" values (haul 0.0115, transport 0.0126) to within 0.3%, so **the formula and its units are confirmed**; the paper's measured values were 0.0127 and 0.0132 (the paper's "accuracy" 90.0 and 95.4%).
- **Transport road, 8 mines:** seven within 0.92 to 1.08; **Belpahar is off by a factor of 2.2** (calculated 0.0053 against 0.0115 published, wind speed 1.8 m/s in the u^1.6 term): the equation does not reproduce one of its own fitting points.
- **Typos found in the paper:** Belpahar haul-road σy printed as 148 (14 reproduces the rate), Lakhanpur overburden-loading wind speed printed 21.9 (not used here). Table XIX's "accuracy" is a ratio of calculated to measured at one mine, not a statistical correlation, although the text calls it that.

## 5. Chaulya's SPM estimates against AP-42's PM10 factors

| | AP-42 13.2.2 Eq 1a (PM-10; PM-30 = TSP) | Chaulya et al. 2002 |
|---|---|---|
| Quantity | size-specific emission **per vehicle distance** (lb/VMT → g/VKT) | **SPM** (no size cut) **per metre of road per second** (g/s/m), also depends on traffic frequency |
| Basis | regression of field tests with exposure profiling; rated B inside tested ranges (silt 1.8 to 25.2%, weight 1.8 to 260 Mg) | back-calculated from high-volume-sampler differences with a Gaussian ground-level formula and graph-read σ, then regression on 7 mine means |
| Silt dependence | E ∝ s^0.9 (PM-10), s^0.7 (TSP) | E ∝ (s/(100-s))^0.1: **a factor 1.23 over silt 2.8 to 18%, against 5.3 for AP-42 PM-10**; but Chaulya's data span only 29 to 34.5% so this exponent is unconstrained |
| Moisture | none in Eq 1a (control is applied separately, Figure 13.2.2-2) | E ∝ ((100-m)/m)^0.8 from 7 mine means with moisture 12 to 22% |
| Wind | none | u^0.3 (haul), u^1.6 (transport); partly an artefact, because the source term was inferred as Q ∝ u |
| Season, averaging | annual extrapolation possible (wet-day correction); any season with correct inputs | **winter only; "cannot be used to calculate annual average emission rates or to determine emission rates of fine particles"** (p. 51) |
| Size fraction | PM-2.5, PM-10, PM-30 | none (SPM); no basis to derive PM-10 |

**Can the outputs be compared on a scientifically consistent basis? Only at the SPM/TSP level, and then only as an illustration.** Converting Chaulya's published haul-road rates to g per vehicle-km (assuming the "frequency of vehicle movement" counts passes per hour; consistent with Block II's 2.5 Mt/yr, about 16 passes per hour of 35 t trucks) gives **1,390 to 4,160 g/VKT SPM** (Block II 2,880; Kusunda 2,520). AP-42's PM-30 (TSP) at the same silt and an assumed 25 t tare (the paper gives only "capacity 35 t") is 8,800 to 9,960 g/VKT, so **Chaulya's SPM is 0.16 to 0.47 of AP-42 TSP (median 0.26)** with silt outside AP-42's tested range and of unknown definition; against AP-42 **PM-10** the ratio is 0.43 to 1.18 (`outputs/chaulya_vs_ap42.csv`), but **that is not a like-for-like comparison** and Chaulya's SPM cannot be converted to PM-10 (no size distribution; Mandal's size fractions are of the dust on the road, and inconsistent). For scale, the CMPDI factor we know (PM10, **530 g/VKT**) and Singh's 0.25 to 0.70 kg per dumper-km (size unstated) CMPDI's PM10 factor is 3 to 8 times smaller than Chaulya's SPM; both CMPDI's and Singh's figures are in the range of AP-42's PM-10 at silt 4 to 9% (460 to 850 g/VKT). **None of this validates either approach**, since the silt, moisture and size definitions differ and the Chaulya data are winter-only.

## 6. Limitations of Chaulya's model, in the paper's own terms

1. **Winter 1997-98 only**, chosen "to evaluate the worst possible scenario"; the paper states the formulae **"cannot be used to calculate annual average emission rates or to determine emission rates of fine particles"**. Our model's annual PM10 is exactly what they cannot give.
2. SPM from high-volume samplers (no PM10 cut), 24-hour samples, triplicated.
3. Derivation weaknesses: emission from the downwind **maximum** of two samplers minus one upwind sampler (the paper calls them "maximum possible" rates); σy and σz read from a graph; the line-source length (100 m, unstated) assumed; upwind SPM inside the mine was 980 to 1,370 µg/m³ at the road rows (up to about 1,800 elsewhere), so the differences sit on top of other mine sources (the paper assumes activities do not influence each other); distances from the road not stated.
4. **7 data points per equation** (one mean per mine); variation in moisture and silt came from "occasional rain" between mines, i.e. confounded with mine, traffic and day; regression form chosen as the best fit among permutations of candidate forms (36 in the paper's own three-parameter example).
5. **Validation is not independent**: one validation mine; calculated against measured emission rates that were themselves derived by the same method; accuracy 90.0% and 95.4% are ratios at one site; the "correlation 85.6 to 99.9%" in the abstract is those ratios.
6. **Concentration validation (FDM)**: nine receptors; modelled increments **added to a constant 365 µg/m³ background** (the lowest observed upwind value) before comparing with measured totals of 365 to 1,040 µg/m³; model run with a single average diurnal winter meteorology (wind 0.3 to 1.3 m/s); correlation 0.894 and index of agreement 0.79, which the paper reports as "79% accurate".
7. Blasting, diesel exhaust, other sources, sinks and water spraying not modelled; the authors themselves list the last as a source of mismatch.

## 7. Evidence on watering effectiveness and road-moisture behaviour

**Neither paper tested watering.** Mandal: no spraying schedule, no samples taken before and after water passes; its moisture values are of stored dust samples (0.5 to 3.0%); it *infers* that Lakhanpur's highest moisture "may be due to frequent water spraying"; it cites surfactant studies from the 1980s and 1990s (Kost 1980: 27% reduction in respirable dust concentration; Foley 1991: 36% in total dust) which are measurements of airborne concentration reductions with additives, not road-moisture or emission-factor data, and are not Mandal's. Chaulya: no spraying data; its moisture exponent comes from natural between-mine variation (12 to 22%), mostly rain. **The only quantitative moisture-emission relation is Chaulya's ((100-m)/m)^0.8**: inside its own range, raising moisture from 12.4 to 22.3% (ratio 1.8) lowers emission by **43%**, against about **60%** from AP-42's Figure 13.2.2-2 at that moisture ratio (31% against 35 to 36% at ratio 1.5). That is the same order of magnitude, and it is the only independent Indian number for the shape of the response; but it is 7 mine means, wet roads, winter, SPM, and **cannot be extrapolated to 2 to 3% moisture**, so it **does not constrain post-pass moisture or drying rates** and is not evidence of watering effectiveness.

## 8. What changes

**Evidence register:** E30 and E31 are now full-text reads (see EVIDENCE_REGISTER.md); new entries record the two data sets and the conflict between them.

**Phase 0 assumptions (no rerun):** silt range 2.8 to 18% unchanged and not narrowed; the central value cannot be moved (AP-42 11.9: 4.3%; CMPDI-consistent 5.0%; Mandal's Jharia haul road 16.1% on an uncertain basis; Chaulya's 30 to 34.5% on an unknown basis); the emission-factor basis stays AP-42 PM10; Chaulya's SPM rates must **not** be inserted into the PM10 simulation, nor Mandal's silt into AP-42 Eq 1a, until a bridging measurement exists. **Assessment: the two studies do not improve the reliability of the PM10 modelling approach**; they identify the missing bridge. The earlier decision (no rerun, no new sweep) stands, and the requested comparison is now done and the conclusion is that no consistent PM10 comparison is possible.

**Field-measurement plan (NICHITPUR_FIELD_PLAN.md v3 and ROAD_SILT_PROTOCOL.md):** (1) one primary AP-42 road-silt protocol (Appendices C.1 and C.2), with **three silt bases computed from the same sieve analysis** (S_AP42 primary; S_4mm; S_2mm), all fractions and masses preserved and moisture recorded separately; (2) **historical Indian silt values are not interchangeable with AP-42 silt unless sampling comparability is demonstrated**, and then only for the measured material; a **Mandal-replication module** is specified as an optional extra; (3) moisture sampled before and after water passes with spray logs, and its method and timing recorded (the Mandal and Chaulya moisture values differ by 7 to 30 times, unexplained); (4) **co-located SPM sampling is optional**, not mandatory (priority goes to defensible PM10, local meteorology, traffic counts, silt and moisture); (5) vehicle passes counted in both directions per hour with dumper payload and tare; (6) the upwind-downwind pair design is kept, with distances and concentrations recorded so the source term does not depend on graph-read dispersion; (7) the 2016 CMPDI hourly meteorology is requested as before, and technical questions to the authors are drafted in AUTHOR_OUTREACH_DRAFTS.md (unsent).

**Open questions that only the authors or new measurements can answer:** Chaulya's silt and moisture methods; the length of road used; why moisture is several times to tens of times higher than in Mandal; the sieve base behind Mandal's silt; why Mandal's photosizer and sieve data disagree.
