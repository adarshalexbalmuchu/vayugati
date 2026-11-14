# Nichitpur: evidence register and candidate source map (14 Nov 2026)

Status: **provisional first real-site research candidate**, approved for planning only. Not approved for field deployment. Nothing here is a surveyed haul-road trace or a traffic count; where a number is missing it is listed as missing. Labels: OBS observed, HIST historical estimate, CLAIM a statement in a company filing we have not independently confirmed, MISSING, ASSUME. Map and feature list: [candidate map](../experiments/phase0_haul_road/outputs/nichitpur_candidate_map.png), [feature list](../experiments/phase0_haul_road/nichitpur/candidate_features.csv) (built by `scripts/12_nichitpur_candidates.py` from the platform's own layers).

## 1. Production figure checked against the original

The owner's figure, **1.362 million tonnes of Nichitpur production in FY 2025-26**, was checked in the BCCL Cluster V compliance report for 1 October 2025 to 31 March 2026 ([PDF](https://archive.bcclweb.in/EC_Compliance_1stOctober2025_to_31stMarch26/Cluster%205%20MArch%2026.pdf), 742 pages; listed on [archive.bcclweb.in page 31448](https://archive.bcclweb.in/?page_id=31448)). **Confirmed:** Annexure 1 (PDF page 25), "Mine-wise Coal Production in the FY 2025-26", Nichitpur 1.362 MT against a peak EC capacity of 1.794 MTPA; the table row, the bar-chart label and the text layer agree, and the column sums to the Cluster V total (1.481 + 1.362 + 0.108 + 0.000 + 0.746 + 0.077 = 3.774). Cautions:

- The earlier report (April to September 2025) gave Nichitpur 0.326 MT for 1 April to 30 September 2025 and 1.1401 MT for FY 2024-25. If 1.362 MT is the full year, the second half was about **1.04 MT, about 3.2 times the first half** (Cluster V as a whole: 1.571 to 3.774 MT, 1.4 times). Plausible or not, it needs the monthly figures; do not assume it is a typing error or that it is real.
- "Production" is not the amount moved over any one road: coal leaves Cluster V "by road transport" and "by rail through the railway siding" (Annexure 3, booklet); the road share, and which road, is not stated.
- Annexure 7 (the CMPDI road-transport study) and Annexure 12 (IIT(ISM) air sampling) in the new report are **the same 2017 study and the same February 2022 sampling** as in the April to September 2025 report: the newest report adds no newer road data.

## 2. What the public documents give (and do not)

| Item | Value and source | Label | Limits |
|---|---|---|---|
| Location | Platform layer (Global Energy Monitor based) point 23.80031 N, 86.35639 E, Dhanbad district; CMPDI's core-zone air station A8 "Nichitpur (Industrial Area)" **23°48'18.59" N 86°21'30.93" E = 23.8052 N, 86.3586 E** (Cluster V monitoring report, annexure 23, PDF p. 566; OCR-read, to be checked on the page) | the point is approximate; A8 is stated by CMPDI | the two differ by about 0.6 km; neither is a haul-road trace |
| EC capacity and output | Peak EC capacity 1.794 MTPA; output 1.1401 MT (FY 2024-25), 0.326 MT (1 Apr to 30 Sep 2025), 1.362 MT (FY 2025-26) | OBS (company-reported) | see section 1 |
| Despatch history | 363,228 / 286,570 / 618,578 t (2013-14 / 2014-15 / 2015-16) by road to Bansjora Railway Siding, 2.8 km, 20 te dumpers, VKT 308 / 243 / 525 per day, PM10 load 163 / 129 / 278 kg/day at a fixed 0.53 kg/VKT (CMPDI job 094214112, 2017) | HIST | 9 to 12 years old; one siding; road geometry absent |
| Coal handling | Dispatch "by road" and "by rail through railway siding"; **one** siding in Cluster V (Bansjora); electronic weighbridges at Nichitpur and at Bansjora Railway Siding (Annexure 3 booklet, PDF pp. 32 to 33) | CLAIM | share by mode not given; weighbridge **records exist but are not published** |
| Dust control, as claimed | Mobile water/mist sprinklers: Nichitpur and Sendra Bansjora share 2 mist sprinklers of 28 KL (Oct-Mar report); the Apr-Sep report lists 1 water sprinkler of 20 KL and 1 mist sprinkler of 28 KL for the same units (**the two reports disagree**); tarpaulin-covered trucks, road grading, fixed sprinklers at the siding, fog cannons at Bansjora siding; "frequency of water sprinkling has been increased ... records are being maintained" | CLAIM | no schedule, volumes or records published |
| Real-time PM10 | The booklet lists "installation of real-time PM10 analyzers at Bansjora Railway siding and colliery offices" among the measures | CLAIM | whether installed, where, who holds the data: unknown |
| Ambient monitoring | CMPDI Environmental Laboratory, RI-II: 24 h respirable dust sampler, once a fortnight, IS 5182; Nichitpur (A8) March 2026: PM10 **95** (14 Mar) and **92** (27 Mar) µg/m³, PM2.5 52 and 50, SO2 11 and below detection, NO2 24 and 26 (read from the test-report image, PDF p. 567); also Basseriya, Pootki Balihari, Moonidih UGP; sampler height about 1.5 m | OBS | one month included in this report; earlier months not found; station coordinates given in degrees-minutes-seconds |
| Earlier sampling | IIT(ISM) 11 to 13 Feb 2022: Nichitpur colliery office PM10 99.76 µg/m³ (3 days, averaging not stated) | OBS | see feasibility document |
| Historical inventory | NEERI Table 2.7: Nichitpur colliery 61.4 t/y PM10 (791,140 m²); CMPDI's road-only 2015-16 load annualises to about 101 t/y | HIST | not reconcilable (feasibility 2.3) |
| Coal fire | NRSC-ISRO 2022 to 2024 mapping covers Jharia; mine-wise table not extracted for Nichitpur | OBS | |

## 3. Candidate sources and receptors within 6 km (from the platform layers; unverified)

(See the map and CSV.) **Competing or confounding sources are close**: Sendra Bansjora mine 1.0 km SSW; East Bassuriya 1.5 km E; Tetulmari 1.8 km NW; Gondudih Khas Kusunda 2.2 km ENE; Gopalichak 2.6 km SSW; New Godhur Kusunda 4.4 km ESE; 24 satellite-mapped mining areas; several railway lines (one running past the south); 16 brick kilns, mostly 2.5 to 4 km N to NNE; villages (41 places in the layer, Nichitpur village within 0.5 km) and 23 facilities (schools, health, panchayat). Air monitors in the platform's register: 1 within 6 km (CGMO Kusunda, 4.4 km ESE) plus the CMPDI stations above, which the register does not yet carry. **Consequence:** any upwind/downwind design must treat Sendra Bansjora and the Bansjora siding as possible contributors to the same receptors; the site is not isolated.

## 4. What can be reconstructed from public documents, and what needs access

| Need | From public documents now | Needs mine access, a request, or field work |
|---|---|---|
| Source location | approximate mine point; CMPDI station coordinates; named siding (Bansjora) | haul-road trace (GPS walk, or imagery checked on the ground), siding location, pit and dump outlines |
| Traffic | 2013-16 despatch by road, 20 te dumpers; 2024-26 production totals | trips per day by road section, truck types and weights, operating hours and rest days, road/rail split (weighbridge records) |
| Surface and moisture | none | silt and moisture sampling (AP-42 Appendices C.1, C.2); surface type; spray records |
| Dust control | list of equipment (claim) | spray schedule, volumes, tanker logs, fixed sprinkler operation, any road treatment |
| Meteorology | ERA5 (area-scale); CMPDI 2016 series in Annexure 7 (not yet extracted) | a mast at the road |
| Concentrations | CMPDI fortnightly 24 h at A8 and three others (March 2026 here); IIT(ISM) 2022 | continuous reference-grade upwind/downwind PM10; the claimed real-time analysers' data |
| Competing sources | platform layers, BCCL cluster maps | emission activity of neighbouring mines, siding handling, brick kilns, burning, local traffic counts |
| Status of the haul road today | nothing | a site visit |

**Not invented:** no road geometry, trip count or spray schedule is entered anywhere for Nichitpur. The Phase 0 road remains hypothetical, with Nichitpur 2015-16 activity used only for order of magnitude. The 1.8-fold rise from 2015-16 despatch (0.62 Mt) to 2024-25 production (1.14 Mt) is a reminder that the Phase 0 traffic (94 round trips a day) may understate current activity if the road carries a similar share of coal; the share is unknown.

## 5. Verification list before Nichitpur is confirmed as the field pilot

1. Current haul-road location and length (site visit or BCCL map); whether all Nichitpur coal still uses the 2.8 km road to the Bansjora siding.
2. Actual traffic: weighbridge records (Nichitpur weighbridge, siding weighbridge), by month at least.
3. Monitoring access: CMPDI station A8 and the claimed real-time analysers; permission and power; competing-source survey within 3 km.
4. Resolve the sprinkler-inventory disagreement between the two reports and obtain spray records.
5. Verify the monthly split behind 1.362 MT (monthly production for Oct 2025 to Mar 2026).
