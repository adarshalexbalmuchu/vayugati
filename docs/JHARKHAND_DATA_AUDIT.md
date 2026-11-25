# Jharkhand data audit: what is wrong or can mislead (9 Nov 2026)

Scope: the 34 map layers, the district profile panel and the header weather. "Checked" means I looked at the data or the code on 9 Nov
2026; "not checked" means it is from the layer note or memory. Verdicts: **Fix** (misleading now), **Decide** (owner's call),
**Keep** (honest as labelled, limits stated).

## A. Misleading now (fix first)

| # | Problem | Evidence | Proposed fix |
|---|---|---|---|
| 1 | **Heat detections say "last 5 days" but the file is a snapshot** | `fires_firms_5d.geojson` holds 355 points dated 1 to 5 Nov 2026, built 7 Nov; the pack is static. Every day it ages, and a quiet map reads as "no fires". Checked | Show the snapshot dates in the layer note and popups now; refresh on a schedule or fetch live (FIRMS key exists) |
| 2 | **District panel still lists "Power plants and works"** from the removed industry layer | `district_profiles.json` holds 13 names (8 repeat the coal plants layer, 3 are outside the state); districts with none read "None checked", which implies completeness. Checked | Remove the row, or rebuild it from the Global Energy Monitor coal plants with its limits |
| 3 | **"Water monitoring stations" are a registry, not working monitors** | 1,632 points: 1,011 ground water, 458 water quality, 158 rainfall, 5 reservoir. They are listed stations; most publish no open readings (see the river report findings: 5 CWC gauges have flow). A reader assumes live data. Checked | Rename "Registered water monitoring sites", say how few publish, never count them |
| 4 | **Population density layer vs Census disagree** | WorldPop 2020 totals 40.0 million against 32.99 million in Census 2011; district ratios 1.09 to 1.57. Already stated in the note, but a map colour hides it. Checked (earlier) | Keep as "where people live", never show per-district numbers from it; consider the 2011 Census density as the default |

## B. Out of date or partial by nature

| Layer | Source and date | Limits that can mislead | Verdict |
|---|---|---|---|
| Towns and villages | Census 2011 (15 years old) | Population, households stale; village points are centres, approximate; 32,073 villages, none newer than 2011 | Keep, label the year in every popup |
| Blocks (260) | India-WRIS | Not checked against the current Local Government Directory (blocks and villages change); outlines approximate | Decide: check against LGD |
| Districts | Datameet / OSM / geoBoundaries, chosen per district | Not Survey of India; 0.9% mean area difference (4.1% worst); a border can be off by hundreds of metres | Keep, say "approximate" |
| Assembly constituencies (81) | India-WRIS | Not checked against the current delimitation | Decide |
| Land cover | ESA WorldCover 2021, shown at about 150 m | Generalised; mines, quarries and burnt ground can be mislabelled; 2021 | Keep |
| Night lights | NASA Black Marble 2016 | 10 years old; "glow" is not industry | Decide: drop or replace with a recent annual VIIRS composite |
| Elevation colours, shaded relief | MapTiler Terrain (surface model) | Includes tree tops; three elevation models are in use (MapTiler, Copernicus GLO-90 for district heights, FABDEM for flow), so numbers differ by metres between panels | Keep, say which model each number uses |
| Protected areas | India-WRIS list: 11 sanctuaries and 1 national park | Outlines approximate (the layer note says so); the list is India-WRIS's, not checked against the Forest Department | Keep |
| Major rivers (25) | India-WRIS | Only the major ones; Ganga and Sone are border fragments; no small streams | Keep |
| Basins | India-WRIS (CWC) | Sub-basin lines are generalised | Keep |
| Canals | India-WRIS | Project canals only | Keep |
| Streams, canals and lakes (mapped) | OpenStreetMap, 3 Nov 2026 | 1,951 river lines (520 named), 553 lake shapes (46 named); volunteer-mapped, incomplete, overlaps three other layers | **Decide: remove** (offered earlier) |
| Surface water over time | JRC 1984-2021, 90 m | Satellite: small or shaded water missed; river lines drawn wider when zoomed out | Keep |
| Months with water in 2021 | JRC seasonality, one year | One year only; headwaters (under about 30 m) missing; not groundwater | **Removed 25 Nov 2026** (a one-year view of the same JRC data that "Surface water over time" already shows; the picture files and the `months` step of `open_rasters.py` were deleted) |
| Water bodies by block | Census of Water Bodies 2018-19 | Counts stand; positions are rough (300 to 500 m from satellite water; 23% share coordinates) so no points; 45 records assigned to the nearest block | Keep |
| Ground water by block | CGWB 2020 | Block status for a whole block; an assessment from 2020; newer ones may exist (not checked) | Decide: check for a newer CGWB assessment |
| Major aquifers | CGWB | Generalised map, not well-level | Keep |
| Large dams (71) | National Register of Large Dams | Register only, no small dams; 58 of 71 have no river listed | Keep |
| Water flow tool | FABDEM D8, burned rivers | Surface flow only; reservoir and border paths stop early; flat ground flagged amber; no groundwater, canals or pumping | Keep, stated in the panel |
| Schools, health, markets, headquarters | PMGSY survey 2019-21, via a GitHub copy | A field survey, not a register; mostly public; names as typed; no primary schools; not the official host | Keep, label partial; replace with the official download when reachable |
| Coal mines | Global Energy Monitor, Aug 2026 | 91 of 151 drawn (60 only approximate, left out); not complete; status as of the release | Keep |
| Coal power plants (15) | Global Energy Monitor | Coal-fired only; captive plants included | Keep |
| Railways, main roads, power lines, peaks and waterfalls | OpenStreetMap, 3 Nov 2026 | Roads are trunk, primary and secondary only (9,972 segments), no rural roads; 795 line segments and 235 substations, completeness unknown; 327 peaks (228 named) | Keep, source and date named |
| Earthquake zones | Seismic zones as published in India-WRIS | Regional zoning, not a local hazard | Keep |
| Header weather | Open-Meteo model value, median of 24 districts | A model grid value, not a station reading; the state "median" is a summary of districts | Keep, label as model |
| District climate (rain and wind) | ERA5 about 30 km, 2015-2024 | The climate of an area, not a town | Keep |

## C. Air quality data (the weakest area, and the next focus)

- The map holds **no air quality layer**. The district panel lists "public air monitors" (continuous and manual counts): 4 continuous
  (Jorapokhar, 2 in Dhanbad, Pathardih) from the CPCB feed of 5 Nov 2026 plus planned stations from a tender; not checked since.
- **Jorapokhar** has a stuck NO2 and half its PM2.5 removed by QC (recorded Oct 2026): a station on a map is not a usable record.
- **Heat detections** (A1) are the only air-related layer, and they are not emissions.
- No emission inventory, no kiln locations, no coal fire areas, no traffic counts: any air model for the coalfield rests on assumptions.

## D. Things not yet looked at

Delhi dashboard data (separate); the forecast and attribution outputs; OpenAQ coverage today; the assistant's answers against the data.

## E. Order of work (proposal)

1. Fix A1 to A3 (small, they mislead today). 2. Decide on night lights, OSM water, blocks/constituencies against LGD, ground water
vintage. 3. Move to the air data audit with the live CPCB and OpenAQ feeds.

## F. Done after the audit (9 Nov 2026, owner's decisions)

- **Heat detections removed** (a static snapshot, minimal for Jharkhand, no live feed). Layer, file and assistant guidance gone.
- **District panel**: the partial "Power plants and works" row is replaced by "Coal-fired power plants" from the Global Energy Monitor
  tracker (all 15, with MW); the coal plant popup now also shows parent, coal source, start year and GEM's CO2 and capacity-factor estimates.
- **Water stations** renamed "Registered water monitoring sites" with the limits in the note. **OpenStreetMap water** keeps only named
  features (520 of 1,951 lines, 46 of 553 lakes).
- **Population**: the public layer is now the Census 2011 density by district (official totals, 32,988,134 in all). WorldPop (a model,
  40 million) is not shown; block sums from village points were off by up to 16% for some districts (boundaries moved since 2011) so they were not used.
- **Ground water**: CGWB 2025 assessment (India-WRIS GWR2025), which brings the current 264 blocks (the old outlines had 260); the district
  panel sums the blocks. Block outlines, water body counts and the pack build were redone on the 264 blocks.
- **Elevation**: two models with clear roles. MapTiler Terrain draws the map (hill shading, 3D, contours, colours); FABDEM gives every
  number (district heights, colour ranges, water flow). Copernicus GLO-90 is dropped (district values agreed within a few metres).
- **Schools and health points removed** (PMGSY survey is not a register). Villages and towns say 2011 in every popup row.
- **Night lights** now NASA Black Marble 2025 (VNP46A4, 15 arc-second, annual composite), built by `night_lights.py` from the granule
  downloaded by hand from LAADS (the Earthdata token did not work for scripted download; the account needs the LAADS application approved).
- **Not done, needs your input**: all-fuel power plants (GEM Integrated Power Tracker, a form download); a complete school and health source.
