# Jharkhand / Dhanbad–Jharia city pack

Status, 5 November 2026: the map layers are built and committed. Nothing is in the database yet, and
the app is still Delhi-only. This note is the handover for anyone, including a Claude Code cloud
session, picking up the work.

## Where things are (7 Nov 2026)

The note below is the 5 November handover for the data; the platform has moved on. Current state:
- **Plan and results for 3D, columns, water and the sandbox:** `docs/JHARKHAND_3D_PLAN.md`. Later sections of this file
  (Default layers, Credibility rule, Map overlap rules, Credits, Weather in the header) are current.
- **The map in the web app:** `web/src/components/map/CityContextLayers.tsx` is the component; the rest is in
  `web/src/components/map/context/` (see the comment at the top of the component for what each file does).
  Layer definitions, notes, legend and sources per layer: `web/src/lib/contextLayers.ts`. Pure, tested logic: `lib/columns.ts`
  (3D columns), `lib/hydro.ts` (water flow), `lib/jhWeather.ts` (header weather), `lib/jhFacts.ts` (assistant facts).
- **Data build:** `ingest/scripts/jharkhand/` (`build_layers.py`, `wris_fetch.py`, `district_profiles.py`, `fabdem_fetch.py`,
  `hydrology.py`). The water grids in `web/public/city-packs/jharkhand/water/` come from `hydrology.py`.
- **Run and check:** `cd web && npm run dev | npx tsc -b --noEmit | npm test | npm run lint | npm run build`.
  Browser tests (headless Chrome, with `npm run dev` running; set `CHROME` or `URL` if needed; the MapTiler key only works
  on the allowed origins, so a production build must be served on port 5173 to test it):
  `npm run test:map` (all layers on the state and inside a district, 3D and columns, the elevation scale, popups, the layers
  card buttons, Follow water, the assistant; set `ASSISTANT_URL=http://localhost:8001` to let a running ingest service with
  the current code answer instead of a fixed reply), `npm run test:stack` (layer order and opacity), `npm run test:phone` (390 px: no overlaps in each state, Light 3D
  default, control names, touch targets), `npm run test:delhi-maps` (the Delhi pages' maps on the current MapLibre).
  How the browser tests run (all of them start Chrome through `web/scripts/lib/headless.mjs`): one at a time (a second waits; `ALLOW_PARALLEL_BROWSER_TESTS=1`
  skips that), Chrome in its own process group that is killed at the end, on a failed check, an error, Ctrl-C and a watchdog timeout
  (`BROWSER_TEST_TIMEOUT_MS`; 15 to 40 min by test), a run killed outright is cleaned up by the next one (or `npm run test:browser:clean`), and the debugging
  port is chosen by Chrome so runs never meet. Graphics: the Apple Silicon GPU through ANGLE Metal by default (as a visitor's browser, and quicker than the
  software renderer); `SMOKE_GL=swiftshader` for software rendering (other machines pick it themselves), `SMOKE_GL=metal` to force the GPU. All suites in turn:
  `BASE=http://localhost:5198 npm run test:browser` (`SUITES=map,phone` to pick). Checked 9 Dec 2026: all five suites (map 98, phone 10, stack 21, tools 13, cover 51) pass on the GPU path.
  MapLibre must be imported from `src/lib/maplibre.ts` (it sets the worker URL that MapLibre 6 needs); `vite.config.ts`
  excludes `maplibre-gl` from pre-bundling for the same reason. Pages are lazy-loaded, so MapLibre is only downloaded by
  the pages that draw a map.

## Rule for every layer, now and later (owner, 7 Nov 2026)

**With a district open, every layer shows inside that district only**, and a new layer must do the same unless the owner says it
should show everywhere. It is enforced in code, so a new layer needs nothing extra: the district cover is drawn above all
layers, `keepBelowCover()` moves any `ctx-` layer that lands above it back under it, and `SHOWS_OUTSIDE_DISTRICT`
(`web/src/components/map/context/ids.ts`) is the only list of exceptions (the state outline, the open district's outline, the
outside-Jharkhand cover). To add a layer: add it to `CONTEXT_LAYER_DEFS` (`web/src/lib/contextLayers.ts`) and `LAYERS`
(`context/ids.ts`), then run `npm run test:cover` (switches on every layer alone and all together, and checks nothing is drawn
outside the district) and `npm test` (`cover.test.ts`). The assistant needs nothing: "use <layer> for <district>" works for any
layer it is given.

## Layer order and opacity (8 Nov 2026)

A button in the layers card's header (up and down arrows) opens a separate **Order and opacity** panel beside the card (a sheet under
the card on a narrow screen). It lists the layers that are on, top of the list = top of the map; **drag a row by its grip** to
move it (pointer events: mouse, finger or pen; the list scrolls while dragging), or use its up and down arrows (keyboard); each
row has an opacity slider (10 to 100%); the base picture (satellite, elevation, land cover, night lights) is always at the
bottom, with an opacity slider but no arrows; name labels always stay above the drawn layers; the district cover stays above
everything (the district rule is unchanged). The default order puts areas under lines under points. The choice is kept in the
browser (`localStorage`, key `vayugati.layerStack.v1`) and **Reset order and opacity** clears it. Code: `web/src/lib/layerStack.ts`
(pure, tested), `web/src/components/map/context/stack.ts` (moves the real layers and scales their paint opacity; shaded relief
strength follows its slider), the panel in `ViewControl.ts`. **Adding a layer:** add its key to `DEFAULT_STACK` in `layerStack.ts`
(or `BASE_IMAGES` if it is a full-map picture); a unit test fails otherwise; give it its map layer ids in `LAYERS`
(`context/ids.ts`, plus `ON_DEMAND` in `stack.ts` for layers added later). `npm run test:stack` checks order, opacity, saving and
reset in the browser. Not covered by the opacity slider: name labels (they stay readable).

**"Around this site" card, reworked for reading (10 Nov 2026).** It was one long list of sentences with a grey source note after each. Now: the same title and close button as the click card; four "at a glance" tiles (nearest place, nearest river, protected nature, ground water), each read straight from the lists below it (nothing is newly calculated); then one folding section per kind of thing (towns and villages, water, protected nature open; other mines, plants and yards, and ground water folded), each row a name on the left and its distance on the right, towns and villages with their own Census 2011 count; villages with a Census count of 0 say "no one counted in 2011"; several unnamed outlines are one row. Sources and limits are unchanged, now one short line at the end of each section. Code: `web/src/components/map/context/nearSite.ts`.

**Assistant accuracy (10 Nov 2026).** "Take me to Jharia coal mines near Dhanbad" used to fly to a village of that name in another district: the Census list has no Jharia town, only villages, and 3,663 of its 22,493 names are shared. The place lookup (`resolve_place_detail` in `ingest/app/jh_assistant.py`) now: takes the district the user names (`in_district`, set by the model for "X near/in Y") and looks inside it first; prefers a city, then a town, then a village; knows the coalfields of the Global Energy Monitor mine data by name (Jharia, Karanpura, Bokaro, Ramgarh, Giridih, Auranga and others) and goes to the middle of its mines, so "Jharia" means the coalfield; ignores a trailing word like "power plant" or "dam"; and when several villages of the same name are in different districts and nothing says which, asks "which district?" instead of guessing. The assistant also now knows about the 3D button and the Compare tab (it used to say the map had no 3D). A live check of 35 typical questions (`ingest/scripts/jharkhand/eval_assistant.py`) went from 31 to 35 correct (two runs in a row).

**By chat.** The assistant has a `style_layers` action (`ingest/app/jh_assistant.py`): opacity in percent, move to the top or
bottom, up or down, above or below another layer, or reset. The server keeps only layers the browser sent (the water tool is
refused), clamps opacity to 10-100%, and needs a known reference layer for above/below; the browser enforces that base pictures
stay at the bottom (their opacity can still change) and names on top. A dimmed or moved layer that is off is switched on too.
Tested with the real model: "make the elevation layer 40 percent", "bring the rivers to the front", "put roads above ground water",
"reset the layer order", "move the satellite layer on top" (refused, with the reason). The panel is titled "Vayu Gati / Map
assistant" and the button stays "Ask the map".

## Why

Vayu Gati's pilot moves from Delhi to the Dhanbad–Jharia coalfield in Jharkhand (see the concept note,
"Seeing Jharkhand's Air"). Phase 1 puts 2 prototype nodes beside reference stations, then 12 nodes at
paired sites (mine edges, coal-haul roads, fire zones, schools, town centre). The platform has to show
Jharkhand before those nodes exist, using the official stations and open source layers.

## The layers (`data/jharkhand/processed/`)

