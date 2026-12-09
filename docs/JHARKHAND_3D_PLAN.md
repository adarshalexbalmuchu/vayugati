# Jharkhand 3D and sandbox plan (7 Nov 2026)

Goal: 3D that helps people **understand** Jharkhand (terrain, water, where things are), built so it can later become a
**simulation sandbox**, and later carry **air quality**. Everything below is free to use. Standards of the platform apply:
credible sources only, every source credited, simulations always labelled as what-if scenarios, never as forecasts.

## 1. What exists today

- MapLibre GL JS **4.7.1** (latest is 6.16, weekly releases). Terrain from MapTiler Terrain RGB v2 (30 m grid), hillshade,
  contours, sky, height exaggeration, elevation on click. 3D only inside a district; the state view is flat.
- All layers are draped flat on the terrain. About 16-20 MB of GeoJSON is loaded by the browser.
- Elevation is a **surface** model (it includes tree tops). District figures use Copernicus GLO-90.

### Elevation check (7 Nov 2026): MapTiler terrain against FABDEM

FABDEM tiles for the whole state were downloaded (25 tiles, 513 MB, `data/jharkhand/sources/fabdem/`). 480 random points in
six areas (Saranda and Hazaribagh forests, Netarhat and Ranchi plateaus, Santhal plains, Damodar coalfield), each with its
ESA WorldCover class. MapTiler minus FABDEM, in metres:

| Class | Points | Mean | Median | 90th percentile |
|---|---|---|---|---|
| Tree cover | 244 | +3.7 | +3.5 | +8.4 |
| Cropland | 126 | +0.6 | +0.2 | +2.0 |
| Grassland | 67 | +1.2 | +0.8 | +3.7 |
| Built-up | 35 | +2.7 | +2.9 | +5.0 |

Dense forest (Saranda, Netarhat) reads about 4.5-5 m high on average and up to 15 m at worst; open land agrees within 1 m. At the
three landmarks (Parasnath, Netarhat, Ranchi airport) the two models agree within a few metres of each other, and both read
below published summit heights because a 30 m cell smooths a narrow peak.

Conclusion: the MapTiler terrain is fine for the visual 3D (5 m is invisible at 3x height). Use FABDEM for slope, flow routing
and viewshed, where forest bias would shift results. Not affected: district "Highest point" (it reads the summit, rarely forest).

## 2. What European urban-planning platforms do, and what we take from them

| Platform | Stack (as published) | What we borrow |
|---|---|---|
| Helsinki 3D+ | CityGML 2.0 models, served with CesiumJS | Open data in open standards; publish the data, not only the viewer |
| Hamburg (Connected Urban Twins, with Leipzig and Munich) | Masterportal (OpenLayers, Vue) hosting CesiumJS and the open xeokit viewer | One interface that switches between 2D and 3D |
| Virtual City Systems "VC Map" | Open-source viewer on CesiumJS, used in several European cities | Open source is a strength for public trust |
| Florence | MapStore + CesiumJS, open "Digital Twin Toolbox" to build 3D Tiles | A repeatable data-to-3D build pipeline |
| Chalmers Digital Twin Cities Centre | MIT-licensed platform, 3DCityDB, CityJSON | Keep the scene as plain, documented data |
| TerriaJS (CSIRO; Digital Earth Australia/Africa, NSW and Victoria twins) | CesiumJS + Leaflet fallback, static site | A data catalogue, shareable "stories", a compare slider, a 2D fallback |
| iTowns / Giro3D (IGN France) | Three.js, 3D Tiles, COG, MIT/Cecill-B | A lighter, Three.js-based alternative if we leave MapLibre |

Lessons: (1) the scene is data in open formats, (2) 2D and 3D live in one interface, with an easy way back, (3) scenarios
and views can be shared by link, (4) a catalogue lists every dataset with its source and licence, (5) the public sector
leans on open source. The city twins are building-centred at city scale. We are terrain-and-process-centred at state
scale, so we do not copy their stack, only their habits.

## 3. Decision: stay on MapLibre, add deck.gl only where needed, keep CesiumJS as the fallback

