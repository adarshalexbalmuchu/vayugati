# Jharia: what can be simulated, and what cannot (feasibility assessment, version 2, 14 Nov 2026)

Status: **version 2, a corrected assessment.** Version 1 of this file (same day) contained errors found in a critical review and in a second reading of the sources; they are listed in section 1 and fixed below. No interface was built. The companion documents are [SIMULATION_ARCHITECTURE_V2.md](SIMULATION_ARCHITECTURE_V2.md) (how the model chain works), [EVIDENCE_REGISTER.md](EVIDENCE_REGISTER.md) (every source, with units and status), [PILOT_SITE_COMPARISON.md](PILOT_SITE_COMPARISON.md) and [PHASE0_GO_NO_GO.md](PHASE0_GO_NO_GO.md) (the experiment that was run, the go/no-go and the next steps).

Labels used throughout: **OBS** observed; **HIST** historical estimate (an inventory or apportionment someone calculated); **EST** our own calculation from stated inputs; **ASSUME** an assumption we make; **UNRESOLVED** a contradiction or gap we could not settle.

## 0. Bottom line

1. **The NEERI report (April 2022) is a usable, public source for priorities and for a historical inventory, not for a source-specific what-if.** It is internally inconsistent in several places (section 2) and the inconsistencies stay unresolved until the authors supply their files. We do not prefer either of its two sets of source shares.
2. **Version 1's headline "mining is only 6 to 8% of PM10, so a haul-road measure changes PM10 by a few percent at most" is withdrawn.** The receptor model had no coal-dust profile, and mine dust and haul-road dust may sit under "road resuspension", "others", "industry" or "transport" (section 2.5). The 6 to 8% is not an upper bound for any intervention.
3. **Better primary data exist than version 1 knew.** The BCCL Cluster V compliance report (April to September 2025) carries a CMPDI road-transport dust study (2017, with 2013 to 2016 activity), a 3-day PM10 sampling at Nichitpur colliery (February 2022) and the ISRO-NRSC coal-fire mapping for 2022 to 2024. None is a haul-road concentration validation set, but together they make **Nichitpur**, not Muraidih-Phularitand, the best-documented first site (section 3 and the pilot comparison).
4. **A reproducible exploratory experiment now exists** (`experiments/phase0_haul_road/`): AERMOD ran, on a *hypothetical* road, with ERA5-derived meteorology and AP-42 emissions. It shows the workflow works and what drives the answer. It is **not a Jharia result** (see PHASE0_GO_NO_GO.md).
5. **Still impossible now:** coal-fire emissions, health burden, any claim that a haul-road measure improves measured PM10, any dust-to-heat link.

## 1. Record of corrections to version 1

| # | Version 1 said | What is true after checking | Status |
|---|---|---|---|
| C1 | Table 2.5's factor (1,864 g PM10 per tonne) cannot give Table 2.7's mine totals; "implies only about 45,000 t of coal" | **My error.** Table 2.5 is the coke-oven factor table: it reproduces the coke-oven emissions of Table 2.6 to within 0.52%. It has nothing to do with mine emissions. The mine totals (Table 2.7) say they use EEA 2019 factors with several activity inputs; that method cannot be reconstructed from the report | Retracted. Mine-inventory method: **UNRESOLVED** |
| C2 | Source shares from section 4.2 (domestic 22/23, transport 25/16, industry 16/15 ...) presented as the apportionment | The §4.2 narrative numbers sum to **113%, 107%, 107% and 105%** (PM10 summer, PM10 winter, PM2.5 summer, PM2.5 winter). Figures 4.2 and 4.3 (pie charts) and the §4.3 text agree with each other and each sums to **100%** | Both sets shown in 2.2; cause of the difference **UNRESOLVED** |
| C3 | Coal mining 6 to 8% treated as a bound on haul-road benefit | Not justified (2.5) | Withdrawn |
| C4 | "PM2.5 is exactly half of PM10 for every mine looks like an assumption" | Checked: true of Table 2.7 (all 18 mines 0.50 to 0.51), and the table is reproduced identically in a BCCL filing (Cluster XV). Whether it comes from the EEA 2019 factors was not checked (guidebook table not opened) | **UNRESOLVED** |
| C5 | "Muraidih-Phularitand" as one site and NEERI's Phularitand/Shatabdi (Muraidhih) as its possible counterparts | BCCL's own filings place **Muraidih OCP, Shatabdi OCP and Phularitand OCP in Cluster II**, and **Phularitand UG in Cluster XV**: the same name covers different operations. The BCCL archive file for Cluster II is only 11 pages with no road annexure | Identity **UNRESOLVED**; no activity data found for Cluster II |
| C6 | CMPDI monitoring reports "could not be opened (certificate error)" | The BCCL archive is reachable at archive.bcclweb.in and bcclweb.in (not www). Cluster V and XV compliance reports were downloaded; many pages are scanned images and had to be read from page images | Fixed |
| C7 | Section 7: regional-scale signal of "1 to 3% of PM10" | A guess made from C3. Replaced by the near-source calculation of the Phase 0 experiment, labelled hypothetical | Replaced |

