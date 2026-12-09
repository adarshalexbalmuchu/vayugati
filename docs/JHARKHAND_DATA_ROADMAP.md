# Jharkhand data roadmap (8 Nov 2026)

Goal (owner): a public platform where all geospatial data about Jharkhand is provided in one place, easy to read, analysable on the
map, and later usable in a simulation sandbox. The credibility rule stands: only credible sources, each credited, nothing shown that
could mislead (see "Credibility rule" in `JHARKHAND_CITY_PACK.md`). Every layer follows the district rule, the order and opacity
panel, and the sources strip automatically.

## MVP decision (owner, 8 Nov 2026)

**Licences are not a blocker for the MVP**: sources are used now and credited in the sources strip and in every popup; every licence
and terms of use must be re-checked before a public launch (this file keeps the list). Credibility rules are unchanged (official or
research-grade sources, no made-up values, partial lists shown without counts or rankings).

## Added on 8 Nov 2026

**PMGSY rural facilities** (Ministry of Rural Development, surveyed 2019-2021): 15,170 points in four layers, **Schools, colleges and
ITIs** (4,937: high and higher secondary schools, degree colleges, ITIs; no primary schools), **Health facilities** (2,212),
**Markets, banks, fuel and bus stands** (3,792), **Block and panchayat headquarters** (4,229). Built by
`ingest/scripts/jharkhand/pmgsy_facilities.py` from a public copy of the Ministry's Jharkhand file
(github.com/pratapvardhan/rural-facilities-pmgsy), because omms.nic.in and geosadak-pmgsy.nic.in did not resolve from the build
machine; replace with the official download when reachable (still not reachable on 10 Dec 2026). **Licence checked 10 Dec 2026:** the Ministry's OMMAS page says the PMGSY Rural Dataset is released under the Government Open Data License - India (data.gov.in/government-open-data-license-india), which allows reuse with attribution; its citation form is "PMGSY Rural Dataset, 2020, https://omms.nic.in/Home/PMGSYRuralDataset/", now used in the layer credit. The GitHub copy is a third party's copy of the same file, so the licence is the Ministry's. Cleaned only by dropping 106 points outside the state and 99 exact
repeats. Partial by design, so no counts or rankings (the assistant is told the same).
**What it covers (checked 8 Nov from the names):** a field survey, not a register of government institutions. Of 4,937 education points
603 have names that mark government schools and about 94 look private, trust or mission run (DAV, St Mary's, Saraswati Vidya Mandir,
public schools); the rest are generic. Health: 1,618 primary and 267 community health centres, 231 veterinary hospitals and only 96
hospitals, with a handful of private nursing homes. Names were typed by survey staff (some are only "school" or "Education"); the
popup then shows the facility type. **Private schools and hospitals are therefore not systematically covered.** A complete picture needs:
UDISE+ (all schools, school-level coordinates not public: ask the state), the Health Facility Registry / Clinical Establishments
registry (private hospitals: check access), or volunteer-mapped OpenStreetMap labelled as such (decide with the owner). **Not found:** PMGSY rural roads and
habitations (only on the unreachable official host).

**Surface water over time** (JRC Global Surface Water v1.4, European Commission, 1984-2021 occurrence, 30 m shown at about 90 m):
where water has been seen and how often, so reservoirs, tanks and flood plains the river maps miss. **Population density**
(WorldPop 2020, 1 km, University of Southampton): a modelled estimate; it totals 40.0 million for Jharkhand against 32.99 million in
the 2011 Census (about 2% a year growth), and district ratios to Census 2011 run from 1.09 to 1.57, so it is shown for where people
live, not for exact figures. Both built by `ingest/scripts/jharkhand/open_rasters.py` into `surface_water.png`, `population.png`
and `rasters.json`; both are ordinary layers (district rule, order and opacity, sources strip). They are also inputs for the sandbox
(flood-prone land, people exposed).