- **MapLibre 6.x** is the base. It is open, free, we already run on it, and v5+ adds the globe and many 3D fixes.
- **deck.gl 9.4** (`@deck.gl/maplibre`) supports MapLibre 4.5.1, 5 and 6 and has the layers a sandbox needs (columns,
  trips/particles, arcs). **Known gap:** deck.gl layers are not draped over MapLibre's own terrain; an
  [RFC](https://github.com/visgl/deck.gl/issues/10758) is open and `TerrainExtension` is experimental. So:
  - Columns for mines, plants and dams use MapLibre's **native `fill-extrusion`** (small circle polygons) if the spike shows
    it follows terrain; deck.gl is used for moving particles only after the spike.
- **CesiumJS** (Apache 2.0, free) is what Helsinki, Hamburg, Florence and Terria use. We move to it only if we need what
  MapLibre cannot do: underground views of mines, 3D Tiles buildings, or large true-3D volumes. Cesium ion's free tier is
  non-commercial only; we would host our own data. Moving means rebuilding every layer, so it is a last resort.

## 4. What to download (all free)

| Data | Use | Licence / note |
|---|---|---|
| Copernicus GLO-30 DEM (public COG tiles on AWS Open Data) for Jharkhand, about 20 tiles | Hydrology, slope, viewshed. Our own terrain tiles if we stop depending on MapTiler | Free with ESA/Copernicus attribution |
| [Mapterhorn](https://mapterhorn.com/) terrain (PMTiles, Terrarium WebP 512 px, global 30 m from GLO-30; area extracts) | Self-hosted terrain tiles, no API key | Code BSD-3; data from open sources, attribution list on its site |
| [FABDEM V1-2](https://gee-community-catalog.org/projects/fabdem/) (bare-earth 30 m), tiles N22-N24, E084-E086 | Analysis where tree tops would mislead (slope, viewshed) | **CC BY-NC-SA 4.0**: non-commercial, share-alike. Fine for the analysis layer today, blocks commercial use later. Download needs approval (blocked once in the session) |
| [Hydrography90m](https://www.igb-berlin.de/en/node/12260) (90 m streams, basins, flow direction) | Cross-check of our own flow network | **Licence not confirmed in my research: verify before use** |
| ESA WorldCover 2021, ERA5, IMERG rainfall | Runoff scenarios | Already used (WorldCover, ERA5) or free; credit each |
| Google Open Buildings 2.5D (heights) / Overture buildings | Optional later 3D buildings | **Licence and India height coverage not confirmed: verify, and apply the "no patchy data" rule first** |

Not needed: paid DEMs (Airbus 5 m), Cesium ion paid tiers, Google photorealistic 3D tiles.

## 5. What to install

Web (`npm`): `maplibre-gl@6`, `pmtiles` (4.5), `@deck.gl/core` `@deck.gl/layers` `@deck.gl/geo-layers` `@deck.gl/maplibre`
(9.4, only when needed), `geotiff` (read COGs in the browser), `comlink` (web-worker calls), `@turf/circle` (column
footprints). `three` (0.187) only if a custom effect needs it.

Pipeline (Python, offline): `rasterio`, `numpy`, **WhiteboxTools** (MIT) for flow direction, accumulation and stream
extraction; `pysheds` or TauDEM (GPL) only as offline cross-checks. System tools: GDAL (make COGs), `tippecanoe` and the
`pmtiles` CLI (turn the 16-20 MB of GeoJSON into one PMTiles file).

## 6. Phases (each ends with something usable)

**Phase 0: foundations (about 2 sessions).** Spikes first, each a short throwaway test with a pass/fail:
(a) MapLibre 4.7.1 to 6.x upgrade; run the layer probe and visual checks; (b) `fill-extrusion` on terrain: columns sit
on the ground at the right height; (c) deck.gl + terrain: particles over terrain, with and without TerrainExtension;
(d) PMTiles for the pack: load time and memory against today. Gate: if (b) and (c) both fail, plan Cesium for Phase 2 on.

**Phase 1: whole-state 3D (about 2 sessions).** A "3D" switch tilts the whole state with terrain; flat stays one click away.
Fewer labels while tilted, a light mode (lower terrain detail, no sky) for slow computers, camera presets, state-wide fog.
Success: opens in under 3 s on a mid laptop; frame rate stays smooth.

**Phase 2: data standing up (about 2 sessions).** Coal mines and plants (height from capacity), large dams (real height from
the register). A scale in the legend. Sizing rule written down: height is proportional to the figure; no exaggeration that
changes rankings. Popups and credits unchanged. District columns (population, forest) as an option.

**Phase 3: water you can follow (about 4 sessions).** Offline: GLO-30 to a conditioned DEM, D8 flow direction (a 90 m byte
grid, about 25 MB), accumulation, streams and sub-catchments with Whitebox. Check against India-WRIS rivers and basins
(report the agreement; India-WRIS stays the authority we show). In the browser: click a point and see the upstream
catchment and the downstream path on tilted terrain, with moving flow. Runs in a web worker.

**Phase 4: sandbox core (about 4 sessions).** A scenario engine in a worker, a scenario panel, results on a time slider,
shareable by link (a Terria-style "story"). First scenario: rainfall on a catchment becomes runoff along the routed network
(land cover from WorldCover; rain presets from ERA5/IMERG history). Every run is stamped "Simulation: what-if, not a
forecast", lists its inputs and sources, and states its limits.

**Phase 5: analysis (about 3 sessions).** Elevation profile along a drawn line, slope and aspect, viewshed, on FABDEM. (Slope, aspect and the Topographic Wetness Index: done 9 Dec 2026 as map layers (also draped on the 3D slab from the Layers list) and a ground readout on the Around and Follow-water cards, see JHARKHAND_CITY_PACK.md. Curvature left out: no published class limits.)

**Phase 6: air quality (when monitors exist).** Wind from ERA5, boundary-layer height from Open-Meteo, and the
[CAMS](https://glama.ai/mcp/connectors/io.github.whiteknightonhorse/apibase/tools/openmeteoaq.air.current)-based model
air-quality values (40 km global, not validated in India) as a clearly labelled reference. A plume simulation only as
"illustrative" until measured data can check it.

## 6a. Phase 0 results (7 Nov 2026)

- **MapLibre 4.7.1 to 6.16: done** (`6c2e3b7` and the worker fix below). Needed: namespace import
  (`import * as maplibregl`), and, because v6 starts its worker from a separate file that bundlers do not find, a one-time
  `setWorkerUrl` through Vite's worker bundling (`web/src/lib/maplibreSetup.ts`, imported first in `main.tsx`) plus
  `optimizeDeps.exclude: ['maplibre-gl']` in `vite.config.ts`. Without the setup the map stops with "Worker failed to
  load", in dev and in the production build. Checked in a headless browser, dev and production: all 26 layers, district 3D,
  popups, side panel, no errors. The Delhi map page and the incident picker compile on v6 but were not opened.
- **Columns on terrain: MapLibre's own `fill-extrusion` follows the terrain** (a 1,500 m column on Parasnath stands on the
  summit, one on the lowland stands on the lowland). **deck.gl's `ColumnLayer` does not** (both columns start at sea level,
  so the summit one is mostly buried). Decision: columns use `fill-extrusion` with small circle polygons. deck.gl stays
  out until we need moving particles, and then only after testing `TerrainExtension`.
- **PMTiles:** for the 32,073-point places layer, a lossless PMTiles file (`tippecanoe -Z6 -z12 -r1 --no-feature-limit
  --no-tile-size-limit`) shows the state view in about 100-140 ms against 330-440 ms for GeoJSON; the file is 7.2 MB
  against 6.3 MB raw (0.86 MB gzipped), so there is no download gain, and memory is about the same. **Default tippecanoe
  settings silently drop about 80% of the villages at zoom 11. Never use dropping for data we show as complete.**
  Decision: PMTiles is a modest speed gain, not a priority; do it for places only, lossless, if loading feels slow.
- Installed for the work: `tippecanoe` and `pmtiles` (Homebrew). deck.gl and `pmtiles` (npm) were only tested, not added.

## 6b. Phase 1 built (7 Nov 2026)

A **3D** button in the map card (beside the layers button) tilts the whole state over terrain (pitch 58, hillshade on); on
again returns to the flat map. A district can still be opened from inside it, and "Whole state" then returns to the tilted
state, not to flat. Entering 3D switches relief on in the layer card (the card tells the truth); the district view also
switches satellite on and land cover off (full-map pictures cover each other); leaving puts back what 3D changed unless
the viewer changed it since. While the map is tilted and zoomed out, basin, block, constituency and landmark names are
hidden. **Light** (3D bar; reworked 7 Nov 2026 after it "did nothing" visibly and glitched): terrain from a second, coarse
elevation source (zoom 9; the terrain is pointed at it, never removed, so it cannot flash flat), hillshade and contour lines
off (the layers card follows and leaving 3D puts the viewer's choice back), and the map drawn at standard pixel density (a sharp
screen has four times the pixels). On by default on computers with 4 or fewer cores, 4 GB or less memory, or a touch screen. In the tilted state view a click on a district opens it; inside a
district a click on bare ground reads its surface elevation.
Not measured: frame rate on a real slow computer (the headless browser has no GPU); ask for a report from a real one.

## 6c. Phase 2 built (7 Nov 2026)

Columns in 3D for coal mines (height = capacity, 1 Mt a year = 1 km), coal plants (operating capacity, 1 MW = 8 m) and
large dams (dam height, shown 150 times taller than real). They appear only while 3D is on and the layer is on; the flat
symbols stay. A wide column shows in the state view and a narrow one from zoom 8.5. A feature without the figure gets no
column and keeps its flat symbol (11 of 91 mines have no listed capacity; plants with no operating capacity; nothing is
filled in). Each scale is written in the legend (3D only) and the three scales are not comparable with each other. Click a
column for the same popup as the flat symbol. Code: `web/src/lib/columns.ts` (tested), `CityContextLayers.tsx`.
MapLibre's `fill-extrusion` follows the terrain, so each column stands on the ground at its site.

## 6d. Phase 3, first slice: "Follow water" (7 Nov 2026)

**What it is.** There is no button on the map (decided 7 Nov 2026): the tool is started from the assistant ("where does the
water from Bokaro go?" or "follow the Damodar at Ramgarh": the server resolves the place and river, the browser flies there
and traces) or from the **Water flow (click the map)** switch in the layers card (Rivers and water), after which any click
is traced. The card has its own close button, which also switches the layer off. With the tool on, click any point: the map shades the
area whose water reaches that point (upstream catchment), draws the path the water takes from it until it leaves Jharkhand,
and a card gives the area, the distance, the India-WRIS rivers along the way, the basin and the district. Works flat or in
3D (the overlays follow the terrain). The click moves to the nearest stream within about 12 screen pixels (270 m to 2.2 km on the ground). White dashes run
along the path in the direction of flow (still dashes if the system asks for reduced motion). It is listed as a layer so it appears in the layers card, the legend and the sources strip; it draws no fixed layer. Code: `ingest/scripts/jharkhand/hydrology.py` (offline), `web/src/lib/hydro.ts` (pure, tested),
`web/src/components/map/waterTool.ts`, the card and the layer switch in `web/src/components/map/context/ViewControl.ts`.

**Method.** FABDEM 30 m averaged to 90 m (6000 x 6000 cells for 83-88 E, 21-26 N); the 25 India-WRIS major rivers lowered 8 m
into it (stream burning, so the flow follows mapped channels through reservoirs and flats); pits and depressions filled and
flats resolved (pysheds); D8 flow direction and accumulation. The browser loads two files on first use (10 MB: direction and
a sparse accumulation, `water/flowdir.bin`, `flowacc.bin`; gzip bytes in plain `.bin` files, because a `.gz` name made the
dev server add its own Content-Encoding) and walks the grid itself (upstream by a stack search, downstream by following
directions, about 5-30 ms). Drainage from outside the grid is cut at its edge; the card says "at least" then.

**Checks (independent of the burning where it matters).**
- India-WRIS major rivers (7,352 points): computed streams within 270 m for 93.6% of points without burning, 96.3% with
  (this one is partly circular once burned). Weaker: Ganga 62%, Sone 79%, Dwarka 88% (wide or braided channels, flat ground).
- Catchment area at four dams against published figures: Tilaiya 936 km2 vs about 984 (-5%), Konar 997 vs about 992 (+0.5%),
  Tenughat 4,475 vs 4,480 (0%), Massanjore 1,875 vs about 1,859-1,869 (+1%). Without burning, Tilaiya was 236 km2 (-76%) and
  Maithon -11%: a reservoir on a flat grid loses the river, which is why the rivers are burned in.
  Published figures: Tilaiya and Konar from the Key Biodiversity Areas factsheet, Tenughat from Wikipedia, Massanjore from the
  West Bengal Irrigation Department (Wikipedia gives 1,869). Maithon's catchment was not found, so it is not claimed.
- **Known failure: Panchet.** The Damodar reads 10,830 km2 just above the Panchet reservoir (published about 10,961, -1%), but
  from the reservoir to the dam the computed flow leaves the river (524 km2 at the dam). A 20 m burn did not fix it. Clicking
  the last few km of the Damodar at the West Bengal border gives wrong answers. The card says the tool can go wrong at
  reservoirs and flat plains; Panchet is the example.
- Not done: Hydrography90m cross-check (licence unconfirmed), sub-catchment polygons, animated flow, a tool for "show only
  the main stem". Frame rate and the first-click 10 MB download on a slow connection are untested.

## 6e. Elevation colours (7 Nov 2026)

A layer **Elevation (colours)** in Imagery and terrain: height above sea level as colours (green low, yellow, brown, pale
high), drawn on the GPU from the elevation tiles (MapLibre `color-relief`), no 3D needed. The colour range is stretched
between the 2nd and 98th percentile heights of the area in view: the whole state (about 50 to 780 m) or, when a district is
open, that district's own range (Ranchi about 220 to 720 m, Sahibganj about 20 to 290 m), so a district's hills show even
though the state's range is wider. The legend shows the bar and the numbers for the view you are in. The ranges come from
FABDEM (`ingest/scripts/jharkhand/elevation_ranges.py` -> `elevation_ranges.json`); the colours come from MapTiler's surface
model (it includes tree tops), which is said in the legend. It is a full-map picture, so it excludes satellite, land cover
and night lights. Clicking the map gives the height at the point. District views now open **flat** (tilt follows the 3D
button), so every layer, including this one, works for each district and for the whole state without 3D. Tested in the
browser for all 28 layers inside a district.

## 6f. A district shows alone (7 Nov 2026)

Opening a district (picker, click, or the assistant) now covers everything outside it, so every layer shows **inside that
district only**; nothing is built per district: one cover (the district's outline cut out of the state), so all 28 layers
work for the whole state and for each of the 24 districts. Clicks outside the open district do nothing. While Follow water is on
the cover is lighter (55%) so the water can be followed out of the district. "Whole state" removes the cover. The assistant
handles "use / show <layer> for <district>" as go to the district, then switch the layer on (tested with the live model: "use the
elevation layer for Dhanbad", "show rivers and coal mines in Hazaribagh", "show elevation for the whole state"). Layers still
load for the whole state in the background; loading only a district's share is not done.

## 7. Risks

- Browser speed with a tilted whole state: mitigated by PMTiles, label thinning and a light mode.
- deck.gl and MapLibre terrain do not yet agree: Phase 0 decides, with Cesium as the fallback.
- A simulation can look more certain than it is: stamp, inputs, limits, and no air-quality plume without data to check it.
- Licences: FABDEM is non-commercial and share-alike; two datasets above are unverified. Each licence must be
  confirmed from the dataset's own page before that data ships.
- MapLibre jump from 4 to 6: possible breaking changes; the upgrade is a separate, tested step.

## 8. Decisions (owner, 7 Nov 2026)

1. 3D is switched on with a **toggle**; the flat map stays one click away.
2. Non-commercial licences are accepted: the platform is free to every user. Conditions: no charging, advertising or paid
   access; derived layers carry the same licence and credit; if the project ever takes paid work built on it, re-check
   every non-commercial licence first.
3. FABDEM download approved. Script: `ingest/scripts/jharkhand/fabdem_fetch.py` (standard library only; reads the Bristol
   zip by range requests; tiles go to `data/jharkhand/sources/fabdem/`, git-ignored).
4. Shareable scenario links work **inside the platform only** (signed-in users), not as public links.

## Follow water: what it is and is not (9 Nov 2026)

The tool shows **surface flow only**: the land that drains to a clicked point and the path surface water takes downstream, from terrain.
It does not model ground water, springs or baseflow (the seepage that keeps streams running between the rains), so it cannot say where
a river's water "really begins". The panel says so and, apart from the flow answer, adds the block's ground water status (CGWB 2020) and
the main aquifer rock at the point (both existing layers; the status is per block, not per point). A real ground water link would need
water level readings (India-WRIS, CGWB), a spring inventory and a baseflow estimate; none is in the platform yet. Candidate next step that
needs no new modelling: show which streams carry water all year or only part of it (JRC Global Surface Water seasonality).

**Very flat ground (9 Nov 2026).** Water runs the way the elevation says, but where the land falls only a few metres over many kilometres the
direction is within the elevation model's own error (FABDEM is good to a few metres). `hydrology.py pack burn` now also writes
`water/flowflat.bin` (1 where the land falls under 10 m over about 11 km of flow, measured on the raw elevation, not the burned one). Measured:
1.9% of Jharkhand is that flat, but 15 to 50% of the length of lowland rivers (Gumani, Sanjai, Barakar, Damodar). The Follow water panel
gives the km of the path on such ground and draws those stretches as amber dashes; it says the path there follows the mapped river and the
catchment can be off. Tested: 94.1% of cells flow to a lower cell, 5.3% to one at the same height, 0.02% uphill by more than 5 m.
