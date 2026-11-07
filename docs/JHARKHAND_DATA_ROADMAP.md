# Jharkhand data roadmap (8 Nov 2026)

Goal (owner): a public platform where all geospatial data about Jharkhand is provided in one place, easy to read, analysable on the
map, and later usable in a simulation sandbox. The credibility rule stands: only credible sources, each credited, nothing shown that
could mislead (see "Credibility rule" in `JHARKHAND_CITY_PACK.md`). Every layer follows the district rule, the order and opacity
panel, and the sources strip automatically.

## What the platform holds now (28 layers)

Boundaries (state, districts, blocks, assembly constituencies); imagery and terrain (satellite, elevation colours, shaded relief and
contours, ESA land cover, night lights); nature (protected areas, peaks and waterfalls); water (major rivers, basins, mapped streams
and lakes, canals, large dams, ground water by block, aquifers, water monitoring stations); hazards (earthquake zones); people (Census
2011 towns and villages with village details); transport and energy (railways, roads, power lines, substations); industry and fires
(coal mines and plants, checked plants and works, satellite heat detections); tools (Follow water). Sources: India-WRIS, CGWB, Census,
FSI, ESA, Global Energy Monitor, NASA, MapTiler, OpenStreetMap, Copernicus/FABDEM, Open-Meteo.

## Checked on 8 Nov 2026

| Source | What it gives | Access and licence found | Verdict |
|---|---|---|---|
| PMGSY rural data (GeoSadak open data; OMMAS "Facility Details") | Rural roads, habitations, about 7 lakh geo-tagged facilities (state by state), block boundaries | Released under the Government Open Data License - India; cite as "PMGSY Rural Dataset" with the OMMAS URL. One catalogue lists CC0, another the Open Government licence: read the licence on the download | **Go.** Official, free, coordinates. Check completeness per facility type before showing counts |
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
3. Add it to `CONTEXT_LAYER_DEFS` with a plain-language note (what it shows, source, date, limits), a legend, and its source in the
   sources strip; add it to `DEFAULT_STACK` and `LAYERS` (the tests fail if forgotten).
4. Run `npm test`, `npm run test:cover` (nothing may show outside an open district) and `npm run test:stack`.
5. Popups name the source and date; no counts or rankings from a dataset that is incomplete.
6. A data catalogue page listing every dataset with source, licence, date, coverage and known limits (not built yet).