**Months with water in 2021 (REMOVED 25 Nov 2026: one year only, and "Surface water over time" shows the same ground)** (JRC Global Surface Water v1.4 seasonality, 30 m shown at about 90 m): in how many months of 2021 each spot held
water (1 to 3, 4 to 6, 7 to 11, all 12). Checked first (9 Nov 2026): the satellite record shows water within 90 m of 74% of the length of the
India-WRIS major rivers (Koel, Subarnarekha, Barakar, Damodar and North Koel 84-87%; Amanat, Konar and Sanjai 44-47%), but not headwater streams
narrower than about 30 m. **One year only** (JRC's seasonality is tied to a review year), so it shows which wide rivers, reservoirs and tanks held
water all year in 2021 and which dried out; it is not a groundwater measure and not a long-term average. Built by `open_rasters.py months`
(`water_months.png`, 0.8 MB, loaded on first switch-on).

## What the platform holds now (35 layers; the 'Power plants and large works (checked)' layer was removed on 9 Nov 2026: 8 of its 11 plants were the same coal plants as the Global Energy Monitor layer, 3 lie outside Jharkhand, and 2 works are too few to stand for 'large works'; ponds, tanks and reservoirs were added)

Boundaries (state, districts, blocks, assembly constituencies); imagery and terrain (satellite, elevation colours, shaded relief and
contours, ESA land cover, night lights); nature (protected areas, peaks and waterfalls); water (major rivers, basins, mapped streams
and lakes, canals, large dams, ground water by block, aquifers, water monitoring stations); hazards (earthquake zones); people (Census
2011 towns and villages with village details); transport and energy (railways, roads, power lines, substations); industry and fires
(coal mines and plants, satellite heat detections); tools (Follow water). Sources: India-WRIS, CGWB, Census,
FSI, ESA, Global Energy Monitor, NASA, MapTiler, OpenStreetMap, Copernicus/FABDEM, Open-Meteo.

## Checked on 8 Nov 2026

| Source | What it gives | Access and licence found | Verdict |
|---|---|---|---|
| PMGSY rural data (GeoSadak open data; OMMAS "Facility Details") | Rural roads, habitations, about 7 lakh geo-tagged facilities (state by state), block boundaries. **Facilities added 8 Nov (see above); roads and habitations still to get** | Released under the Government Open Data License - India; cite as "PMGSY Rural Dataset" with the OMMAS URL. One catalogue lists CC0, another the Open Government licence: read the licence on the download | **Go.** Official, free, coordinates. Check completeness per facility type before showing counts |
| Bhuvan (NRSC) land use land cover 1:50,000 | Shapefiles for 2005-06, 2011-12, 2015-16 | Download after approval of a request (National Geospatial Policy 2022); licence not stated in what I found | **Request.** Land cover change over time; ESA 10 m stays as the base |
| GSI Bhukosh / National Geoscience Data Repository | Geology, minerals, geomorphology | Registration and terms required; one user report of failed shapefile downloads; licence not stated | **Try, then request.** Geology and mineral occurrence matter for Jharkhand |
| UDISE+ school coordinates | Every school has a latitude and longitude in the survey | Aggregates are public; school-level coordinates are not openly released, as far as found | **Ask the state** (Education Project Council). Do not use volunteer-mapped schools (removed 6 Nov) |
| Jharkhand Space Applications Centre (JSAC) | State thematic layers, city layers | No public portal confirmed; state GIS portal may host some | **Write to JSAC** with the Dept of Mines request |

## Candidates not yet checked (from general knowledge: verify licence and coverage before use)

- **Open global datasets, credible and licensed for reuse:** JRC Global Surface Water (lakes and reservoirs over time), GHSL and
  WorldPop (population grids), NASA GPM IMERG or CHIRPS (rainfall history; also the input for the sandbox), Sentinel-2 vegetation
  index, ERA5-Land (soil moisture, temperature), Copernicus land cover change.
- **Indian official:** IMD gridded rainfall and temperature, CPCB water quality stations, CGWB water level readings (India-WRIS), NDMA or
  GSI landslide susceptibility, flood hazard (NRSC / Bhuvan), FSI forest fire alerts and forest cover maps, CEA power (substations,
  transmission), National Health Portal facility lists, Soil maps (NBSS&LUP), Jal Jeevan Mission and Swachh Bharat dashboards,
  Survey of India open series maps and administrative boundaries, Bhunaksha land parcel maps (state).

## data.gov.in listing (8 Nov 2026)

`ingest/scripts/jharkhand/datagov_catalogue.py` lists every data.gov.in record with "Jharkhand" in its title (10,345; key in
`ingest/.env` as `DATA_GOV_IN_KEY`, raw copy in `data/jharkhand/sources/datagov/`, git-ignored). About 9,300 are one table repeated
per district or block (health facility performance, HMIS item-wise reports, Jal Jeevan Mission tap connections, farmer queries); about
1,060 are distinct. **Almost all are tables, not map layers; none checked yet for coordinates.** Candidates to open and check:
Gram Panchayat-wise rural sanitation coverage (2019), Census 2011 village amenities and villages directory, UDISE+ schools by district
(enrolment, infrastructure), Jan Aushadhi Kendra list (may carry addresses), "health facilities in jharkhand" (2021), First Census of
Water Bodies (2026), 6th Minor Irrigation Census (surface lift), CPCB polluted river stretches (9), ambient air quality (2004, 2015
only), NWIC evapotranspiration and soil moisture (2018, 2020), UDYAM MSME units (2020-21, addresses), company master data
(addresses). Every record has dataset dates; many are old (2001 Census, 2004 air quality).

**Opened and checked (8 Nov 2026, samples and one full download):**

- **First Census of Water Bodies (Ministry of Jal Shakti; data.gov.in listing updated 2026-02-10): meaningful, go. Built and shown BY BLOCK, not as points (9 Nov 2026):** checked against satellite-seen water (JRC), the census positions typically sit 300 to 500 m from the water (even ponds of 2 ha and more: about 9% on visible water), and 23% of the records share exact coordinates with another water body, so single points mislead. The layer is a map of the blocks in six classes of water bodies per 100 km2 (`waterbodies_blocks.json`, 30 KB, built by `ingest/scripts/jharkhand/water_bodies.py`); a click shows counts by type, use, origin and owner. Counts stand because the census counted every water body it found. The original paragraph follows. 107,598 water
  bodies in all 24 districts, each with latitude and longitude (107,520 usable; 99.7% fall inside a district polygon and 97.7% in the
  district the file names, the rest next to a border). Fields: type (ponds 87,080; check-dams and percolation tanks 12,008; tanks
  4,500; reservoirs 3,763; lakes 135), natural or man-made, ownership (individual, panchayat, state irrigation, other agency,
  co-operative), in use or not, basin, village, block, construction year, area, storage capacity, depth. Cleaning needed: nine
  implausible construction years (1680 to 3005), absurd extremes in area (up to 150,000) and depth (up to 80,000), units not stated in the
  file (medians suggest hectares, cubic metres and metres: confirm before showing). Raw copy: `data/jharkhand/sources/datagov/water_bodies.json`
  (git-ignored), fetched with `datagov_fetch.py`.
- **Census 2011 Village Amenities (24 districts):** village-level, joins to our Census village list by code; could enrich village
  popups (nearest town, schools, health). Data refers to 2009-2011. Optional.
- **No use for the map:** gram panchayat sanitation coverage (2019, no panchayat boundaries to place it on), Jan Aushadhi list (district
  counts only), the "health facilities" file (a garbled table), UDYAM and company registers (addresses only; some units are outside
  Jharkhand), UDISE school tables (district counts, years 2014-15 and 2016-17 for Jharkhand), 6th Minor Irrigation Census (village names, no
  coordinates), air quality (2004 and 2015, named stations), NFHS-4 (2015-16, district columns), polluted river stretches (nine rows), evapotranspiration and
  soil moisture (district daily series 2018 and 2020: possible sandbox inputs later).

## River reports: paused for lack of open data (9 Nov 2026)

Goal (owner): for a river, its origin, how much water it carries, where it goes, what it is used for and what is left for the sea. Decision
(owner, 9 Nov 2026): keep it here for now, because the data is not open. What was found (all checked 8-9 Nov 2026):

- **Observed flow, open:** National Water Data Portal (nwdp.nwic.gov.in, NWIC, Ministry of Jal Shakti; CKAN API, no key; script
  `ingest/scripts/jharkhand/nwdp_fetch.py`). Only 5 CWC gauges in Jharkhand have daily discharge: Tilga (Brahmani, 59 m3/s, 1979-2026),
  Muri (22), Adityapur on the Kharkai (91), Jamshedpur (218) and Ghatsila (215) on the Subarnarekha. Downstream: Jaraikela on the Koel
  (Odisha, 134 m3/s, 1972-2026, 51 full years; the GloFAS model gave 135 there), Gomlai 358 and Jenapur 525 (Brahmani), Rajghat 291 and
  Jamsholaghat 322 (Subarnarekha). The Jharkhand Water Department's own discharge table has 19 rows (Tamar); its telemetry gives
  river level at 3 stations, 2 ground water wells and about 4 rain gauges, no flow.
- **Registered but not published:** India-WRIS lists 285 surface-water stations in Jharkhand (DVC 79, CPCB 73, CWC 71, Jharkhand 56). The
  Damodar system (Damodar, Barakar, Konar) and most other rivers have no open flow. CWC marks the Lower Ganga year books "Classified";
  requests go through https://cdrc.cwc.gov.in (register, request format, secrecy undertaking). **Classified data may not be reproduced in
  any publication** (only results of analysis), so even if released it could not be shown on the public map.
- **Reservoirs:** the CWC weekly bulletin (open) lists Jharkhand's six reservoirs (Tenughat, Konar, Maithon, Panchet Hill, Tilaiya,
  Getalsud) with level, live storage, share of capacity, last year and 10-year average. The portal's daily reservoir dataset has no Jharkhand rows.