## 2. Re-audit of the NEERI report (April 2022)

Source: the 68-page final report as annexed to the Jharkhand Environment Secretary's affidavit in NGT OA 687 of 2023 (URL in the evidence register). Tables were read from text and checked against page images; charts were read from page images.

### 2.1 Why the transcribed shares total 113%, 107%, 107% and 105%

They are the §4.2 narrative values (4.2.1 to 4.2.9). Adding them gives PM10 summer 22+25+16+8+8+12+5+5+12 = 113, PM10 winter 23+16+15+6+14+10+3+6+14 = 107, PM2.5 summer 25+32+13+7+16+2+5+7 = 107 (no road-resuspension figure given), PM2.5 winter 28+18+24+5+17+2+2+9 = 105. **Cause: not established.** Double counting is possible ("overall transportation" may include road resuspension, listed separately), but removing resuspension does not give 100% (101 and 97). The §4.2 set is therefore **not a complete partition of PM**, and we cannot say which run produced it.

### 2.2 Section 4.2 versus section 4.3 and Figures 4.2 and 4.3

| Source | PM10 summer: §4.2 text | PM10 summer: Fig 4.2 and §4.3 | PM10 winter: §4.2 | PM10 winter: Fig 4.3 | PM2.5 summer: §4.2 | PM2.5 summer: Fig 4.2 | PM2.5 winter: §4.2 | PM2.5 winter: Fig 4.3 |
|---|---|---|---|---|---|---|---|---|
| Domestic combustion | 22 | 17 | 23 | 22 | 25 | 23 | 28 | 28 |
| Transport | 25 | 23 | 16 | 16 | 32 | 30 | 18 | 21 |
| Industry | 16 | 12 | 15 | 11 | 13 | 11 | 24 | 17 |
| **Coal mining** | **8** | **8** | **6** | **6** | **7** | **7** | **5** | **5** |
| Secondary inorganic | 8 | 8 | 14 | 13 | 16 | 16 | 17 | 15 |
| Road resuspension | 12 | 12 | 10 | 8 | n/a | n/a | n/a | n/a |
| Agriculture | 5 | 5 | 3 | 3 | 2 | 2 | 2 | 2 |
| Open burning | 5 | 5 | 6 | 6 | 5 | 5 | 2 | 2 |
| Others | 12 | 10 | 14 | 15 | 7 | 6 | 9 | 10 |
| Sum | 113 | 100 | 107 | 100 | 107 | 100 | 105 | 100 |

The figure set is internally consistent (sums to 100) and matches §4.3's prose; the §4.2 set matches it only for some cells. **Nothing in the report says which set is final**, and §4.2 itself says its results are "shown in the following Figures 4.3". We report both. Coal mining is the same in both. Any use of other shares should quote the set and the table.

### 2.3 The mine-wise inventory: method, and what cannot be called an error

Table 2.7 gives, for 18 mines, area (m²), PM10 and PM2.5 (t/y); totals 1,275.4 and 637.7 t/y. Transcription checked against the page image and against the identical table in BCCL's Cluster XV filing: names, areas, values and totals agree. The report says only that EEA 2019 emission factors were applied to activity data (coal production, overburden, haul-road transfer, diesel). **The method cannot be reconstructed**: the factors, activity numbers and years are not published. Observations that do not require a method:

- Emission is not proportional to area: Nichitpur 61.4 t/y on 791,140 m² (0.078 kg/m²/y), Phularitand 84.1 t/y on 335,887 m² (0.25), Shatabdi (Muraidhih) 77.0 t/y on 34,270 m² (2.25, about 29 times Nichitpur). So the numbers are activity-driven, or an input is wrong; we cannot tell which.
- **Cross-check against CMPDI's 2017 road study (EST from HIST):** haul-road PM10 alone, from CMPDI's per-mine daily loads, annualised at 365 days, is 101 t/y for Nichitpur (2015-16 activity), 133 t/y for Tetulmari (2013-14) and 10 t/y for Sendra Bansjora (2015-16), against NEERI's all-activity totals of 61.4, 23.3 and 63.0 t/y: ratios 1.7, 5.7 and 0.15. There is no stable scale factor. Years, scope and method differ, so this is **not** evidence that either is wrong; it is evidence that the two inventories cannot be combined or scaled without the underlying activity records.
- The 1,864 g/t figure is retracted (C1).

### 2.4 Verification of the mine-wise table

Appendix A is the transcription; it was re-read after the correction. Names, values and totals match the report page and the Cluster XV copy. Units: area m², emissions t/y. Two things we flag rather than correct: a PM2.5/PM10 ratio of 0.50 to 0.51 for every mine, and the combined entry "Shatabdi colliery (Muraidhih)", which merges two names that BCCL treats as separate operations in the same cluster.

### 2.5 Can "coal mining 6 to 8%" separate mine dust from road resuspension and soil dust?

**No.** (a) The CMB fit table (Annexure 1) lists profiles for unpaved road dust, soil dust, coal combustion, vehicles, residential combustion, iron and steel and solid waste; **no coal-dust or mine-dust profile**, though the text speaks of coal mining as a source. (b) Source categories in the figures are groupings made after the fit. (c) Coal dust, road dust and soil dust have similar crustal chemistry, the situation in which CMB's assumption of linearly independent profiles fails, and the profiles came from the US SPECIATE 5.1 library. (d) Haul-road dust is by definition resuspended road dust; it could be counted as "coal mining", as "road resuspension" (12 and 8%), as "others" (10 and 15%) or as soil dust. The 6 to 8% is therefore **a number for whatever the fit assigned to a "coal mining" label, not for mine dust and not an upper bound on benefit**. It could be used only as a historical statement of what NEERI reported.

### 2.6 Ambient data checks (OBS; Appendix B)

- **Ranges that do not bracket the mean:** Harina winter PM2.5 mean 42.9 with range 44 to 98; Katras II winter PM10 mean 107.1 with range 128 to 181 (a transcription or reporting error; the means or ranges are wrong).
- **Site count:** the text says 13 sites (7 core, 5 buffer, 1 background); the tables carry a 14th row, "Katras II", winter only.
- **PM2.5 close to PM10:** Parbatpur summer 111.0 of 122.4 (0.91), Sindri winter 167.1 of 171.8 (0.97), Bhuli winter 151.7 of 174.8 (0.87): unusual beside dust sources; Katras winter shows the opposite (PM2.5 50.9 against PM10 230.1). A ratio near 1 in a coarse-dust setting is either a real fine-particle source or a measurement problem; not decidable from means.
- **Sampling period:** the sampling table says 10 days and elsewhere 7 days of continuous sampling; dates are given as May and November 2019, winter meteorology as 23 January to 12 February 2020, and a wind rose for November to December 2019. The periods modelled and the periods sampled may not coincide.
- No value is physically impossible in the sense of negative or PM2.5 above PM10 in the *maxima* (Moonidih winter PM10 maximum 728, PM2.5 maximum 600), but several means are inconsistent with their own ranges as above.
- No daily values and no site coordinates are published; the data cannot be re-analysed.