| File | What it is | Source |
|---|---|---|
| `state.geojson` | Jharkhand outline (union of the districts) | Datameet, OpenStreetMap and geoBoundaries, fused (see Known limits) |
| `districts.geojson` | 24 districts, with `continuous_in_feed`, `manual_namp`, `planned_caaqms` station counts | Datameet / OpenStreetMap / geoBoundaries (fused); CPCB NAMP list 19.11.2024; JSPCB tender JSPCB/CAAQMS/2024-25, February 2026 (places listed) |
| `dhanbad_grid_3km.geojson` | 265 grid cells over Dhanbad district, the working map units; ids `DH-row-col`, with a centre point; named "Dhanbad grid DH-row-col" in the database | built from the geoBoundaries district outline (approximate, not Survey of India) |
| `stations.geojson` | 10 continuous stations: 2 in Jharkhand (Jorapokhar, Sardar Patel Nagar), 8 reference candidates in Asansol and Durgapur | CPCB data.gov.in feed + OpenAQ, 5 Nov 2026 |
| `townareas.geojson` (`scripts/jharkhand/town_areas.py`, 8 Dec 2026) | Outlines of 205 of the 227 Census 2011 towns shown, shown on the map only for the town that is pressed, in the list or on the map (the script also marks those towns `outline` in `places.geojson`; run it again after rebuilding that file). A town gets one only where the boundary's name is clearly its own; the other 22 are listed as having no outline | India-WRIS, Survey of India village boundaries (`Admin/Administrative_Data` layer 8) |
| `airmonitors.geojson`, `airmonitorareas.geojson`, `monitor_register.json` (`scripts/jharkhand/monitor_register.py`, 8 Dec 2026) | Air monitors of Jharkhand named in public records. Drawn as points (11): the 2 stations of the real-time feed; five manual NAMP stations with coordinates printed in the Dhanbad NCAP city action plan; three (Adityapur, Bistupur, Golmuri) with coordinates printed in the state board's Saraikela action plan; and Ranchi's manual station at Albert Ekka Chowk, the junction it is listed at. Tinted as an area, not a point: Pashchimi Singhbhum, whose one manual station (U.M. Office, Barajamda) has no published position. Register only, not drawn: the 10 Dhanbad Municipal Corporation monitors (NGT OA 687/2023) and the Digwadih station. No point is placed at a campus, locality or city centre (owner, 8 Dec 2026). "In the national feed" is the only status that is a published fact | CPCB real-time feed; CPCB NAMP list 19.11.2024 and manual monitoring data 2018; Dhanbad city action plan under NCAP; JSPCB action plan for the Saraikela industrial area; National Green Tribunal OA 687 of 2023; OpenStreetMap (Albert Ekka Chowk) |
| `city_plans.json`, `planunitoutlines.geojson` (`scripts/jharkhand/plan_units.py`, 9 Dec 2026; needs the three plan PDFs and `pdftotext`) | What the clean-air plans for Dhanbad (written 2019-20), Ranchi and Jamshedpur (JSPCB, September 2021) say, shown in the Air section of those three districts: the yearly PM10 line against the national limit of 60 (PRANA, nine financial years, typed from the city pages read in a browser on 8 Dec 2026); the monitors the plan lists, put beside the live-feed count in the profile; the places each plan names for traffic, dust, mining, brick kilns, crushers and industry; and the industrial units in Ranchi's Table 11 (85) and Jamshedpur's Table 11 (88), as printed, in groups of ours made from the printed product. The plans' own coordinates are not used (several are copied between firms, for example one point for Tata Power, ISWP and Steel Strips Wheels). Eleven units are tied to a mapped outline by name and by where it is (HEC and Usha Martin at Ranchi; TRF, Tata Tube, Tata Steel, Nuvoco and Tata Power at Jamshedpur) and can be shown on the map on request, one at a time, through the district page's highlight; Tata Pigments was left out because its address and its outline are about 3 km apart. Not shown: brick kilns and stone crushers by name (the plans give plot numbers only, and the lists are from 2021), source shares (model estimates), monthly tables | Comprehensive Clean Air Action Plans for Ranchi and Jamshedpur (JSPCB, September 2021); Action Plan for Dhanbad (Government of Jharkhand); PRANA, CPCB; OpenStreetMap outlines (ODbL) and the Global Energy Monitor outlines already in the pack |
| `station_status.json` (`scripts/jharkhand/station_status.py`, from `station_history.py`, 13 Nov 2026) | Our check of the hourly readings of the two Jharkhand stations in the real-time feed (Jorapokhar, Sardar Patel Nagar), 1 Nov 2025 on: per pollutant the days with readings, the days flagged by three checks (barely moved; same non-zero value for 12+ hours; exactly zero for 12+ hours), and the daily average for a small chart. Shown on the station's card as "Our check of its readings"; the limits (3% of the mean, 12 hours) are ours, no standard found. A flag is a prompt to look at the readings, never a statement that the monitor is faulty. The 7 stations at Asansol and Durgapur were run as a comparison and are not shipped | CPCB real-time feed via OpenAQ (hourly values) |
| `wind_rose_belt.json` (`scripts/jharkhand/wind_rose_belt.py`, from `belt_wind.py`, 13 Nov 2026) | How often the wind blew from each 5-degree direction over the Dhanbad-Jharia coalfield, for the whole year and each season, 2015 to Nov 2026, hours under 1 m/s left out. One ERA5 point (23.78 N, 86.43 E), a ~25 km grid, so the area's wind, not a reading at a mine. Used only by the Plan monitors card to say how often air moves from a coal site to a square; direction only | ERA5 reanalysis (ECMWF / Copernicus, CC BY 4.0) via Open-Meteo |
| `sensitive.geojson` (`scripts/jharkhand/sensitive_sites.py`, 13 Nov 2026) | Schools, colleges and hospitals (also clinics and doctors) in a box around Dhanbad district: 297 points (219 hospitals, 61 schools, 17 colleges). Volunteer-mapped, so partial; a place with none listed may still have one; a building outline is reduced to its first mapped node. Used only by the Plan monitors card; nothing is counted or summed | OpenStreetMap contributors (ODbL), Geofabrik eastern-zone extract |
| `sources_osm.geojson` | Mining and quarry areas, industrial land, and 6 power plants and 2 large works whose names and operators were checked (`CHECKED_SITES` in `build_layers.py`) | OpenStreetMap, Geofabrik eastern-zone extract, data as of 3 Nov 2026 |
| `roads_major.geojson` | Motorway, trunk, primary and secondary roads around Dhanbad | OpenStreetMap |
| `fires_firms_5d.geojson` | VIIRS heat detections over Jharkhand, 1–4 Nov 2026 (a snapshot, not live) | NASA FIRMS |
| `state_sources_osm.geojson`, `state_roads.geojson` | The same layers for all of Jharkhand, clipped to the state outline (1,373 mining and quarry areas, 712 industrial areas, 8 checked power plants; roads trunk to secondary) | OpenStreetMap, data as of 3 Nov 2026 |
| `district_profiles.json` | One profile per district for the map's district panel: area and forest (FSI ISFR 2023, area by Survey of India), population (Census 2011 A-02), highest point and median height (Copernicus DEM GLO-90, computed), heat detections (FIRMS), checked plants, public monitors; `null` (shown as NA) where no verified figure exists, e.g. mining area. Built by `scripts/jharkhand/district_profiles.py` from the tables in `data/jharkhand/sources/` | see `data/jharkhand/sources/README.md` |
| `state_{railways,rivers,water,forest,protected,places,builtup,facilities,transport,power,kilns,landmarks}.geojson` | Statewide base layers for every district (`osm_base` step): railways and sidings, stations and airports, rivers and canals, lakes and reservoirs, forest areas, the 12 protected areas (Betla NP + 11 WLS, matching the official list), towns and villages, built-up areas, schools and hospitals, power lines and substations, brick kilns, peaks, waterfalls and dams | OpenStreetMap, 3 Nov 2026 |
| `state_{dams,basins,majorrivers}.geojson`, `state_protected.geojson` (`wris` step) | Official water and conservation layers from India-WRIS (Central Water Commission / NWIC, Ministry of Jal Shakti), fetched by `scripts/jharkhand/wris_fetch.py` into `data/jharkhand/sources/wris/`: the 71 large dams of the National Register of Large Dams in the state (height, year, reservoir capacity, purpose, owner), the 8 CWC sub-basins covering the state, the 25 major rivers India-WRIS maps here (name and basin only: its free-text origin and tributary fields are partly outdated and are not shown), and the 12 notified wildlife sanctuaries and national parks (notification year, notified area). The protected layer replaces the volunteer-drawn outlines. India-WRIS publishes these openly; terms of reuse not separately confirmed, so each popup credits the source. | India-WRIS, fetched 6 Nov 2026 |
| `state_places_census.geojson` (served as `places.geojson`), `state_blocks.geojson`, `state_assembly.geojson`, `state_monitors.geojson`, `state_canals.geojson` (`wris_census` step) | More India-WRIS layers: the Census 2011 towns and 32,073 villages (positions and areas; replaces the volunteer-mapped places; `census_figures.py` then sets people, households, men and women from the Primary Census Abstract and drops one town the Census does not have, leaving 227 of 228 towns, Hesla being left out as misplaced); the 260 CD blocks, each joined by area to its Central Ground Water Board 2020 assessment (class, stage of extraction, net availability and draft in ham: 257 of 260 joined, 3 not assessed); the 81 assembly constituencies; 1,632 water monitoring stations (ground water level, water quality, rainfall, reservoir); 710 canals. Not taken: the district water-body atlas (its type and ownership codes are not documented in the service), the 2019 wetland polygons (137,000 in the state, too heavy), village boundaries (89,000 polygons) and minor-irrigation census points (107,000). | India-WRIS, fetched 6 Nov 2026 |
| `state_seismic.geojson`, `state_aquifers.geojson`, `village_details.json` (`wris_census` step) | India-WRIS earthquake zones (II to IV in the state), the Central Ground Water Board major-aquifer map (57 polygons, 13 rock types; fetched by bounding box and cut to the state, because the west of the state is tagged with neighbouring states in the source), and the Census 2011 village directory details per village (gram panchayat, nearest town, men and women, land use in hectares, drinking water sources), loaded by the app only when a village is clicked. The drought-prone-block classification was tried and left out: its block map is older than the current blocks and matched only 147 of 260. | India-WRIS, fetched 6 Nov 2026 |
| `state_coalmines.geojson`, `state_coalboundaries.geojson`, `state_coalplants.geojson` (`gem` step) | Global Energy Monitor's Global Coal Mine Tracker (Aug 2026): 151 Jharkhand coal mines (93 operating, 29 proposed, 15 mothballed, 2 shelved, 12 closed) with owner, capacity, output, type, coalfield and GEM's own location accuracy; the 13 mine boundaries GEM has for 9 of them (v1.0.2), each with its provenance note; and the Global Coal Plant Tracker (Jul 2026): the 15 Jharkhand coal power plants with owners and unit capacities. CC BY 4.0, credited on every popup. Not a complete mine list (mainly 1 Mtpa and up). Raw files are kept out of git (`data/jharkhand/sources/gem/README.md`). | Global Energy Monitor |
| `landcover_districts.json` + web `landcover_2021.png` | ESA WorldCover 2021 land cover, cut to the state (`landcover` step), and each district's class shares | ESA WorldCover 10 m v200 (CC BY 4.0) |
| (code only) `lib/waterUse.ts`, `components/map/context/waterUseCard.ts` | What the Follow-water trace is for, 9 Dec 2026: **Downstream** (villages, towns, lakes, dams, protected areas, mines, plants and yards within 1 km of the traced path, in the order the water reaches them, with their own Census 2011 figures) and **Upstream** (the same layers counted by centre point inside the catchment), a one-sentence summary at the top of the water card, and a "Where does water from here go? What drains into it?" button on the Around card (so any point, mine or plant can start it). A screening list of mapped features along a 90 m terrain path: not pollution, flooding or health. The 1 km corridor is a display choice, stated on the card. The 3D slab has its own water card and does not have these sections yet | the platform's own layers |
| web `terrain_slope.png`, `terrain_aspect.png` + `terrain_slope` / `terrain_aspect` in `rasters.json` (`terrain_slope_aspect.py`) | How steep the ground is and which way it faces, state-wide, drawn at about 180 m. FABDEM 30 m averaged to 90 m, Horn's method; steepness in the seven FAO (2006) Table 7 classes (the four flattest joined: under 2 %); aspect is the direction the ground falls towards, in 8 compass sectors, left out under 2 % slope and smoothed to the commonest direction in a 7 x 7 window (about 630 m). Checked 9 Dec 2026 against an independent calculation from the raw tiles: 97 % of 358 steep points within one sector. The same numbers are read in the browser for any point (`lib/terrainAt.ts`: Height and Ground tiles of the Around card, "The ground at this point" in the Follow-water card). An estimate from a model, not a survey | FABDEM V1-2, University of Bristol (CC BY-NC-SA 4.0); FAO Guidelines for soil description (2006) |
| web `terrain_wetness.png` + `terrain_wetness` in `rasters.json` (`terrain_wetness.py`, needs numba: run in a scratch environment) | Topographic Wetness Index ln(a / tan b) (Beven and Kirkby 1979), state-wide, drawn at about 180 m in equal classes of 2 index units (under 6 and 16 and over at the ends; no cut-offs of ours). FABDEM 30 m averaged to 90 m over the whole 5 x 5 degree block; depressions filled by Priority-Flood + epsilon (Barnes, Lehman and Mulla 2014); D-Infinity flow (Tarboton 1997) with true cell spacing in metres; specific catchment area = upslope area per metre of cell width; tan b floored at 0.001. Checked 9 Dec 2026: India-WRIS major river points median 22.9 (99 % at 12 or more), the 71 dams median 19.2, the state median 9.8, Parasnath summit 5.7. A relative index from terrain alone: not soil moisture, ground water or flooding; no dams, canals or drains; edge of the block cuts off outside drainage. Not used by the Follow-water tool (that stays D8) | FABDEM V1-2, University of Bristol (CC BY-NC-SA 4.0) |
| `district_climate.json` | Rain (annual, monthly, monsoon share) and wind (mean speed and prevailing direction by season, 8-sector rose) per district, ERA5 hourly 2015-2024 via the Open-Meteo archive API (`district_climate.py`). About a 30 km grid: area climate, not a town's weather | ECMWF / Copernicus ERA5 (CC BY 4.0); Open-Meteo |
| `sources/wri_gppd_jharkhand_area_plants.csv` | Power plants in the Jharkhand area from the WRI Global Power Plant Database v1.3 (built from the Central Electricity Authority list; capacity data about 2019-20). Used only for capacity (MW) of checked plants matched by exact name (`WRI_NAME`); Bokaro (split entries), Godda and North Karanpura (newer than the release) and Raghunathpur (not listed) get none | WRI, CC BY 4.0 |
| `openaq_locations.json` | Every OpenAQ location in the Jharkhand box, for station matching | OpenAQ v3 |
| `preview.html` | A standalone map of the layers (`#state` and `#dhanbad` views) | — |