- **Ruled out:** the GUARDIAN sub-daily discharge dataset (210 stations): its Jharkhand-area stations are the same Subarnarekha and Brahmani ones.
- **Not built:** modelled flow for rivers without a gauge (GloFAS via Open-Meteo, validated at Jaraikela), the HydroRIVERS route to the sea
  (the Asia file is in `data/jharkhand/sources/hydrorivers/`), the reservoir storage series from the weekly bulletins, water quality
  (CPCB and CWC stations), NRSC water spread of reservoirs (on the portal, not read yet). Water use has no open source.
- **To resume:** data requests to CWC (classified; analysis only), DVC and the Jharkhand Water Resources Department for flow and reservoir
  releases; then the River report (source, course, basin, dams, observed flow) as designed; `river_reports.py` holds the start.
  Raw downloads are in `data/jharkhand/sources/{nwdp,cwc,hydrorivers}/` (git-ignored).

## Sourcing research, 9 Nov 2026 (what exists, what is needed)

**Power plants (all fuels, as much public information as possible).** Global Energy Monitor, Global Integrated Power Tracker, September
2026 release (coal, gas, hydro, solar, wind, bioenergy, nuclear; unit capacity, status, owner, fuel, start year, retirement, geolocation):
the page gives no direct link (a form); download by hand to `data/jharkhand/sources/gem/`. Already held: Global Coal Plant Tracker
(July 2026), which adds coal source, combustion technology, capacity factor and CO2 estimates per plant. India-specific adds: CEA
"Unit wise FGD implementation status" (flue gas desulphurisation by unit; latest sheet found is November 2023,
cea.nic.in/wp-content/uploads/tprm/2023/11/Unit_wise_FGD_implementation_status_and_summary_sheet_November_2023.pdf; look for a newer one),
CEA monthly broad status reports of plants under construction, and CEA daily coal stock and generation reports (not fetched). The SO2
compliance deadline for coal plants was reported as 31 Dec 2026 (Lok Sabha reply, Feb 2024; check).