**Everything in 2.1 to 2.6 marked UNRESOLVED stays so until NEERI or BCCL supplies the CMB input and output files, the inventory workbook and the monitoring data.**

## 3. Additional primary data reviewed (Task 2)

### 3.1 BCCL Cluster V compliance report, April to September 2025

Cluster V covers Sendra Bansjora, Nichitpur, Kankanee, Tetulmari, Mudidih, Bansdeopur and Loyabad (and not Muraidih or Phularitand). 768 pages, largely scanned.

| Annexure | What it is | Reusable | Limits |
|---|---|---|---|
| **7**: CMPDI "road transport pollution load" study, job 094214112 (2017) | Per-mine, per-year (2013-14 to 2015-16) coal despatch to railway sidings, dumper capacity (20 te), distance face-to-siding, vehicle-km, a fixed PM10 emission rate **0.53 kg/VKT** (taken from a CMPDI S&T study of 2002-2007), daily dust load (kg/day), and on-site hourly meteorology for 2016. Nichitpur: 2.8 km to Bansjora siding; 1,101 / 868 / 1,874 te/day; 308 / 243 / 525 VKT/day; 163 / 129 / 278 kg/day. Arithmetic verified: VKT = te/20 × distance × 2; kg = VKT × 0.53. Cluster total 3,362 kg/day at 0.40 kg/te for 8,459 te/day | **Activity data and a documented distance**, an explicit method, an on-site met series | **Cluster V only; 2013 to 2016 activity (9 to 12 years old); the emission factor is fixed, not measured on these roads; no coordinates or road geometry; a single factor for all roads (paved and unpaved, wet and dry)** |
| **11**: NRSC-ISRO "Delineation of surface coal fire and associated land subsidence in Jharia coalfield 2022-2024" (May 2025) | Landsat-8/9 thermal and SWIR winter scenes; fire area about 1.85 km² (2020), 4.54 (2022), 5.00 (2023), 3.91 (2024); mine-wise statistics; ALOS-PALSAR-2 subsidence; field verification 2023 and 2024 | Coal-fire areas by mine for Track A; **current** (2022 to 2024) | Areas, not emissions; winter scenes only; fire area is a thermal-anomaly area, not a heat or emission flux; mine-wise table not extracted here (scanned) |
| **12**: IIT(ISM) air sampling, Sijua Area, 11 to 13 Feb 2022, plus gas screening | Core zone: Nichitpur colliery office PM10 99.76, PM2.5 59.06, SO2 33.31, NO2 18.40 µg/m³; buffer zone: Basseriya 97.79 / 58.20, Pootki Balihari 92.30 / 56.21, Moonidih UG 98.41 / 55.63. Gas screening (CO, CO2, methane homologues): below detection at Nichitpur, Tetulmari, Bansjora, Mudidih, Kankuni, Vasudevpur | **OBS**, near Nichitpur; the only measured PM10 near a candidate site found | 3 days (averaging time not stated); one value per site, no daily values, no wind; the four PM10 values (92 to 100) are strikingly uniform; the gas result is not a mine-gas emission monitor |

(Measured values above were read from the page image of Annexure 12; Annexure 7 rows for Tetulmari, Mudidih, Nichitpur and Sendra Bansjora were read from page images.)

### 3.2 Roy et al. (2021)

"Emission inventory of PM10 in Dhanbad/Jharia coalfield (JCF), India: an intricate coal mining sector", Environment, Development and Sustainability 23: 3048 to 3061 (doi 10.1007/s10668-020-00702-4). Only the abstract and bibliographic record were seen (full text not accessed): 129 grid cells of 2 km × 2 km, total PM10 load 9,409 kg/day (about 3,400 t/y), open-cast mining as the focus. **Reusable as a second, independent inventory total once the full text is obtained; not usable for road-segment emissions without it.** A companion IIT(ISM) paper, "Characterisation and emission inventory of airborne dust particles in selected open pit mines of Jharia coalfield", exists (library record only).

