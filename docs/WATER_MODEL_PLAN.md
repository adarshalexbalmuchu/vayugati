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

## Decisions needed from the owner

1. **Figures the model calculates.** "26 km² drains here", "6.1 km path" and "5 villages on that land" are our own calculations, not published facts. The rules say published figures only. Options: keep them but label as a "model estimate" everywhere, or show the map and the named places and rivers only, with no area or length figures.
2. **Beyond the state.** Is water entering from neighbouring states in scope? It is the honest answer to "where does it come from" for the Damodar, Subarnarekha and Sone, but needs a larger grid.
3. **Order.** Recommended: 1, then 2, then 3, then 4, with 5 alongside each.

## Do not claim

Pollution tracing, flood or drought prediction, how much water arrives, or that anything reaches a place. The existing panel text already says this; keep it on every new card.