**Coal and mining.** (1) GEM Global Coal Mine Tracker (held): 91 of 151 mines placed exactly. (2) Mining footprints: Maus et al. 2022,
"Global-scale mining polygons (Version 2)", PANGAEA 10.1594/PANGAEA.942325, CC BY-SA 4.0, Sentinel-2 2019 imagery, 44,929 polygons
worldwide, overall accuracy 88%, no mineral or status field, only within 10 km of mines in the S&P database. Downloaded and cut to
Jharkhand (`data/jharkhand/sources/mining/`, 246 polygons, 416 km2: 124 near a GEM coal mine or boundary = 176 km2, 122 elsewhere = 240 km2, of
which one 150 km2 polygon in Gumla, probably bauxite, to be checked). **Now a layer** (10 Nov 2026, "Mines and quarries (all minerals)", `osm_mines.py` then `mining_footprints.py`): 1,490 outlines coloured by mineral. Sources: Maus satellite outlines (245; the 150 km2 Lohardaga and Gumla laterite outline was checked on imagery and dropped; rule: any outline over 100 km2 is dropped) plus OpenStreetMap quarry and mine shapes (Geofabrik eastern zone, Nov 2026; 1,369 used, 124 joined to satellite outlines) whose `resource` tag gives the mineral: clay 1,023 (brick earth, shown from zoom 9, median 0.9 ha), stone, sand or gravel 87 (Sahibganj, Pakur), coal 78, iron ore 21 (West Singhbhum, including Chiria and Kiriburu), mica 17 (Kodarma), bauxite 11 (Lohardaga), uranium or copper 4, limestone 2; 247 outlines have no stated mineral. A satellite outline that holds a GEM coal mine is coal (source GEM). Named: 48. Checked by eye on imagery at Jharia, Hazaribagh, Noamundi, Chiria, Chatra, Kodarma and Sahibganj: outlines match workings, but visible workings are also missing (near Kodarma town and in Sahibganj), so the layer says it is incomplete and shows no counts. Clay pits (OpenStreetMap resource=clay, 1,030 outlines) are in the brick yards layer, not here. **Iron ore:** GEM Global Iron Ore Mines Tracker, Sept 2026 (V1), CC BY 4.0 (stated on its About sheet), downloaded by hand 9 Nov 2026 to `data/jharkhand/sources/gem/giomt_2026-09.xlsx`: 18 Jharkhand mines, all West Singhbhum, 13 exact and drawn as the layer "Iron ore mines (Global Energy Monitor)" (`gem_iron_mines.py`: Noamundi, Gua, Kiriburu, Meghahatuburu, Ghatkuri, Manoharpur/Dhobil = Chiria and others), 5 approximate left out (Topailore, Sosopi, Tatiburu, Jhillingburu II, Vedanta Ankua); the same download held the Global Iron and Steel Tracker (steel plants), saved to `gem/steel_2026-09/` and now the layer "Steel plants (Global Energy Monitor)" (`gem_steel_plants.py`): 12 Jharkhand plants, 8 exact and drawn (Tata Jamshedpur and Gamharia, SAIL Bokaro, Electrosteel Bokaro, Atibir Bhorandiha, Nilachal Gamharia, Rungta Chaliyama operating; Jindal Patratu planned), 4 approximate left out (Jindal Asanboni, JSW BPSL Potka, JSW Steel Ranchi, SAIL Ranchi DRI). Still approximate and left out of GEM layers: 61 coal mines, 5 iron ore mines, 4 steel plants. Downloaded 9 Nov 2026 and now layers: Global Cement and Concrete Tracker (July 2026; Jharkhand 7 plants, 6 exact drawn: ACC Jhinkpani has the only kiln, five grinding plants; Ambuja Motia approximate and left out) and Global Integrated Power Tracker (Sept 2026; Jharkhand 160 units: coal 128 already in the coal plants layer from the Global Coal Plant Tracker, solar 26, hydro 5, wind 1; 15 solar and hydro plants exact and drawn, 14 approximate left out including floating solar plans of 234, 155, 150 and 100 MW on dams; wind farm approximate). Files: data/jharkhand/sources/gem/gcct_2026-07.xlsx and gipt_2026-09.xlsx. A satellite outline that holds a tracked iron ore mine is iron ore and takes its name. Bauxite, limestone, mica, manganese and minor minerals have no open list with coordinates (IBM lease bulletins are tables without coordinates; district survey reports are PDFs). OpenStreetMap also holds 449 brick yard shapes (industrial=brickyard, no names), now the layer "Brick yards and clay pits (OpenStreetMap, partial)" (`brick_yards.py`, points, 58 KB): the first brick kiln positions for the state. Four of four checked on satellite imagery were real yards (kiln ring, moulding beds, clay pits); a point is the centre of the mapped site, not the chimney. Cross-check: 88% of the yards have a mapped clay pit within 300 m (4% when the yards are moved 6 km sideways) and 70% of the 1,030 pits have a yard within 300 m; both are OpenStreetMap, so this shows consistency, not independent proof. Partial (see the brick kilns entry below), no counts shown. (3) Production by mine and
company: Ministry of Coal (coal.gov.in) quarterly and annual reports and the Coal Controller's Organisation; mine-wise tables not confirmed.
(4) Other minerals and minor minerals (sand, stone, brick earth): District Survey Reports on each district mining office page (for
example Deoghar, Latehar, Pakur on nic.in), the state JIMMS portal (599 working minor mineral leases in Nov 2023, CAG Report 4 of 2025),
and the Indian Bureau of Mines Indian Minerals Yearbook, Jharkhand chapter (ibm.gov.in). (5) Coal fires: Jharia counts differ by source
(67 fires in 45 projects in the Master Plan; 27 surface fires in 2025 per the Ministry of Coal); NRSC fire maps (1989 to 2017) and a 2020
Landsat comparison are in reports (bcclweb.in/masterplan/FireDrilling.pdf), no open vector file found.