The web app serves a state pack from `web/public/city-packs/jharkhand/`, built by the `pack` step:
the state layers plus the Dhanbad-area features just across the West Bengal border (Santaldih,
Raghunathpur, Panchet and Maithon). On `/map` with Dhanbad–Jharia selected, the "Jharkhand" and
"Dhanbad–Jharia" buttons switch between the state view and the coalfield.

Preview: from `data/jharkhand/processed/`, run `python3 -m http.server 8765` and open
`http://127.0.0.1:8765/preview.html#state` or `#dhanbad`.

Rebuild: from `ingest/`, `.venv/bin/python scripts/jharkhand/build_layers.py all` (needs
`DATA_GOV_API_KEY`, `OPENAQ_API_KEY`, `FIRMS_MAP_KEY` in `ingest/.env`, and for the `osm` step the
Geofabrik file at `ingest/data/osm/eastern-zone-latest.osm.pbf`, about 250 MB). Downloads go to the
gitignored `ingest/data/`.

## Facts the layers rest on

- Only **2 Jharkhand stations** are on CPCB's real-time feed (data.gov.in and OpenAQ agree, 5 Nov 2026):
  Tata Stadium, Jorapokhar and Sardar Patel Nagar, Dhanbad. Pathardih, listed in CPCB bulletins, is in
  neither feed.
- Jharkhand also has **10 manual (NAMP) stations**: Dhanbad 3, Jharia 1, Sindri 1, Jamshedpur 2,
  Ranchi 1, Saraikela 1, Barajamda 1. They publish no daily data and have no coordinates in the list.
- JSPCB tendered **15 continuous stations** (Dec 2025), none in Dhanbad district. Counts are by district;
  no site coordinates exist yet.
- Asansol (4) and Durgapur (4) stations report reliably and are the calibration-reference candidates.
- Of 190 fire detections inside Jharkhand in the 5 days to 5 Nov 2026, 121 were in Dhanbad district.

## Decisions already made

- **Map unit: a 3 km grid** over Dhanbad district, not wards. Open ward boundaries for Dhanbad Municipal
  Corporation were not found. 3 km gives 265 cells, the same as Delhi's 265 wards; the ingest service
  fetches weather per unit, so a 2 km grid (571 cells) would double that load. Swap to wards if the
  municipal corporation shares its ward map.
- **Reference stations** for calibration are Asansol's, not Jorapokhar, whose NO₂ fails our checks.
- **Public data only.** No secrets in the repo; keys live in `ingest/.env` and `web/.env.local`.

## Known limits

