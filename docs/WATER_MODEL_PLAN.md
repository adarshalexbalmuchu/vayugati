# Water model plan: where water comes from, where it goes, and what is in the way

Written 14 Dec 2026 after the owner's request: make "where does the water come from" work for a **selected region**, add **dams and canals**, and use the water data "much better, with more detail". Build after the poster is finished.

## What exists today (checked in code, 14 Dec 2026)

| Piece | Where | State |
|---|---|---|
| Flow directions and flow accumulation, 90 m grid from FABDEM | `web/public/city-packs/jharkhand/water/flowdir.bin`, `flowacc.bin`, `flowflat.bin`, `hydro.json`; built by `ingest/scripts/jharkhand/hydrology.py` | Used for one clicked point only |
| Upstream and downstream from a point | `web/src/lib/hydro.ts` (`upstreamOf`), `web/src/lib/airSceneWater.ts`, panel in `pages/AirScenePage.tsx` | Button "Where does water from here go? What drains into it?" only on a clicked place, mine or "Around a point" (`nearSite.ts`: `v.onWater && !v.circle`) |
| Large dams | `city-packs/jharkhand/dams.geojson`: 71 points with river, year, height, storage, purpose, owner, NRLD id (National Register of Large Dams) | Shown on the map and listed in "Around this site"; **not used by the water model** |
| Canals | `city-packs/jharkhand/canals.geojson`: 710 India-WRIS features, typed (148 main, 54 branch, 284 distributary, 181 minor, ...), with project name | Map layer only; **not used by the water model** |
| River basins and sub-basins (CWC) | in the water layers | Map layer only |
| Ground water by block (CGWB 2025), tested wells, census villages and towns, mines, protected areas, land cover | existing layers | Not tied to catchments |

Known limits of the model: terrain only, so it does not know dams, canals, pumping or drains; a catchment is cut at the edge of the grid, so water that enters Jharkhand from Bihar, West Bengal, Odisha or Chhattisgarh is only counted if the grid reaches it (check this first, it matters for a region).

## Phases

**0. Radius up to 30 km.** Done in code 14 Dec 2026 (`RADII_KM = [2, 5, 10, 30]` in `web/src/lib/nearSite.ts`; the drawn circle and the 3D slab already allowed 30 km). Tests pass; browser check still to do.

**1. Region upstream (and where water leaves).** For an open district, a drawn Circle, Box or Polygon:
- every cell outside the region whose water flows into it, shown as a shaded area;
- where the streams cross the boundary, named from India-WRIS, largest first;
- places, mines and protected areas mapped on that land;
- where water leaves the region (the downstream side), so the region has "in" and "out".
Needs: the flow grid to reach beyond the state edge (confirm; extend from FABDEM if not), a boundary-crossing test on the grid, and the button on every region card, not just points.

**2. Dams in the model.** Use the 71 NRLD dams as published (storage, height, year, purpose, owner):
- which dams lie upstream of a point or region, and which lie on the downstream path, with distance;
- the land each dam holds back (its own catchment from the grid), and what that land contains;
- state plainly that the model still does not know how a dam is operated or what it releases.

**3. Canals in the model.** Use the India-WRIS canal lines as published (type, project):
- canals crossing a catchment, or within 1 km of the downstream path, grouped by project and type;
- do **not** route water through canals: we have no off-take points, releases or command areas. Say so. Look for an open source for command areas (India-WRIS irrigation projects) before promising more.

**4. More detail from data we already hold** (each one only if a published source backs it, see the decisions below):
- stream size at a point from flow accumulation, and the river basin and sub-basin (CWC) it sits in;
- land cover of the catchment (ESA WorldCover shares), ground water stress of the blocks it touches (CGWB 2025), tested wells, mines and industry in it;
- a one-page "water report" for a region in the existing export (PDF and CSV).

**5. Checks.** Compare catchments against published ones: CWC basin and sub-basin boundaries, the catchment areas NRLD or the dam owners publish (Tilaiya, Maithon, Panchet, Getalsud, Chandil), and India-WRIS river lengths. Record the differences in the doc, and fix or caveat before shipping. Run the browser tests keyless (see MapTiler note), never in a loop against the keyed server.

## Status, 14 Dec 2026 (pushed 3788ebc)

**Built:** "Where does this area's water come from?" for an open district (button on the water card) and for a drawn circle, box or polygon (button on the area card). The card gives: land in the area, land outside that sends water in, the major rivers that bring water in and take it out (one row per river, then the smaller streams), large dams in the area and on the land above it (NRLD figures as published), canals on the India-WRIS map in and above the area (by project, not routed), what lies on the inflow land (towns, villages counted, dams, mines, plants), and for the three largest exit rivers what the water passes downstream, cut where it leaves Jharkhand or ends at a reservoir. Map: blue inflow land, markers at the 12 largest entries (blue) and exits (amber), exit paths.