**Brick kilns (re-checked 10 Nov 2026).** Still no open location file for Jharkhand. What exists: (1) MuTBriK (Arora et al., Univ. of Muenster / LSCE / IIT Bombay, Zenodo 10.5281/zenodo.18301279, CC BY 4.0, Jan 2026): Sentinel-2 training patches with masks for five kiln types and the authors' nationwide 2019-2025 map; the Zenodo record is "restricted" (no files listed, API returns 403), so a request to the authors is needed for the Jharkhand extract. (2) SentinelKilnDB (IIT Gandhinagar, Kaggle and github.com/rishabh-mondal/NeurIPS_2025, CC BY-NC-SA 4.0): 62,671 validated kilns as image boxes (YOLO and DOTA labels), 9 Indian states not named on the page, georeferencing not stated. (3) "Eye in the Sky" (arXiv 2406.10723): 366 kilns found in Jharkhand (57 zigzag, 309 fixed-chimney) from Google Maps imagery, year not stated, code on GitHub, no released locations. (4) UNDP says 47,000 kilns in the Indo-Gangetic plain are on its GeoAI platform (page not reachable; Jharkhand not confirmed). (5) JSPCB consent list: not found online; Jharkhand kiln count "over 2,000" appears in an undated trade article, so the 366 are far from all. OpenStreetMap kiln tags were not used (sparse, volunteer-mapped). Routes, best first: ask the MuTBriK authors for the Jharkhand extract (cheap); ask JSPCB for the consent list; own detection from Sentinel-2 using SentinelKilnDB as training data, tested on one district first and checked by hand on high-resolution imagery before any layer.