- **City wards: none available.** No Jharkhand municipal ward boundaries are published as GIS (checked Nov 2026:
  no official download, none in Datameet's Municipal_Spatial_Data, no admin_level 10 boundaries in OpenStreetMap).
  OSM has 1,926 village boundaries (admin_level 9), almost all in Sahibganj (1,685), so they are not shown.
  Ward maps would have to come from the Urban Development & Housing Department or each urban local body.
- Night lights are NASA's 2016 Black Marble, the latest global composite served as map tiles.

- OpenStreetMap is volunteer-mapped and incomplete. The 196 mining and quarry shapes are mapped areas, not
  a count of mines, and not BCCL/CMPDI lease boundaries. Never quote these counts as official figures.
- Statewide, Mahadev Prasad STPP is left off because its current owner could not be confirmed, and so
  are dams, solar mini-grids and small works.
- Power plants and works: only those on `CHECKED_SITES` are kept. Dropped on 5 Nov 2026: 10 unnamed
  power-plant features, "BCCL Powerhouse" and "Bokaro Works Power Plant" (identity or status not
  confirmed), PDIL (not confirmed) and a small engineering workshop. Add a site only after checking it
  against the operator or the Central Electricity Authority.
- FIRMS points are heat detections (375 m pixels), not fire areas. In the coalfield they can be surface
  coal fires, industrial heat (coke ovens, steel) or open burning. The official Jharia coal-fire maps are
  NRSC/ISRO's, made quarterly for BCCL and CMPDI under the October 2025 MoU; quote fire areas only from those.
- No block layer. geoBoundaries ADM3 has 11 Census-era blocks for Dhanbad (e.g. Jharia-Cum-Jorapokhar-Cum-
  Sindri); the district now has 10 (Dhanbad, Baghmara, Nirsa, Topchanchi, Tundi, Purbi Tundi, Gobindpur,
  Baliapur, Egarkund, Kaliasole; dhanbad.nic.in). No official block boundaries are published for
  download. Add blocks only from Survey of India or JSAC.
- District outlines are fused from three open datasets (Datameet India district map / Census 2011, CC BY 2.5 India; OpenStreetMap, ODbL; geoBoundaries ADM2): per district, whichever version best matches the official area, then repaired at the seams (`_fused_districts` in `build_layers.py`). Two checks: the area, and 42 towns whose district is certain (`TEST_TOWNS`). The area yardstick is ISFR 2023 (Survey of India calculated areas) except Kodarma and Hazaribagh (`AREA_CHECK_OVERRIDES`): ISFR lists 2,540 and 3,555 km2 but the districts' own websites give 1,655.61 and 4,302 (Hazaribagh also in the CGWB 2011 profile), and OpenStreetMap's borders match the websites (1,661 and 4,387). Using ISFR for those two had pushed the borders the wrong way and put Barkatha, Chalkusa and Chauparan blocks (Hazaribagh) in Kodarma; found 6 Nov 2026 by comparing against OSM's 260 block boundaries (`admin_level 6`). Result: mean area error 0.9%, largest Sahibganj +4.1%, Hazaribagh +3.2%, Godda +2.3%; all 42 towns in the right district. Both ISFR and the websites are government figures that disagree, so the profile shows the website figure for those two with a note. A district can still match in area and have a slightly wrong shape; Survey of India's own file would settle it. Use it before any
  official or printed map.

## Pending (10 Nov 2026; replaces the old Delhi-to-Dhanbad list that stood here)

**Needs a decision from the owner**
1. **District profile figures we calculate ourselves: decided 10 Nov 2026 ("label them estimated if they help build a premise").** Kept and labelled "estimate" (with "calculated by Vayu Gati, not an official figure" in the source line): winter and monsoon wind direction, average winter wind speed, yearly rainfall and the monsoon share (ERA5), and the built-up share (ESA WorldCover), because they carry the air and exposure story: where smoke goes, when rain clears it, how built-up the area is. Removed from the profile card, the assistant's facts and its ranking, and the state overview: highest point and typical height, tree cover, cropland and water percentages (no premise rests on them; tree cover duplicated the published FSI forest cover with a different definition) and the land cover chart and relief bar. The data stays in `district_profiles.json`; the map layers still show land cover and elevation. Published fields unchanged: area, population, forest cover, ground water stage, monitor counts. Easy to flip: the lists are `FIELD_DEFS` in `web/src/lib/jhFacts.ts` and `FIELDS` in `ingest/app/jh_assistant.py`.
2. **Which of three pledges to make for the public**: Hindi and local languages, a phone-first layout (the side column and the dense layers card are wide-screen designs), and a capacity and cost plan for the assistant (20 questions a visitor and 100 in all an hour in production).

**Needs an action outside the code**
- Letters and requests: JSAC, the Department of Mines (drafted), the Education Project Council for school coordinates, and MuTBriK or JSPCB for the brick kiln lists (not drafted).
- Earth Engine quota: checked, 9.88% of the month used (see `docs/EARTH_ENGINE_PLAN.md`).
- Check that the Vercel deployment of the last push finished, and that the hosted assistant service allows the site's origin (`ALLOWED_ORIGINS`).
- Re-check every licence before a public or commercial launch (Esri and EOX imagery, JRC, the Global Flood Database is non-commercial, FABDEM is non-commercial, Landsat and MODIS are open).

**Data not yet added** (from the roadmap): IMD district rainfall and temperature, CPCB water quality, GSI geology and minerals, Bhuvan 1:50,000 land cover, a landslide hazard source.

**Small known gaps:** about 90 GEM placements are left out as approximate; brick kiln completeness is unchecked; the frame rate of the tree cover time-lapse on a real GPU has not been measured (the tests run on software rendering); the superseded water files (`water_change.py`, `water_start.png`, `water_end.png`, the `water_change` entry of `rasters.json`) are kept only for the record.

## Rules for cloud sessions

- Do not write to the production database, and never use the Supabase service key.
- Keep Delhi working; it is live data.
- Work on a branch and open a pull request.


## The map assistant ("Ask the map")

A chat panel on the Jharkhand map (bottom-left). It is grounded by design:

- **Language only.** `ingest/app/jh_assistant.py` has Claude turn a message (plus the last few turns) into at most
  three typed actions: `set_layers`, `go_to` (state, district or place), `facts` (one district, chosen fields),
  `rank` (all districts by one field) or `unsupported`. Model: `JH_ASSISTANT_MODEL` (default `claude-haiku-5-5`).
  Endpoint `POST /jharkhand/ask`, public and rate limited with the GeoAI budget (20 per IP per hour).
- **The model never states a figure.** Every number is read by the browser from `district_profiles.json`
  (`web/src/lib/jhFacts.ts`) and shown with its source. The server rejects any reply wording that contains a digit.
- **Validation** (second gate, `validate()`): layer keys must be ones the client sent; districts must be one of the
  24 (Census spelling, with aliases); places must resolve to a real place in `places.geojson`, and the server, not the
  model, supplies the coordinates.
- **No air-quality answers.** The map holds no readings; the assistant says so and offers likely-source layers
  (mines, industry, power, kilns, heat detections, rail, roads) instead.
- Needs `ANTHROPIC_API_KEY` in `ingest/.env` and the web pack files readable at `JH_PACK_DIR` (default
  `web/public/city-packs/jharkhand`). Tests: `ingest/tests/test_jh_assistant.py`, `web/src/lib/jhFacts.test.ts`.
- Limits: it cannot chain on an arbitrary result beyond `open_top`; it holds no air-quality readings, and no counts, rankings or
  "near" searches on volunteer-mapped features (see the standard below).

## Data still to request (checked 6 Nov 2026)

- **Coal mines with names and owners.** Global Energy Monitor's tracker is used for the mines it places exactly (91 of 151;
  see the Standard). Official sources checked 7 Nov 2026: data.gov.in has a table of 42 captive and commercial coal mines
  under production (allottee and capacity, Rajya Sabha answer of 25 Nov 2024) without state or coordinates, so it cannot be
  mapped but agrees with the tracker's owners where they overlap; the Ministry of Coal lists blocks for auction without
  coordinates; the Coal Directory is image-only. The official lease and project lists are held by Coal India subsidiaries
  (BCCL, CCL, ECL) and CMPDI.
- **Industries.** CPCB / JSPCB lists of highly polluting industry categories (consent records).
- **Coal-fire map of Jharia.** NRSC/ISRO, quarterly under the October 2025 MoU with BCCL and CMPDI.
- **District poverty / clean cooking fuel.** NITI's district MPI was not found as a download; NFHS-5 district fact sheets
  (IIPS) report clean cooking fuel by district.
- **Municipal wards, blocks, villages** (see above).

## Standard: what the platform does not show (decided 6 Nov 2026)

A figure, ranking or shape appears only if its source is authoritative and complete enough to support it. Removed
for that reason, with the code and data deleted:

- **Counts and rankings of volunteer-mapped features** (schools, hospitals, kilns, mines, stations ...): mapping is
  incomplete and uneven across districts (Simdega had 1 mapped school), so a count or "which district has the most"
  would show mapping effort, not reality. The layers stay on the map as visuals with their caveats.