**Checks done (real grid, test src/lib/hydroValidation.test.ts):** model catchment against published figures, which are from secondary sources (KBA factsheet 18117 for Tilaiya and Konar, from a 1993 reference; Wikipedia for the rest), so treat them as rough:

| Dam | Model km2 | Published km2 |
|---|---|---|
| Tilaiya | 936 | about 984 |
| Konar | 997 | about 992 |
| Maithon | 6,272 | about 6,000 to 6,300 |
| Tenughat | 4,475 | 4,480 |
| Damodar where the model path ends in the Panchet reservoir | about 10,830 | 10,961 (Panchet, Wikipedia) |

The district area counted from the grid matches the published one (Ranchi 5,087 against 5,097 km2). Not found in the data: Getalsud and Chandil have no river in the dams file and their points sit off the stream, so no check was made.

**Known limits, shown on the card or here:**
- The model does not route water through a dam, so a stream that reaches a reservoir stops there ("to the Panchet reservoir, where the model stops"). Water released below the dam is not followed.
- A river that runs along a district border is counted as crossing it several times by the grid; the card says "runs along or across the border in several places", and the inflow area (union of land) is not affected. The area drained "where it enters" for such a river includes land inside the district.
- Water from neighbouring states is counted only as far as the grid reaches (80.6 to 88 E, 21.4 to 25.6 N since 15 Dec 2026); the card says "at least" when the inflow runs off the grid, which now happens only for Sahibganj (the Ganga).
- Canals are listed, not modelled: no command areas, no diversions.
- With a district open the card deliberately shows land outside it (that is the answer to the question); the other layers stay inside the district.

**Added 15 Dec 2026:**
- The card also gives the river basins and sub-basins (India-WRIS) of the area and of the land above, the ground water blocks they touch with CGWB 2025 ratings counted as blocks, and land cover shares of the area and the land above (ESA WorldCover, our count, marked estimate). Mines, plants and towns on the inflow land were already there.
- Each large dam gets the land draining to it from the grid (modelled) only where the dam sits on its own mapped river (within about 1 km) and no big stream ends in an unroutable reservoir within about 20 km. 15 of the 71 dams qualify (Tilaiya 935, Konar 997, Maithon 6,360, Tenughat 4,467, Chandil 5,579, Bokaro Barrage 1,975, North Koel 2,825 and others, km2); the rest sit on small tributaries or beside a reservoir the model cannot cross (Panchet), and show no figure rather than a wrong one. Test: src/lib/hydroValidation.test.ts.
- The district report has a page "Where the district's water comes from" (same facts as a table, in English and Hindi), built without drawing on the map (`computeRegionWater`).
- Hindi for the card, the button and the report page (src/lib/i18n/hiWater.ts), and for the report for a town or village (every fixed word, test placeReportHindi.test.ts). A Hindi reader should check them.
- The 3D view's Options, Water and Wind cards open in the right-hand panel on wide screens, as cards in the same format as the other cards there (SideColumn ids slab-options, slab-water, slab-wind); on a phone the 3D view keeps its own cards.

**Grid extension (15 Dec 2026, done):** 15 more FABDEM tiles (80 to 83 E) were fetched, the flow was recomputed over 80 to 88 E, 21 to 26 N (6,000 x 9,600 cells; fill, D8, accumulation, India-WRIS rivers burned in as before, `hydrology.py dem`, `flow burn`, `reach burn`, `check burn`, `pack burn`), and the browser files now cover 80.6 to 88 E, 21.4 to 25.6 N. Cells whose water never reaches Jharkhand are zeroed in the browser files (`reach`), so they stay about 9 MB although the box is wider; the browser holds about 135 MB of typed arrays once loaded (was about 57 MB). Edge audit of every district on the new grid: 23 of 24 have complete inflow (Garhwa 42,700 km2 and Palamu 44,600 km2, the Sone and Kanhar; Pashchimi Singhbhum 11,700 km2, from Odisha); Sahibganj still runs off the grid (the Ganga's basin comes from the Himalaya and cannot be gridded here) and says "at least". River check against the India-WRIS rivers: 95.9 % of points within 270 m (96.3 % before), 97.3 % within 900 m (97.7 %). The elevation outside the state is FABDEM too, with no river burned in there (the WRIS river layer is cut at the state), so the Sone above the border is terrain only: not checked against published figures, because I have no verified figure for its catchment at the border. Tests: `hydroValidation.test.ts` (Garhwa, Palamu and Pashchimi Singhbhum complete; Sahibganj not).

**Also added 15 Dec 2026 (data):** "Measured and reported on this land" on the card, in the district report and in the CSV: India-WRIS monitoring stations by kind (ground water level wells, rainfall gauges, water quality stations, reservoir stations) in the area and on the land above; the wells the Central Ground Water Board tested in 2024 with how many were over the BIS limits (fluoride 1.5, nitrate 45 mg/l) in any test; the drinking water sources the Census 2011 village directory lists for the villages (counted); and the rivers with a stretch the Central Pollution Control Board lists as polluted (Polluted River Stretches report, September 2025, table 3.13: Harmu, Subarnarekha, Damodar, Galudih, Kharkai, Jumar, Garga, Nalkari, Koel, Koina, each with the stretch as printed, the highest BOD of 2022 and 2023 and the priority class). Jumar, Nalkari and Galudih are not on our river layer, so they are never listed. Code: `lib/regionMeasures.ts`, `lib/riverQuality.ts`, `lib/regionMeasureText.ts`. Looked at and not used: HydroATLAS (CC BY 4.0, modelled, would duplicate the grid), Jal Jeevan Mission (no bulk download), CWC flood forecasting (no open layer found), minor irrigation census (aggregates only, no download found).

**Also done 15 Dec 2026:** the CSV rows for the water page (topic "Water"); a "Where its water comes from" button on the district page; the 3D view's Options, Water and Wind cards now open in the right side panel on wide screens (phones keep the floating cards); the ground-water block list counts only blocks that really lie in the area (a block needs about 15 % of the area's samples, or about 15 % of its own area inside; checked against all 24 districts: 21 match their own block count exactly, 3 have one extra at the border); Hindi for the card, the report and the place report.