**Schools and health.** No complete open geocoded source: UDISE+ holds school coordinates only inside school forms (no bulk export found);
the ABDM Health Facility Registry (facility.abdm.gov.in) has a public dashboard but no found export. Route: ask JEPC (schools) and NHM
Jharkhand / the HFR team (health).

**Night lights (done 9 Nov 2026).** NASA GIBS serves Black Marble for 2012 and 2016 only, so the layer now uses the 2025 annual composite
VNP46A4 v2.0 (granule h26v06, downloaded by hand from LAADS DAAC after Earthdata login; scripted download failed with a valid token because
the LAADS application was not approved on the account). Built by `ingest/scripts/jharkhand/night_lights.py` (needs h5py).

## Ground water tested for fluoride and nitrate (30 Nov 2026)

Layer "Tested wells: fluoride and nitrate (CGWB 2024)", built by `ingest/scripts/jharkhand/water_quality.py` into
`waterquality.geojson`. **Source:** CGWB "Ground Water Quality Year Book of Jharkhand" 2024 (cgwb.gov.in/cgwbpnm/download/1874),
Annexure 8, open without an account. **Licence:** none stated in what was read: re-check with the other terms before a public or
commercial launch. **Coverage:** 150 wells sampled after the monsoon, 138 of them before it too; no pre-monsoon sample in Purbi or
Pashchimi Singhbhum or most of Saraikela-Kharsawan. **Not in it:** arsenic and iron (CGWB's 2025 state sheet says arsenic "Not Any"
but gives no arsenic sample count, so nothing is shown or said about it). **Checked:** every place over a limit before the monsoon
agrees with CGWB's national report of 2025; two misprinted coordinates are corrected (see the script). **Unexplained:** that state
sheet counts 381 samples, 15 over for fluoride and 66 for nitrate, more than the year book holds.

## Scheduled Tribe and Scheduled Caste population (30 Nov 2026)

Village and town popups, the district panel and pages, the CSV and the assistant's district figures, built by
`ingest/scripts/jharkhand/caste_tribe.py` into `caste_tribe.json` and `district_profiles.json`. **Source:** Census of India 2011,
Primary Census Abstract, one table per district (censusindia.gov.in catalogue 6537 to 6560), open without an account. **Licence:**
Census terms to re-check with the others before a public or commercial launch. **Coverage:** 32,071 of 32,073 mapped villages by census
code, 225 of 228 towns by population and name, all 24 districts (district totals equal Table A-02). Counts only: no shares, and no map
coloured by share (that would be our own calculation; owner to decide).
**Named groups (1 Dec 2026):** each Scheduled Caste (22) and Scheduled Tribe (32) by district, from the appendices to tables A-10 and
A-11 (catalogue 42899 and 43019), in the district panel and the assistant. No village figures. No figures for any other caste: the
Census has published none (Census 2027 is counting caste; population count due February 2027).