### 3.3 Other BCCL clusters
Cluster II (Muraidih, Shatabdi, Phularitand OCP) on the BCCL archive: 11 pages, compliance table and enclosure list, **no haul-road, activity or monitoring annexure found**. Cluster XV (includes Phularitand UG) carries a copy of the NEERI report and of its tables. Other clusters follow the same URL pattern and have not been read.

## 4. What the near-source calculation says about the pilot (replaces version 1 section 7)

The Phase 0 experiment (hypothetical 1 km road with Nichitpur-scale traffic) puts the road's own annual-mean PM10 at roughly 39 µg/m³ at 100 m downwind (south, of the prevailing northerly) and 14 at 400 m, against 17 and 4 on the upwind (north) side, under the central assumptions with AERMET-processed meteorology; stepping up watering lowers those by about 60% (central), with a very wide range across assumed inputs. That says a haul-road measure **can** matter at 100 to 400 m and cannot be seen at a regional monitor. It does not say what happens at any real road. Details and the detectability analysis: PHASE0_GO_NO_GO.md.

## 5. The three tracks (Task 6)

- **Track A, observed conditions.** PM observations (regulatory monitors, NEERI, CMPDI/IIT(ISM) samplings), monitoring coverage (monitor register), mine locations, historical emission evidence (NEERI Table 2.7, CMPDI Annexure 7, Roy 2021: each labelled HIST and dated), satellite fire indicators (NRSC 2022 to 2024; Landsat thermal) and land-surface temperature (LST). Rule: **historical (inventory years 2013 to 2019) and current (2022 onwards) evidence are never merged in one number.**
- **Track B, intervention simulation.** Emission change, then dispersion change, at stated receptors, with the claim ladder and uncertainty in the architecture document. Phase 0 is its first working piece.
- **Track C, consequences.** Exposure, health and heat, only when scientifically appropriate: LST is a surface temperature, not air temperature, and no dust-to-heat causal link is asserted; no deaths, illnesses or "lives saved" figures from a tracer, a short campaign or unvalidated modelled PM. Exposure and health proceed only after Track B has passed its validation gates, as indicative ranges from published concentration-response functions.

## 6. Decisions and next steps
See PHASE0_GO_NO_GO.md section 5 for the prioritised plan, which separates public-data work from field measurement and institutional cooperation, with draft (unsent) requests.

## Appendix A. Mine emission loads, NEERI Table 2.7 (HIST; transcribed, tonnes a year)

| Mine | Area (m2) | PM10 | PM2.5 |
|---|---|---|---|
| ABOCP | 2,355,283 | 156.1 | 78.0 |
| ADI Colliery | 1,444,818 | 47.9 | 23.9 |
| ASP Colliery | 19,540 | 27.7 | 13.8 |
| Bhowra south | 78,079 | 26.9 | 13.4 |
| Block IV Govindpur | 432,827 | 22.5 | 11.2 |
| DBOCP | 605,747 | 64.7 | 32.4 |
| East Bassuriya Colliery | 576,494 | 24.3 | 12.2 |
| Gopalichuck Colliery | 37,573 | 3.7 | 1.9 |
| Jeenagora OCP | 2,079,123 | 208.0 | 104.0 |
| Kuya OCP | 1,134,723 | 90.1 | 45.1 |
| NAKC | 245,205 | 78.3 | 39.1 |
| NGK | 261,847 | 126.0 | 63.0 |
| Nichitpur colliery | 791,140 | 61.4 | 30.7 |
| **Phularitand colliery** | 335,887 | **84.1** | 42.1 |
| Rajapur OCP | 1,170,784 | 90.4 | 45.2 |
| Sendra Bansjora | 472,760 | 63.0 | 31.5 |
| **Shatabdi colliery (Muraidhih)** | 34,270 | **77.0** | 38.5 |
| Tetulmari | 876,320 | 23.3 | 11.7 |
| **Total** | | **1,275.4** | **637.7** |

For scale, the same report puts the 12 road links' exhaust and related PM10 at about 1,750 t/y (4,784 kg/day), road resuspension at about 640 t/y (1,756 kg/day) and the 11 coke units at about 500 t/y.

## Appendix B. Ambient PM10 and PM2.5 by site, NEERI Tables 3.6 and 3.7 (OBS; mean, with the range of daily values in brackets; µg/m3)