**Redesign and closing checks (15 Dec 2026):**
- The card is chart-led (`context/waterViz.ts`, `regionWaterCard.ts`): three headline figures, a flow diagram of the streams in and out (band width = land drained at the largest crossing), bars for dams, canals, wells over limits, village sources and CPCB BOD (dashed line at the 3 mg/l criterion), stacked bars for ground water classes and land cover, a table of stations, and folds for the long lists and the fine print. Hindi for every new string (`hiWater.ts`, `translate.test.ts`).
- On the 2D map, each of the six largest incoming rivers is traced up its main stem (`followUpstream` in `lib/hydro.ts`, down to 10 km2) as a blue line, stopped where it would enter the area itself.
- In the 3D slab (only for the district the model is of), the path each large incoming river takes through the area is drawn in blue, with a blue ring where it comes in and an amber ring where a large river leaves (`lib/slabRegionWater.ts`, `setRegionWater` in the engine). The slab is cut to the outline, so the land above and the streams outside cannot be drawn there; the card says everything else.
- **Basin second check, done:** `lib/basinDivides.test.ts` follows the water of 8,000+ cells sampled across the state and counts crossings between the India-WRIS sub-basin outlines. In the run of 25,446 cells, 632 passed from "Gandak and others" into the lower Ganga (the main stem they join, expected) and 32 (0.13 %) crossed between other outlines, all within a cell or two of an outline edge. The outlines and the grid's divides agree.
- **Dam catchments, left at 15 of 71 on purpose:** of the other 56, most sit on streams of under 100 km2 that our river layer does not hold, so the stream next to the dam point cannot be matched to the dam's river (the point is rough); a catchment figure there would be unchecked. Loosening the rule would add unverifiable numbers, against the "published or verified only" rule.
- **Sone, checked 15 Dec 2026, and the grid is short:** the only published figure found is the whole basin, 70,228 km² (Bihar Water Resources Department, "Basin at a Glance" page, citing the Second Bihar State Irrigation Commission report, 1994; a secondary source; India-WRIS and CWC pages gave no figure, Wikipedia none). The grid's catchment of the Sone at Koelwar (84.81 E, 25.60 N) is 47,705 km² on the full compute grid (also about 47,000 at Dehri), about a third under. It spans 80.72 to 84.83 E and 22.69 to 25.62 N, so the grid's own edges do not cut it; the cause is not found (the Sone's upper basin is flat and crossed by large reservoirs, which a terrain-only flow model handles badly, but this is a guess). Consequence: where water comes in by the Sone (Garhwa, Palamu), the inflow area is shown as "at least", with a note quoting the published figure (`soneBasin` in `computeRegionWater`; test `hydroValidation.test.ts`, which fails if the grid ever moves within 80 % of the published figure, to prompt dropping the caveat). Dam catchments in Jharkhand check within a few per cent, so the shortfall is on the Sone's upper basin outside the state. Not done: finding the cause, or a second published figure (a CWC gauge-site catchment such as Koelwar or Indrapuri) to confirm the 70,228.

**Still to do:** a Hindi reader should check the new Hindi before it is public. The reference image for the flow diagram was never received (the diagram follows the written description).


## Decisions needed from the owner

1. **Figures the model calculates.** "26 km² drains here", "6.1 km path" and "5 villages on that land" are our own calculations, not published facts. The rules say published figures only. Options: keep them but label as a "model estimate" everywhere, or show the map and the named places and rivers only, with no area or length figures.
2. **Beyond the state.** Is water entering from neighbouring states in scope? It is the honest answer to "where does it come from" for the Damodar, Subarnarekha and Sone, but needs a larger grid.
3. **Order.** Recommended: 1, then 2, then 3, then 4, with 5 alongside each.

## Do not claim

Pollution tracing, flood or drought prediction, how much water arrives, or that anything reaches a place. The existing panel text already says this; keep it on every new card.
