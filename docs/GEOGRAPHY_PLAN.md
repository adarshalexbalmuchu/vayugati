# Understanding Jharkhand's geography: plan (28 Nov 2026)

## Goal

Someone should be able to understand the geography of Jharkhand, and of their own district, without leaving the platform.
The map answers "where". This adds "what is it, why does it matter, and who says so".

## Four rules

1. **Every statement has a named source**, with a link and the source's own date where it gives one.
2. **Show published values and published categories only.** No areas, totals, percentages or lengths of our own.
3. **Say what we do not have.** A missing fact is shown as missing, never filled from memory.
4. **A dataset speaks only at a scale it can support.** Coarse layers are not shown for a village or a block.

## How it is organised

| Page | Answers | Built from |
|---|---|---|
| River | Which basin, which districts, which large dams, what official pages say | India-WRIS rivers and basins, dam register, district websites |
| Dam | Where, on which river, built when, how high, how much it holds, what for | National Register of Large Dams |
| District | Its water: rivers, dams, canal projects, ground water by block, what the administration says | All of the above, CGWB 2025 |
| Basin | Which rivers and dams drain to it | India-WRIS basins |
| Place (next) | The five questions about any spot | Map layers and the water trace |

## Every layer: what it can tell a person

Status: **Facts** = can feed written pages. **Picture** = show it, explain how to read it, state no figures.
**Careful** = partial; never count or rank. **Reference** = helps orientation only.

### Water

| Layer | What a person learns | Must not say | Status |
|---|---|---|---|
| Major rivers (India-WRIS, 25 lines) | Name, basin, districts the mapped line runs in or along | Length, source or flow from our line; the line is a map drawing | Facts |
| River basins and sub-basins | Which river system an area drains to | Our sub-basin names are broad; do not present them as local catchments | Facts |
| Large dams (register, 71) | Year, height, storage, purpose, owner; river for 13 only | Present level or releases; small dams are not in the register | Facts |
| Canals (India-WRIS) | Project name, canal type, where it runs | Whether water flows in it today | Facts (names), Picture (lines) |
| Ground water by block (CGWB 2025) | Block's category and stage of extraction, as published | Anything about one well or water quality | Facts |
| Water bodies by block (census 2018-19) | Ponds, tanks and others per block, owners, in use | Exact positions (too rough); present condition | Facts (by block) |
| Major aquifers (CGWB) | Rock type holding ground water | Depth or yield at a point | Picture |
| Water flow (click) | Land draining to a spot and the path downhill | Dams, canals, drains, flooding; known failure at Panchet | Picture, labelled estimate |
| Surface water over time, before and after (JRC) | Where water has been seen, and change between two years | Small ponds and streams; causes | Picture |
| Flood extent 2000-2018 | Where satellites mapped flood water | Today's flood risk | Picture |
| Rain before and after (CHIRPS) | Monsoon rain in two years, about 5.5 km | Village rainfall; a trend from two years | Picture, district scale or wider |
| Named streams and lakes (OpenStreetMap) | Local names | Completeness | Careful |
| Registered water monitoring sites | That a site is registered | That it works or publishes readings | Careful |

### Land and nature

| Layer | What a person learns | Must not say | Status |
|---|---|---|---|
| Elevation, shaded relief | Hills, plateaus, valleys | Exact heights of peaks; heights are 2000-2015 era | Picture |
| Land cover 2021 | Forest, farm, built, bare, water as mapped | Change over time; exact shares | Picture |
| Protected areas | Name, category, year notified, notified area | Exact boundary | Facts |
| Tree cover loss 2001-2025 | Where tree cover went, by year | That all loss is deforestation; yearly totals | Picture |
| Burn scars | Where fire was seen | Cause; small fires (500 m pixels) | Picture |
| Earthquake zones | Zone II, III or IV | Risk to a building | Facts |
| Peaks and waterfalls (OpenStreetMap) | Names and positions | Completeness | Careful |
| Satellite and aerial pictures | What the ground looks like | Date of every part | Picture |

### People and places

| Layer | What a person learns | Must not say | Status |
|---|---|---|---|
| District outlines | Which district | Legal boundary | Reference |
| Blocks, assembly constituencies | Which block or constituency | Legal boundary | Reference |
| Towns and villages (Census 2011) | 2011 population and area of one place | Today's population; sums for an area | Facts, dated 2011 |
| Population density (2011) | Which districts are denser | Today's figures | Facts, dated 2011 |
| Markets, banks, fuel, bus stands; block and panchayat offices | What was surveyed 2019-2021 | Counts or "none near you" | Careful |
| Built-up before and after | Where building spread | Exact area; recent growth after 2020 | Picture |
| Night lights | Where lights were seen and changed | Wealth or electricity access | Picture |

### Industry, transport, air

| Layer | What a person learns | Must not say | Status |
|---|---|---|---|
| Coal, iron mines; coal, steel, cement, solar and hydro plants (Global Energy Monitor) | Name, owner, status, capacity of listed sites | Completeness; output; emissions; harm to anyone | Facts per site, Careful as a set |
| Mines and quarries outlines, brick yards | Where such ground is mapped | Counts; legality | Careful |
| Railways, roads, power lines | Where they run | Completeness | Reference |
| Air monitors named in public records | Which monitors exist and who runs them | Air quality where there is none | Facts |
| NO2 from space | Wide-area pattern, about 5 km | Street air, PM2.5, health | Picture, district scale or wider |

## What makes this different from a map platform

- It starts from a thing or a place a person knows (a river, a dam, their district), not a layer list.
- Each statement carries its source, and the gaps are written down.
- Pages link to each other and to the map and 3D slab.
- It is not claimed to be first or complete. Area reports exist elsewhere (for example Global Forest Watch for forests).

## Known weak points (found while checking)

- Official river descriptions are thin and uneven: only district administration websites could be read. The Jharkhand Water Resources
  Department site and India-WRIS pages did not open. Rivers without a description say so.
- District pages differ in age (2018 to 2026) and have typing errors; quotes are shown as written.
- Our "Koel" line is the one district pages call South Koel. Two separate lines are both named Karo. The "Brahmani" in Santhal Parganas
  is not the Brahmani of Odisha.
- The dam register names the river for only 13 of 71 dams. We do not guess the others.
- "Districts a river runs in or along" is read from map lines and outlines; a stretch shorter than 3 km in a district is ignored.

## Steps, each with a test before the next

| Step | Work | Continue only if |
|---|---|---|
| 1 (built, local) | River, dam, district and basin pages with checked quotes | The owner finds no wrong statement on the pages they know well |
| 2 | "Read about this" links from the map; water bodies and protected areas on district pages | Two or three new users explain their district unaided |
| 3 | Five-question "story of a place" for any spot | Three unlike test places each get three useful answers |
| 4 | Chatbot answers from these pages only; Hindi | A Hindi reader approves the wording |

## To improve the facts (needs a person)

- Download India-WRIS basin reports for Ganga, Subernarekha and Brahmani-Baitarni in a browser (they did not open from here).
- Ask the Water Resources Department or DVC for river lengths, sources and tributaries.
- Rivers flow figures stay out (paused 9 Nov 2026: only five open gauges, Damodar system classified).