| Site (zone) | PM10 summer | PM2.5 summer | PM10 winter | PM2.5 winter |
|---|---|---|---|---|
| Lohapatti (core) | 133.7 (83-203) | 49.4 (44-83) | 174.3 (122-241) | 139.6 (114-236) |
| Mines Rescue (core) | 184.8 (124-255) | 83.4 (55-205) | 303.5 (175-350) | 177.0 (114-233) |
| Katras (core) | 141.4 (100-216) | 80.0 (42-150) | 230.1 (134-332) | 50.9 (24-78) |
| Lodhna (core) | 156.8 (100-303) | 64.0 (32-99) | 322.8 (243-412) | 112.2 (98-209) |
| Moonidih (core) | 118.4 (80-153) | 62.8 (34-94) | 300.2 (128-728) | 188.3 (64-600) |
| Patherdih (core) | 94.7 (50-119) | 67.2 (37-91) | 222.7 (182-246) | 113.2 (111-167) |
| Bastacola (core) | 74.2 (52-209) | 62.9 (36-96) | 332.1 (251-663) | 176.5 (54-425) |
| BCCL colony (buffer) | 157.4 (113-222) | 74.4 (47-103) | 220.0 (155-300) | 128.8 (94-175) |
| Harina (buffer) | 177.7 (73-265) | 117.3 (42-175) | 130.7 (65-215) | 42.9 (44-98) |
| Bhuli (buffer) | 141.7 (85-243) | 105.9 (44-161) | 174.8 (150-200) | 151.7 (89-180) |
| Sindri (buffer) | 122.2 (82-139) | 76.1 (18-127) | 171.8 (81-210) | 167.1 (142-184) |
| Parbatpur (buffer) | 122.4 (86-171) | 111.0 (70-150) | 228.8 (75-660) | 148.2 (101-192) |
| Background | 144.4 (24-255) | 57.1 (23-97) | 233.0 (195-254) | 121.2 (63-170) |
| Katras II (winter only) | | | 107.1 (128-181) | 98.4 (94-104) |

(Several rows have a range that does not bracket the mean, such as Harina winter PM2.5 42.9 with a range of 44 to 98, and Katras II PM10 107.1 with 128 to 181: further transcription or reporting errors in the original to put to the authors.)

## Sources

- CSIR-NEERI (2022), "Source apportionment of ambient air particulate matter in Jharia coalfields region, Jharkhand", Final Report, April 2022 (BCCL), 68 pp.: [NGT OA 687 of 2023 affidavit annex](https://www.greentribunal.gov.in/sites/default/files/news_updates/AFFIDAVIT%20BY%20SECRETARY,%20ENVIRONMENT,%20JHARKHAND%20IN%20OA%20NO.%20687%20of%202023%20AIR%20QUALITY%20INDEX%20IN%20VARIOUS%20CITIES.pdf). Tables read from text and page images; Figures 4.2 and 4.3 read from the page image (page 52 of the report).
- BCCL six-monthly EC compliance reports, April to September 2025, archive list at [archive.bcclweb.in/?page_id=30382](https://archive.bcclweb.in/?page_id=30382): [Cluster V](https://archive.bcclweb.in/EC%20Compliance%20April-%20Sept%2025/Cluster%20V%20Six%20Monthly%20EC%20compliance%20April%2025%20to%20Sept%202025.pdf) (Annexures 7, 11, 12), Cluster II and Cluster XV (same path pattern).
- Roy, Singh, Sinha, Park and Seo (2021), [Environment, Development and Sustainability 23:3048](https://ideas.repec.org/a/spr/endesu/v23y2021i3d10.1007_s10668-020-00702-4.html) (abstract only).
- Mondal, Singh and Jain (2020), PM10 at ten Jharia sites, [Environmental Monitoring and Assessment](https://springerlink.bibliotecabuap.elogim.com/doi/10.1007/s10661-020-08324-z) (summary only).
- US EPA AP-42 13.2.2 (11/06) and the EPA Haul Road Workgroup final report (2012); see the evidence register.