- **"What is within N km of a place" counts**, built on the same data.
- **People living near mapped sources** (WorldPop x mapped mines/kilns): the sites are incomplete, quarries were mixed
  with mines, and WorldPop's state total (40.0 million) does not match the Census (33.0 million). Revisit with an
  official coal-mine list and Census-scaled population.
- **Generated 3 km town grids**: they were not data, and Jharkhand's real ward boundaries are not published.
- **The 5-day heat-detection count per district**: too short a window to compare districts. The dots and the
  day-by-day player remain on the map.

The assistant is told the same: for these it answers that they are incomplete and offers the layer instead.


## Default layers (6 Nov 2026)

On at first: state and district outlines, land cover (ESA WorldCover), major rivers and river basins (India-WRIS),
protected areas (India-WRIS), towns and villages (Census 2011). Rule: a default layer is complete for the whole state, from an
authoritative source, and teaches one basic fact about it (how it is divided, what covers it, where water flows, what is
protected, where people live). Heat detections (a changing snapshot), mines, kilns, roads, railways, power, schools,
night lights (2016) and the volunteer-mapped streams start off. Towns and villages are now the Census 2011 lists.

## Map overlap rules (7 Nov 2026)

- **Basemap de-duplication.** A basemap feature class is hidden while the same class is drawn from our data (town names,
  roads, rail, mapped streams and lakes, parks, forest shading, peaks, contours, borders), and comes back when ours is
  switched off. Shops, trails and similar basemap points are always hidden. Rules: `BASEMAP_RULES` in `CityContextLayers.tsx`.
- **Full-map pictures are exclusive.** Satellite, land cover and night lights cover each other; switching one on switches
  the others off (`normalizeBaseImages`).
- **Towns by size.** Dots and names appear by population as you zoom: 100,000 and over from the start, 30,000 and over
  from zoom 8, all from zoom 9.5; the bigger town keeps its name when names collide.
- **Clicks.** The feature under the pointer wins; the district shading only takes the click when nothing else is there.

## Credits (7 Nov 2026)

A strip along the bottom of the map names every source in use, so nothing is shown without its credit: first the map's own
credits (read from the tile sources, so they follow the basemap: MapTiler and OpenStreetMap contributors, or Esri when no key is
set; satellite and night-lights credits as well), MapLibre, then the sources of each layer that is switched on (India-WRIS, CGWB,
ESA WorldCover, Global Energy Monitor, ...), and the district-profile sources while a district is open. The per-layer
list is `CONTEXT_SOURCES` in `web/src/lib/contextLayers.ts`: a new layer needs an entry there (a test enforces it).
Licences to keep: OpenStreetMap (ODbL, credit "OpenStreetMap contributors"), MapTiler (credit and a valid key for the
domain), ESA WorldCover, geoBoundaries, WRI Global Power Plant Database and Global Energy Monitor (all CC BY 4.0).

## Weather in the header (7 Nov 2026)

On the Jharkhand map the header shows temperature and humidity for the whole state (the median of the 24 districts) or, once
a district is open, for that district's centre. Source: Open-Meteo (open-meteo.com, CC BY 4.0), a weather-model value, not a
thermometer reading, fetched in one request for all districts and reused for 10 minutes (`web/src/lib/jhWeather.ts`).
Other cities keep the ward-based figure (MET Norway through the ingest service). Credited in the sources strip.

## Credibility rule (7 Nov 2026)

A fact is shown only if it can be stated without a mistake: an official source, or a research data set that cites its
sources, and then only the records it is confident about. Applied so far:

- Global Energy Monitor coal mines and plants: only positions rated Exact are drawn (91 of 151 mines; all 15 plants); 60
  mines rated Approximate (seen 5 to 24 km from any mapped mine) and 2 with coordinates outside the state are left out.
- Removed as incomplete and easily read as the whole picture: mapped forest (use land cover and ISFR), mapped built-up
  areas (use land cover), schools and hospitals (246 schools against tens of thousands) and brick kilns.
- Removed (7 Nov 2026): the OpenStreetMap mining, quarry and industrial areas (1,405 and 729 shapes, almost none named,
  no owners, large parts of the coalfields missing). The pack's `sources.geojson` now holds only the 13 checked power
  plants and works.
- Removed (9 Nov 2026): the map layer "Power plants and large works (checked)" built from `sources.geojson`: 8 of its 11 plants
  repeat the Global Energy Monitor coal plants layer (which has owners, units and 3D columns), 3 lie outside Jharkhand, and the 2
  works (ACC Sindri, HURL Sindri) are too few to stand for large works. `sources.geojson` is kept only as input for the district
  profiles (`district_profiles.py`); the map no longer loads it.
- Kept with their source named, because what they show is physical and not a count: roads of the main classes,
  railways, power lines, streams, peaks and waterfalls.

## MapTiler request budget (9 Nov 2026)

The free plan allows 100,000 requests a month per account; the main key ran out on 7-8 Nov 2026 (see `chooseMaptilerKey` in
`web/src/lib/basemaps.ts` for the backup key). Rules so the quota lasts:

- Tests run on a dev server with both keys empty (`VITE_MAPTILER_KEY= VITE_MAPTILER_KEY_BACKUP= npx vite --port 5174`), never on the keyed one.
- No automatic loading of other basemaps (the old prefetch started four hidden maps on every Map page visit; removed).
- Elevation tiles stop at zoom 12 (the model is about 30 m; zoom 13 and 14 are 4 and 16 times the tiles for the same data).
- Satellite tiles are used at their own 512 px size (declaring 256 fetched four times the tiles).
- Maps do not re-request tiles only because their cache time ran out (`refreshExpiredTiles: false`).
- Background polling (ingest health, header weather) pauses while the browser tab is hidden.
- The key is checked once per tab session. Every key is restricted to the site's own addresses in MapTiler.
- The data files of the city pack (`/city-packs/`) are cached by the browser for a day (`web/vercel.json`), so a returning visitor
  does not re-request them. After changing a file in place, allow a day for old copies to expire (or give the file a new name).
- Heavy layers load only when first switched on: PMGSY facilities (0.35 MB compressed), surface water image (1.8 MB), months-with-water image (0.8 MB), population image (0.3 MB),
  water bodies by block (30 KB counts file; the block outlines are already loaded).
- The satellite water picture (surface water over time; the months-with-water picture was removed on 25 Nov 2026) have a coarser copy for zoomed-out views (`*_lo.png`,
  360 m, highest value per block): below zoom 10.5 the 90 m picture is thinner than a screen pixel and thin rivers drop out. Rivers are
  therefore drawn wider than they are when zoomed out. Built by `open_rasters.py` (`image_lo` in `rasters.json`).

## Layer changes of 9 Nov 2026

Removed: heat detections, schools and colleges, health facilities (PMGSY). Changed: population density is the Census 2011 by district
(`districts.geojson` carries `pop2011` and `density2011`, built by `district_density.py`); blocks are the 264 CGWB 2025 assessment units
with ground water status (`blocks_2025.py`; this also re-runs from `build_layers.py pack`, together with the named-only OpenStreetMap
water and the water body counts, so a pack rebuild no longer overwrites them); district profiles use FABDEM for heights, the 2025
ground water and the Global Energy Monitor coal plants. Layers: 32.

10 Nov 2026: added "Mines and quarries (all minerals)" (`mining.geojson`, 1,490 outlines coloured by mineral: Maus et al. 2022 satellite outlines plus OpenStreetMap shapes, built by `osm_mines.py` and `mining_footprints.py`, re-run by `build_layers.py pack`; loaded when first switched on, 0.7 MB). Also "Brick yards and clay pits (OpenStreetMap, partial)" (`brickyards.geojson` 449 points and `claypits.geojson` 1,030 outlines loaded on first switch-on, `brick_yards.py`) and "Iron ore mines (Global Energy Monitor)" (`ironmines.geojson`, 13 points, `gem_iron_mines.py`). The mines layer is now 467 outlines (clay pits moved to the brick layer). Also "Steel plants (Global Energy Monitor)" (`steelplants.geojson`, 8 exactly placed plants of the 12 in the Global Iron and Steel Tracker, Sept 2026, CC BY 4.0, `gem_steel_plants.py`; operating or planned, capacities, coke and sinter capacity). Also "Cement plants (Global Energy Monitor)" (`cementplants.geojson`, 6 exact of 7, Global Cement and Concrete Tracker July 2026, `gem_cement_plants.py`) and "Solar and hydro plants (Global Energy Monitor)" (`renewables.geojson`, 15 exact plants of the Global Integrated Power Tracker Sept 2026, 14 approximate left out, `gem_power_plants.py`); all GEM files are CC BY 4.0 (About sheets). Layers: 38.

## Map provider: "smart" (default), 9 Nov 2026

`VITE_BASEMAP_PROVIDER` has three values (code in `web/src/lib/basemaps.ts`, `prepareStyle`):

