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
- Water from neighbouring states is counted only as far as the grid reaches (about 0.25 deg beyond the state, almost none east); the card says "at least" when the inflow runs off the grid.
- Canals are listed, not modelled: no command areas, no diversions.
- With a district open the card deliberately shows land outside it (that is the answer to the question); the other layers stay inside the district.

**Still to do:** Hindi words for the new card; basin and sub-basin (CWC) names, land cover, ground water stress and mines of the inflow land; each dam's own catchment and what it holds back; a water page in the district export; a phone check.

## Decisions needed from the owner

1. **Figures the model calculates.** "26 km² drains here", "6.1 km path" and "5 villages on that land" are our own calculations, not published facts. The rules say published figures only. Options: keep them but label as a "model estimate" everywhere, or show the map and the named places and rivers only, with no area or length figures.
2. **Beyond the state.** Is water entering from neighbouring states in scope? It is the honest answer to "where does it come from" for the Damodar, Subarnarekha and Sone, but needs a larger grid.
3. **Order.** Recommended: 1, then 2, then 3, then 4, with 5 alongside each.

## Do not claim

Pollution tracing, flood or drought prediction, how much water arrives, or that anything reaches a place. The existing panel text already says this; keep it on every new card.