## Suggested order

1. **PMGSY roads, habitations and facilities** (verified open). Adds rural roads and, if complete enough, schools and health facilities
   from an official source. Needs a completeness check per type before any count is shown.
2. **Open global datasets** (surface water over time, population grid, rainfall history). Quick to add, clear licences, and they are the
   inputs the sandbox needs (rainfall, exposure).
3. **IMD rainfall and temperature, CPCB water quality** (verify access).
4. **Geology and minerals (GSI), land cover 1:50,000 (Bhuvan)**: request or register.
5. **Hazards** (landslide, flood) once a credible, complete source is confirmed.
6. **Letters and requests** to JSAC, the Department of Mines (already drafted), and the Education Project Council for school coordinates.

## How a dataset is added (so each one is readable and safe)

1. Confirm the licence and the coverage from the provider's own page; write both down in this file.
2. Build it offline with a script in `ingest/scripts/jharkhand/`, keep the raw download in `data/` with its date, never edit values.
   **A picture layer (image) must have its rows in Web Mercator steps** (see `to_web_mercator` in `open_rasters.py`): MapLibre stretches an
   image between its corners linearly in Mercator, so an image made in equal steps of latitude lands up to about 1.2 km off across Jharkhand
   (found 9 Nov 2026 on the surface water image; the land cover image was already reprojected). `ingest/tests/test_open_rasters.py` guards it.
3. Add it to `CONTEXT_LAYER_DEFS` with a plain-language note (what it shows, source, date, limits), a legend, and its source in the
   sources strip; add it to `DEFAULT_STACK` and `LAYERS` (the tests fail if forgotten).
4. Run `npm test`, `npm run test:cover` (nothing may show outside an open district) and `npm run test:stack`.
5. Popups name the source and date; no counts or rankings from a dataset that is incomplete.
6. A data catalogue page listing every dataset with source, licence, date, coverage and known limits (not built yet).

## Earth Engine sources added 10 Nov 2026 (licences to re-check before a public or commercial launch; non-commercial use only while the platform is free)

| Layer | Source | Licence as understood | Notes |
|---|---|---|---|
| Satellite pictures 2000 to 2025 | USGS Landsat 5, 7, 8, 9 collection 2 level 2, via Google Earth Engine | public domain (USGS) | dry-season medians; stretch still ours (see the plan) |
| Surface water by year | JRC Global Surface Water v1.4 yearly history (Pekel et al. 2016) | JRC open data, credit the source | permanent water only; years 1990 to 2021 |
| Night lights by year | VIIRS annual v2.1 (Earth Observation Group, Colorado School of Mines; Elvidge et al. 2021) | CC BY 4.0 (to confirm on the EOG site) | 2013 to 2021 only (v2.1) |
| Night lights 2025 | NASA Black Marble VNP46A4 | NASA data, credit | scale and threshold changed 10 Nov 2026 |
| Built-up area by year | JRC GHSL GHS-BUILT-S R2023A (Pesaresi et al. 2023) | CC BY 4.0 (to confirm) | 1990 to 2020; years are interpolated by JRC |
| Tree cover loss | Hansen et al. via Global Forest Watch | CC BY 4.0 | no yearly totals (method break 2011 and 2015) |

Built after that table (10 Nov 2026): burn scars (MODIS MCD64A1, NASA LP DAAC, no restrictions on use, credit the source) and flood extent (Global Flood Database, CC BY-NC 4.0: non-commercial only, re-check before any commercial launch; 92 of its 913 events touch Jharkhand, mostly the Ganga at Sahibganj). Satellite NO2 (Sentinel-5P TROPOMI, ESA / Copernicus: free to use with credit under the Copernicus Sentinel data terms) was built too; SO2 was cut after a check (as high over a clean forest as over a coalfield). Heat spots were not built (no prescribed period, threshold or colour range). Still to come in the plan: rain, buildings near a site.