- **smart (default).** MapTiler stays where its quality shows: the street maps (dataviz, dataviz-dark, outdoor-v2, backdrop, hybrid),
  satellite imagery and contour lines. Everything that only costs requests goes elsewhere or is not fetched:
  1. Terrain heights (our hill shading, elevation colours, 3D, point heights) come from AWS Terrain Tiles, free (checked against published
     peak heights on 9 Nov 2026: Parasnath 1,338 m at the point against about 1,350 to 1,365 published; Ranchi 641 to 651 m against about 650).
  2. MapTiler's own style (outdoor-v2, backdrop) also pulls its hill-shading heights from MapTiler; `prepareStyle` points that source at
     the same free AWS tiles (the hill shade looks the same, nothing is requested from MapTiler for it).
  3. While satellite is on, the style's own layers underneath are switched off (they are fully covered), so their tiles are not fetched
     (`syncBasemap` in `context/layers.ts`, using the `vg:basemap` flag `prepareStyle` puts on the style's layers).
  4. Satellite stops at zoom 18 (`SATELLITE_MAX_ZOOM`): deeper levels are the same pixels enlarged at 4 times the requests per step.
  5. Without an accepted MapTiler key the street map is OpenFreeMap (not the grey Esri canvas). Satellite is Esri World Imagery in every case (8 Dec 2026: MapTiler's pictures were much hazier); on fine computer screens its squares are declared 128 px so they are not stretched.
- **free.** OpenFreeMap street map plus AWS terrain; MapTiler only for contours. Smallest quota use, plainer street map.
- **maptiler.** Everything from MapTiler, as before the trial (the most requests).

Measured with `web/scripts/request-profile.mjs` (counts requests while answering MapTiler from saved copies, so it costs no quota), on one
journey: page load, pan and zoom across Dhanbad, Ranchi and Jamshedpur, satellite at zoom 14 and 16, relief and elevation colours and a 3D tilt.

| Step | maptiler (before) | smart |
|---|---|---|
| Page load | 39 | 29 |
| Pan and zoom tour | 87 | 58 |
| Satellite, zoom 14 and 16 | 51 | 15 |
| Relief, elevation colours, 3D | 266 | 75 |
| **MapTiler requests in all** | **443** | **177** (-60%) |

The free providers (AWS terrain, plus OpenFreeMap or Esri when used) have no quota. Esri World Imagery terms for a public site are not
fully confirmed (checked 10 Dec 2026): the item page says the layer is "licensed under the Esri Master License Agreement", not for exporting tiles
for offline use, with the credit "Esri, Vantor, Earthstar Geographics, and the GIS User Community" (shown on the map and in the sources strip). Esri's own pages
require that credit on or near the map; none says whether keyless access to the tile service is covered for a public site. Open: confirm with Esri,
or, to make the use clearly licensed, register a free ArcGIS Location Platform account and use its key (the owner has not asked for a sign-up, so not done). EOX Sentinel-2 cloudless (10 m, CC BY-NC-SA 4.0) is a possible fallback, not wired in.

## "Around this site" (10 Nov 2026, wording revised the same day)

Click a mine, plant, steel works, cement plant, brick yard or mine outline and press "What is near this site?" in its popup. A tab of the
dock ("Near this site") opens, the map fits a dashed circle (2, 5 or 10 km; 5 by default) in the free space, and the card lists, in plain words,
what the platform's own layers hold inside it, with the source named under each part: towns and villages whose centre points lie in the circle,
each with its own Census 2011 population (no total is added up: a sum of whole places would read as "people near the site"); named rivers,
lakes and large dams; national parks and sanctuaries; other mapped mines, plants and yards (names and distances, never totals: those maps are
incomplete); and the ground water block with its published CGWB 2025 status. Distances are straight-line and always say "about"; the card says
what they are measured from (the site's marker, or the middle of an outline) and that it is not a health or pollution assessment. Rule (owner,
10 Nov 2026): show published facts with their source, say what is approximate, and do not show figures we calculate ourselves (so the first
version's population total and land cover percentages were removed). With a district open, only features whose nearest point is inside it are used.
Code: `web/src/lib/nearSite.ts` (pure, 12 unit tests), `context/nearSite.ts` (data loading, circle, card), the dock tab in `ViewControl.ts`;
`test:map` has 8 checks for it.

## Time slider: tree cover loss 2001 to 2025 (10 Nov 2026)

> **Changed later on 10 Nov 2026 (see "Earth Engine pictures by year" below):** the yearly bars and the km2 figures described here were removed (Global Forest Watch: data before 2015 are not consistent with later years); the satellite comparison now starts in 2000 (Landsat).

Layer "Tree cover loss 2001-2025 (time-lapse)" in the group "Change over time". Switching it on shows a time bar at the bottom of the map: a play
button, a scrubber drawn as the yearly loss (the bars are lit up to the play head), the year in large figures, a running total and a speed button
(Slow, Normal, Fast = 0.7, 1.4 and 2.8 years a second; it starts Slow, so the 25 years take about 36 seconds), and buttons that fly to where most of the loss is (the whole state, West Singhbhum, Godda). It plays once by itself the first time (not when the system asks for less motion), pauses when you
drag or press a key (arrows step a year, Shift a tenth, Home and End jump, Space plays), and counts the open district's own figures when one is open.

**Smoothness.** The picture is drawn on the GPU by a MapLibre custom layer (`context/timeLayer.ts`): one byte-per-block texture of the year of
loss plus a coarse stack of cumulative shares for zoomed-out views (below zoom 8.6; a blend to zoom 9.6). The fragment shader decides from the
time what is lost, fading each block in during its year with a short bright flash; moving the time costs one uniform, so scrubbing and playing
are smooth at any zoom and nothing is re-uploaded. The play head is pure state (`lib/timeline.ts`, 8 tests) advanced from requestAnimationFrame
only while playing, with the step capped at 100 ms so a stalled tab does not jump. Works in 3D (checked), under the district cover.
In headless Chrome with software rendering the layer adds about 17 ms a frame at state zoom and nothing at district zoom; real GPUs were not measured.

**Data** (`ingest/scripts/jharkhand/forest_time.py`): Hansen et al. 2013 / Global Forest Watch, GFC-2025-v1.13, 30 m, CC BY 4.0; loss year
(19 MB) and tree cover 2000 (243 MB) for the tile 30N 80E, downloaded to data/jharkhand/sources/hansen/ (git-ignored). Forest means 10% or
more canopy in 2000 (the FAO and India forest definition): the usual 30% cut keeps only about 7% of Jharkhand as forest because its dry forests are
mostly under 30% canopy. That gives 11,650 km2 of tree cover in 2000 (14.6% of the state; the Forest Survey of India 2023 counts 29.8% as forest cover
including open forest, and Hansen tracks its dense forest: 12,300 km2 very dense and moderately dense). Loss 2001-2025 is about 94 km2, in the yearly
figures estimated from 30 m pixels (the bar shows them rounded, with "about" and "satellite estimate"); "loss" is any stand-replacing clearing (felling, mining, fire, harvest), regrowth is not netted off. The picture
(0.65 MB, `forest_time.zbin`) is generalised to 3 x 3 pixels (about 90 m; a block is lost when 2 of 9 pixels are), so it shows more area than
the figures. `.zbin` is gzip; the odd extension keeps servers from adding Content-Encoding (Vite does for `.gz`, which broke the fetch).
**What it shows:** West Singhbhum (the Saranda iron ore belt) holds 47.8 of the 94 km2 (51%), far more than any other district,
then Godda (11 km2, the Rajmahal hills) and Latehar (6 km2). Checked: the loss lies on the mining belt of Gua, Kiriburu and Noamundi.

**Making the change visible (10 Nov 2026, after the owner's feedback that it was too fast and the change could not be seen).** The loss is small
against the state (about 95 of 79,700 km2), so at state zoom it is a few pixels. The shader therefore (1) draws loss about 2 screen pixels wider
than it is when zoomed out, so a small patch is still a visible dot (the figures are not changed; only how it is drawn), (2) dims the standing
forest so the loss stands out, (3) puts a yellow glow around loss from the last year or so, which fades over about a year and a half, so the
eye follows where it is happening, and (4) states the current year's own loss next to the running total. Checked on screenshots at state and
district zoom.

**Second revision (10 Nov 2026, after "I could not understand what the problem actually is").** The rainbow of year colours and the dilated yellow
confetti were removed: the layer now has three colours, green for tree cover that stood in 2000, pink for loss since (not red: red against green is
the hardest pair for colour-blind viewers, and red was too close to the rust of the iron ore mines), and amber for loss of the last year or so
(new loss starts amber and turns pink over about a year and a half). A pale wash over the base map keeps its own colours from competing. The bar says
in one plain sentence what the colours mean and that most of the green is still standing; the place buttons (whole state, West Singhbhum, Godda) add
a sentence on where you are; "Show mines" puts the mines and quarries on top of the loss (the loss layer is now low in the stack, under the other layers),
so the viewer can see the loss beside the mines instead of being told. A second view of the same bar plays real satellite pictures by year, 2016 to
2025: the Sentinel-2 cloudless mosaics of EOX (10 m, CC BY-NC-SA 4.0, `context/satYears.ts`), one raster layer per year with the next year fading in
over it; only two or three years are shown (and so requested) at a time. Nothing like it is ready-made for 2001 to 2015 (checked: EOX starts in 2016,
NASA GIBS Landsat annual composites cover the USA only). Each year's picture is a cloud-free mosaic of that year's images, so colours and season differ
a little between years, and the bar says so. Example: the Noamundi iron ore pit is visibly larger in the 2025 picture than in 2016.

**Two more views (10 Nov 2026).** "Just this year" (loss map): only the loss of the year shown is drawn at full strength, with its amber glow; loss from earlier
years is faint, so the eye sees where it happened that year (shader uniform `u_only`; the coarse state view fades one year's layer into the next).
"Compare two years" (third tab): the main map shows the later satellite year and a look-alike second map (`context/satCompare.ts`), clipped with CSS to the
left of a draggable handle, shows the earlier year; it follows the main camera on every move, is covered outside the state or open district like the main
map, and the two years are chosen with two pickers (2016 to 2025). Dragging only moves the clip, so it is smooth. Tests: 6 more browser checks (65 in all).

**Year-by-year satellite playback removed (10 Nov 2026, owner's call).** A before-and-after comparison shows the change better than playing ten satellite
pictures, and it requests far fewer tiles (one picture on the main map and one on the look-alike map, instead of two or three years fading). The bar now
has two views: the loss time-lapse (with "Just this year") and "Compare satellite pictures" (any two years, 2016 to 2025). `satYears.ts` keeps one raster layer
per year but shows only the later year of the comparison; the earlier year is the look-alike map. Preference noted: for future datasets, prefer a comparison of
two moments to an animation of every year, unless the data is itself a map of change (as the loss map is).

**Comparison fixes (10 Nov 2026, from the owner's screenshot: "from here there is no going out").** The left picture (a second map) had been drawn above
the layers card and the legend, so they could not be reached. It now sits underneath every control. Also: a visible close button (x) and Esc leave the view;
while two pictures are compared every other layer is put aside (the left side is a plain second map, so a layer left on would show on the right side only,
as land cover and village names did in the screenshot) and comes back checked as before; the mines and quarries are drawn on both sides; and mines are on by
default whenever the time view is switched on (the bar's button hides them). The two year labels sit beside the dividing line. 71 browser checks.

## Surface water: before and after (10 Nov 2026)

> **Superseded on 10 Nov 2026 (see "Earth Engine pictures by year" below):** the comparison now takes any two of six years (1990 to 2021) from Earth Engine instead of the "start of the record" transitions. `water_change.py`, `water_start.png`, `water_end.png` and the `water_change` entry of `rasters.json` are no longer used by the app (kept for the record and the test); the dams and the permanent-water-only rule still hold.

Layer "Surface water: before and after (JRC)", second layer of the group "Change over time". Same drag-line comparison as the satellite pictures (the main map
shows the right side, a look-alike map the left), with its own card (`context/waterBar.ts`): what the sides are, what the colours mean, buttons that fly to the
Chandil (1992) and Panchkhero (2014) dams, and the limits. Both sides get an identical plain background, district lines, dam names with the year each was completed
(National Register of Large Dams) and the larger towns, so only the water differs (`context/waterChange.ts`). Other layers are put aside while it is open and come back
after; only one time view (this, or tree cover loss) is open at a time.

**Why not any two years.** JRC publishes the yearly classification maps only for the last year of each release; the earlier years exist only in Google Earth Engine
(checked 10 Nov 2026: `downloads2021/yearly/` holds 2021 alone; there are no yearly web tiles). What is published as files is the *transitions* product: how each 30 m
pixel changed between the first and the last year of the 1984-2021 record. So the comparison is "start of the record" (1984 at the earliest, earlier in some places than
others) against 2021.

**Permanent water only.** JRC warns that the early record has few satellite looks, in India especially, so seasonal water "appears" because it is better observed (3.5 million
pixels are "new seasonal" against 2.5 million "seasonal" in the Jharkhand frame). Permanent water is seen in most looks and is reliable at both ends. Checked against the
Dams register (test in `ingest/tests/test_water_change.py`): dams built before 1984 are permanent water at both ends (Tilaiya 6,939 px, Konar 13,108, Maithon 11,811 within 3 km,
with almost none new), and every dam completed since 1992 that could be tested shows new permanent water (Chandil 1992: 8,090 px, Kansjore 1996: 3,566, Dhansingtoli 2009:
1,443, Panchkhero 2014: 3,193, Bhairwa 2016: 1,477). Colours: deep blue permanent at both ends; turquoise new permanent water; mint seasonal then, permanent now; orange permanent
then, no longer water; yellow permanent then, only seasonal now (a reservoir drawn down, or a river that moved). Along big rivers (the Ganga in the north-east) turquoise and orange
mostly show the channel moving. No area figure is made from these pictures.

Build: `ingest/scripts/jharkhand/water_change.py` (reads `gsw_transitions_80E_30N.tif`, 43 MB, git-ignored; writes `water_start.png`, `water_end.png`, `water_places.geojson` and
the `water_change` entry of `rasters.json`; `open_rasters.py` now keeps entries it does not rebuild). 7 more browser checks (78 in all).

## Earth Engine pictures by year (10 Nov 2026)

Plan, order and go / no-go rules: `docs/EARTH_ENGINE_PLAN.md`. Earth Engine is a workshop (scripts run on the owner's machine, the results are static files); the site never calls it. Project `auto-poster-503714`, non-commercial, Community tier.

**One engine for every "compare two years" view** (`context/yearPics.ts`, `yearTopics.ts`, `yearScene.ts`, `yearBar.ts`, and `ViewControl.syncYearView`). A topic is a manifest (`<topic>.json`: the years, the pieces with their corners, the source) plus the picture files (`<topic>/<piece>_<year>.<ext>`), cut into the nine pieces of a 3 x 3 grid over the state (Web Mercator, so they land where they belong between their corners). `yearTopics.ts` holds only words, colours and places. Layers in the group "Change over time": tree cover loss (the time bar), **surface water**, **night lights**, **built-up area** (one at a time; the others are put aside while one is open). The card has two year pickers, a key, places to fly to, a note per year, the limits, an arrow that folds it down to a pill and a close button. Shared build code: `ee_pieces.py`.

**Satellite pictures back to 2000** (`ee_landsat.py`, `context/landsat.ts`, the "Compare satellite pictures" tab). USGS Landsat 5, 7, 8 and 9 collection 2 level 2 (public domain), one dry season (1 Nov of the year before to 31 Mar) per year: 2000, 2005, 2010, 2015, 2020, 2025. The state in nine 100 m pieces at every zoom, and 30 m close-ups from zoom 8.5 of four mining areas (Saranda; Jharia and Dhanbad; Karanpura and Hazaribagh; Ramgarh and Bokaro; Rajmahal). 65 MB for six years; a visitor loads only the years chosen. The tab also offers Sentinel-2 (EOX) for 2016, 2020 and 2025. Colours differ a little between years (different satellites, different seasons): the panel says to look at shapes, not tone. Memory notes: one big request fails ("User memory limit exceeded"); five-year blends and "clearest scenes by cloud cover" were tried and dropped (the second left black holes, because the clearest scenes came from one satellite track); close-ups skip scenes with over 30% cloud.

**Surface water by year** (`ee_water.py`): JRC Global Surface Water v1.4 yearly history, 1990, 2000, 2005, 2010, 2015 and 2021 (the last published). Permanent water only (class 3); where the satellites saw too little that year the picture is grey (1984 to 1986 have no data anywhere, 1990 has gaps). About 100 m (a block counts when any 30 m pixel in it is permanent). `python ee_water.py --check` lists the permanent-water pixels within 3 km of each dam on the register, by year, to see that a dam's reservoir is missing before its year and there after. Result of 10 Nov 2026 (permanent-water pixels of 30 m within 3 km, 1990 / 2000 / 2005 / 2010 / 2015 / 2021): Chandil (built 1992) 413 / 5,982 / 5,833 / 6,369 / 6,245 / 6,640; Kansjore (1996) 10 / 1,010 / 955 / 2,758 / 2,480 / 3,032; Nakti (2006) 4 / 0 / 0 / 128 / 114 / 154; Ramrekha (2010) 0 / 0 / 0 / 144 / 30 / 461; Panchkhero (2014) 0 / 0 / 1 / 0 / 2,545 / 2,749; Bhairwa (2016) 0 / 0 / 0 / 0 / 0 / 1,271. Old dams hold steady (Tenughat 1978 about 8,900 in every year; Massanjore 1955 about 7,500). Misfits, said plainly: Dhansingtoli (2009) already shows 1,399 in 2005, Upper Shankh (2013) 493 in 2005, Surangi (2013) 357 in 2010 then 9 in 2015, and Sukri (2017) and Sudhari Nala never show a reservoir. The register year is a completion year (storage can start earlier) and the 100 m yearly class is noisier for small reservoirs, so the two place buttons use the clearest cases (Chandil, Panchkhero) and no claim is made for every dam.

**Night lights** (`ee_lights.py`): VIIRS annual v2.1 (Earth Observation Group; Elvidge et al. 2021), 2013, 2015, 2017, 2019, 2021, band `average_masked`. 2022 onward is version 2.2 and is left out so the years are alike. **Built-up area** (`ee_built.py`): JRC GHS-BUILT-S R2023A, 1990, 2000, 2010, 2020 (2025 and 2030 are extrapolations and are left out; JRC interpolates the years between its source pictures, so a year is not a separate observation).

**Burn scars by year** (`ee_burn.py`, a fourth compare-two-years topic): MODIS MCD64A1 v6.1 `BurnDate`, 2005, 2010, 2015, 2020, 2025, the catalog's range 30 to 341 and palette (darker red earlier in the year, brighter later); burned area, not active fires; it does not say what burned. **Flood extent** (`ee_flood.py`, layer in the group Hazards, loaded the first time it is switched on, nine pieces in `floodextent/`): Global Flood Database v1 (Tellman et al. 2021, CC BY-NC 4.0), the number of mapped events (2000 to 2018) that covered each 250 m place, drawn with the catalog's own 0 to 10 range and palette, permanent water masked with the dataset's band and with JRC's all-year water (the dataset's own mask leaves most big reservoirs in); shores of reservoirs that fill in the monsoon can still show, and the note says so. Heat spots (MODIS thermal anomalies) were not built: no prescribed period, threshold or colour range.

**Nitrogen dioxide from space** (`ee_no2.py`, a fifth compare-two-years topic, group "Change over time"): Sentinel-5P TROPOMI offline level 3, calendar-year mean of the tropospheric NO2 column for 2019 to 2025 (the first full year of the satellite is 2019), about 5 km, the catalog's range 0 to 0.0002 mol/m2 and its palette, only outliers below -0.001 mol/m2 dropped (its advice). A column over a wide area, not street-level air and not PM2.5; cloudy days are missing. It is the one air layer with a credible, public source for the whole state while ground sensors are thin. Sulphur dioxide from the same satellite was not built (the check is in `docs/EARTH_ENGINE_PLAN.md`).

**Prescribed choices only (owner's rule, 10 Nov 2026).** No threshold, cut-off, class, colour range or definition is ours: each comes from the dataset's own documentation or the standard definition (quoted in the script), and where none is prescribed the product is shown as published. Found and fixed the same day: the night lights layers used our own 0.3 nW cut-off and a log scale, which made faint rural light glow and two products that agree (Ranchi 31 and 40 nW, forest 1.1 and 1.4, farmland 0.6 and 0.6; VIIRS annual 2021 against NASA Black Marble 2021, same grid) look very different. Both night-lights layers now use the catalog's own range, linear 0 to 60 nW/(cm2 sr), no cut-off (the NASA file stores float32 with scale factor 1, units nW/(cm2 sr), checked). Built-up area uses the catalog range 0 to 8,000 m2, no cut-off. The colours of the ramps are ours. The Landsat colour stretch is also ours (0.02 to 0.28 with gamma 1.3; the catalog uses 0 to 0.3, no gamma). Decided with the owner on 10 Nov 2026 to keep it and say so on screen: it is a display choice, the same for every year, that removes no data (the same pixel is 2 to 9 points brighter than with the catalog stretch; only reflectance under 0.02 or over 0.28 clips differently), unlike the night lights cut-off, which decided what counted as light. Rebuilding would cost about two hours of Earth Engine time for no change in what the pictures show.

**Tree cover loss: what changed.** Global Forest Watch says the loss data use new detection from 2011 and 2015 and Landsat 8 from 2013, and "data improvements over time result in inconsistencies in the data before 2015"; it advises focusing on post-2015 trends or a three-year average. So the yearly bars and the km2 figures (our own calculation) were removed; the bar says in words what was lost between 2001 and the year shown, and an "About this map" note gives the definition (trees over 5 m with at least 10% canopy in 2000, the FAO and Forest Survey of India definition), says that loss is not the same as deforestation, and why no yearly totals are shown. The map itself (where loss happened) stays.

**Also today.** The 3D button tilts the map where it is (same centre and zoom) instead of flying to the whole state; the time and comparison cards fold down with an arrow; the assistant service's global rate limit outside production is now 1000 an hour (above the per-IP 200, which it had made unreachable and broke 4 tests). Tests: 82 browser checks, 21 stack checks, 42 district-scope cases, 646 unit tests, 394 ingest tests.

## The column beside the map (10 Nov 2026, owner's request: "keep the map clean")

On a wide screen (768 px and up) everything that prints text over the map now goes into one column on the right, the one the assistant already had: the time and compare cards, the order and opacity panel, the water-flow answer, the district profile, the "near this site" card, the assistant's answers, and what a click on the map shows (it used to be a popup; it is now a card "Selected on the map", with a small ring on the map at the spot). The column has two tabs, **Details** (the cards, stacked in a fixed order) and **Ask the map** (the chat); the tabs only show when both have something. It is closed (width 0) while it has nothing to show, so the map has its full width most of the time. On a phone nothing changes: the cards float as before.

How it works (`context/sideColumn.ts`, `ViewControl.dockable`): each card keeps deciding for itself whether it is shown (`style.display`, or removal); the column watches for that with a MutationObserver, opens or closes, and sets its width. A card is marked `data-docked="1"`, and one rule in `index.css` removes its floating position, width and shadow (it stays `position: relative`: the glass layers inside a card are absolutely placed, and when the card was `static` they covered the whole map with a blurred white veil, found from a screenshot the same day). Each card has a floating home to go back to when the screen is narrower than 768 px (`ViewControl.reflow`). Clicks go through `ViewControl.showInfo` (a card and a ring) or fall back to the MapLibre popup. The control is handed the column when the map is ready (the effect in `CityContextLayers.tsx` now depends on `map`, not only on the chat). Tests: the time bar is in the column and the column closes again when nothing is open; the click helpers read the info card as well as popups; two tests that typed into "the first input in the aside" now find the chat input through its Send button.

## The legend (10 Nov 2026, owner's request)

The legend is no longer a card under the layers card. It is a small "Legend" button at the bottom-left of the map (`[data-legend]` in `ViewControl.ts`), closed by default on every screen; a click opens the same panel upward from the button (the arrow points up while it is closed and down while it is open), and a second click closes it. The button is hidden when no layer on the map has anything to explain. On a narrow screen the 3D bar is lifted above the button, and "Ask the map" sits just above it; an open legend covers "Ask the map" until it is closed. 3 browser checks.

## "Close panels" replaces "Open full map" (10 Nov 2026, owner's request)

The "Open full map" button on the overview map (it opened the Delhi `/map` page) was removed; the `/map` route itself is unchanged. In its place, on the Jharkhand map, a **Close panels** button at the top right of the map (`[data-panels-btn]` in `ViewControl.ts`): one click closes every panel at once (the layers card, the legend, the 3D bar, the floating cards and the right-hand column, which keeps its cards) so only the map is left; the button then reads **Show panels** and a second click brings everything back as it was. If something new arrives while they are closed (a click on the map, an assistant answer), the panels come back by themselves. The hiding is one CSS rule on the map container (`data-panels-hidden` in `index.css`) plus `SideColumn.setHidden`. 4 browser checks.

## A cross on the district panel (10 Nov 2026, owner's request)

The district panel (profile card in the right-hand column) had a "Whole state" text button as its only way back to the map. It now has a **cross (×)** in its top-right corner (`aria-label` "Close the district and go back to the whole state") that does the same in one click: the district is closed, the panel goes, and the whole state is shown. The text button was removed. The "Close panels" button at the top right of the map is separate: it hides every panel at once without changing what is open. 3 browser checks (and the two existing steps that went back to the whole state now use the cross).

## The click card in the platform's look (10 Nov 2026, owner's request)

What a click on the map shows in the right-hand column was a plain list ("looked too simple"). It now matches the district profile: the kind of feature as a small label, the name in bold with a round close button beside it, short facts as tiles (label over a bold value), longer ones as a list, the caveat as a soft callout with an accent edge, the **What is near this site?** button in the accent colour, and the source in a small footer under "Source". `popupNode(..., 'card')` in `context/popups.ts` builds it (the phone keeps the compact popup); `ViewControl.showInfo` takes the card's own close button (`data-info-close`), and gives any other content (the height of bare ground in 3D) a small header with one.

