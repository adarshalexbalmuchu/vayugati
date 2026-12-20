/**
 * The Jharkhand context layers: one definition shared by the layer panel
 * (MapLayerControl), the Map page and the map renderer (CityContextLayers).
 * Pure: no React, no MapLibre.
 *
 * Every note names its source and date. OpenStreetMap layers are
 * volunteer-mapped and incomplete, and say so.
 */

import { COLUMN_SCALE } from './columns'
import { IS_INDIA, MAP_STATE, hasLayer } from './mapState'

export interface ContextLayerDef {
  key: string
  label: string
  note: string
  /** On by default. */
  on: boolean
}

/** Classes of the water bodies by block layer: water bodies per 100 km\u00B2 (class i is below break i, the last is the highest). */
export const WATERBODY_BREAKS = [50, 100, 150, 200, 300] as const
export const WATERBODY_COLORS = ['#EAF3FB', '#C6DCF1', '#8FBDE6', '#4F93D0', '#1E6AB4', '#0B3C7D'] as const
export function waterBodyClassLabel(i: number): string {
  if (i === 0) return `Fewer than ${WATERBODY_BREAKS[0]} per 100 km\u00B2`
  if (i >= WATERBODY_BREAKS.length) return `${WATERBODY_BREAKS[WATERBODY_BREAKS.length - 1]} or more per 100 km\u00B2`
  return `${WATERBODY_BREAKS[i - 1]} to ${WATERBODY_BREAKS[i]} per 100 km\u00B2`
}

/** Classes of the population density layer: people per km2 at the 2011 Census (class i is below break i, the last is the highest). */
export const POPULATION_BREAKS = [200, 300, 450, 700, 1000] as const
export const POPULATION_COLORS = ['#FFF3C4', '#FCD78A', '#F6A95B', '#E4743F', '#B8402F', '#7A1F3D'] as const
export function populationClassLabel(i: number): string {
  if (i === 0) return `Under ${POPULATION_BREAKS[0]} people per km\u00B2`
  if (i >= POPULATION_BREAKS.length) return `${POPULATION_BREAKS[POPULATION_BREAKS.length - 1].toLocaleString('en-IN')} or more`
  return `${POPULATION_BREAKS[i - 1]} to ${POPULATION_BREAKS[i]}`
}

/** Colours of the tested wells: by which of the two limits a sample was over (ingest/scripts/jharkhand/water_quality.py). */
export const WATER_TEST_COLORS = { fluoride: '#D9480F', nitrate: '#7B2FBF', both: '#7F0D0D', none: '#A9D6F5' } as const

export const waterTestColor = (over: unknown): string => WATER_TEST_COLORS[over as keyof typeof WATER_TEST_COLORS] ?? WATER_TEST_COLORS.none

/** Minerals of the mines and quarries layer: the colour of an outline and its legend entry. `unknown` is a mine or quarry whose mineral no source states. */
export const MINERAL_CLASSES = [
  { key: 'coal', label: 'Coal', color: '#3A3A3A' },
  { key: 'iron_ore', label: 'Iron ore', color: '#B5472B' },
  { key: 'bauxite', label: 'Bauxite', color: '#E08A2E' },
  { key: 'mica', label: 'Mica', color: '#8E6BBF' },
  { key: 'uranium', label: 'Uranium or copper', color: '#2E9E5B' },
  { key: 'limestone', label: 'Limestone', color: '#5B8DB8' },
  { key: 'stone', label: 'Stone, sand or gravel', color: '#8A8A8A' },
  { key: 'unknown', label: 'Mineral not stated', color: '#8D5A3B' },
] as const
export type MineralKey = (typeof MINERAL_CLASSES)[number]['key']
export const mineralLabel = (key: string): string => MINERAL_CLASSES.find((m) => m.key === key)?.label ?? 'Mineral not stated'

const LAYER_DEFS = [
  { key: 'districts', label: 'State and district outlines', on: true,
    note: 'Jharkhand and its 24 districts. Outlines combine three open datasets (Datameet / Census 2011, OpenStreetMap, geoBoundaries), chosen per district to match official areas and 42 towns of known district (0.9% mean difference, 4.1% at most). Not Survey of India’s own file. Click a district, or pick one: it is shown alone, with its profile, and every layer you switch on then shows inside that district only. \u201cWhole state\u201d goes back.' },
  { key: 'landcover', label: 'Land cover (European Space Agency, 2021)', on: false,
    note: 'Satellite-mapped land cover at 10 m by the European Space Agency (2021), shown at about 150 m: tree cover, cropland, built-up, bare ground and mines, water. An estimate from satellite pictures, not a land survey; its tree cover is not the official forest cover.' },
  { key: 'nightlights', label: 'Night lights (NASA Black Marble 2025)', on: false,
    note: 'Lights seen from space at night over 2025, from NASA\u2019s VIIRS satellite (Black Marble annual composite, about 460 m, moon and viewing angle corrected, linear colours from 0 to 60 nW/(cm2 sr), no cut-off of ours). It shows light, not industry or pollution: towns, mines, flares, fires and lit roads all glow.' },
  { key: 'satellite', label: 'Satellite imagery', on: false, note: 'Satellite imagery: Esri World Imagery (Esri, Vantor, Earthstar Geographics, and the GIS User Community), about 1 m or finer in most places; its date varies by place.' },
  { key: 'elevation', label: 'Elevation (colours)', on: false,
    note: 'Height above sea level as colours: green low, then yellow and brown, pale high. For the whole state or, with a district open, stretched across that district\u2019s own range so its hills and valleys show; the legend gives the numbers. Height of the ground from FABDEM (University of Bristol), about 30 m, with trees and buildings taken out by its makers, as it was in 2011\u20132015: mine pits and dumps have changed since. Click the map for the height at a point.' },
  { key: 'terrainslope', label: 'Slope (FABDEM, FAO 2006 classes)', on: false,
    note: 'Slope: how steep the ground is, in per cent (rise over run), worked out from the FABDEM elevation model (University of Bristol; the ground as it was in 2011 to 2015; 30 m averaged to 90 m), drawn at about 180 m. The classes are the slope boundaries of the FAO Guidelines for soil description (2006); its four flattest classes are shown as one, under 2 %, because a 90 m model cannot tell them apart. An estimate from a model, not a survey: cliffs, quarries and embankments are smoothed.' },
  { key: 'terrainaspect', label: 'Aspect (FABDEM)', on: false,
    note: 'Aspect: the compass direction a slope faces, which is the direction it points downhill, so water on a south-facing slope runs south. Worked out from the FABDEM elevation model (University of Bristol; the ground as it was in 2011 to 2015; averaged to 90 m), drawn at about 180 m. Left blank where the ground is under 2 % slope, because a model of this size cannot give a reliable direction on nearly level ground. Warm colours face the midday sun (south and west). An estimate, not a survey.' },
  { key: 'terrainwetness', label: 'Topographic Wetness Index (FABDEM)', on: false,
    note: 'Topographic Wetness Index, ln(a / tan b) (Beven and Kirkby 1979): high where much water arrives from uphill over gentle ground (valley floors, hollows), low on hilltops and steep slopes. From the FABDEM elevation model (University of Bristol; the ground in 2011 to 2015; 90 m) with D-Infinity flow (Tarboton 1997), drawn at about 180 m. A relative index from terrain alone, not soil moisture, ground water or flooding; it does not know dams, canals or drains.' },
  { key: 'relief', label: 'Shaded relief and contours', on: false,
    note: 'Hill shading from FABDEM (University of Bristol), about 30 m, the ground with trees and buildings taken out, as it was in 2011\u20132015. Contour lines every 10 to 100 m (from zoom 9), when MapTiler is available, come from MapTiler\u2019s own heights, so they can differ a little from the shading.' },
  { key: 'protected', label: 'Protected areas', on: false,
    note: 'The 11 wildlife sanctuaries and the national park of Jharkhand, from the India-WRIS list (Central Water Commission, Ministry of Jal Shakti), with notification year and notified area. Outlines are approximate and can differ from the notified area; click one to compare.' },
  { key: 'majorrivers', label: 'Major rivers (India-WRIS)', on: false,
    note: 'The main rivers India-WRIS (Central Water Commission, Ministry of Jal Shakti) maps in Jharkhand, with the basin each belongs to. Smaller streams are in the OpenStreetMap layer below.' },
  { key: 'basins', label: 'River basins and sub-basins', on: false,
    note: 'Basins and sub-basins of the Central Water Commission, from India-WRIS: the river system each area drains into.' },
  { key: 'water', label: 'Named streams and lakes (OpenStreetMap)', on: false,
    note: 'Rivers, streams, canals and lakes that have a name in OpenStreetMap (3 Nov 2026); unnamed ones are left out. Volunteer-mapped, so incomplete: see Major rivers and Surface water over time for fuller coverage.' },
  { key: 'canals', label: 'Canals (India-WRIS)', on: false,
    note: 'Irrigation and other canals of the water-resource projects recorded in India-WRIS (Central Water Commission), with canal type and project name.' },
  { key: 'groundwater', label: 'Ground water by block (Central Ground Water Board, 2025)', on: false,
    note: 'Ground water status of each of the 264 blocks in the Central Ground Water Board assessment of 2025 (Dynamic Ground Water Resources of India), via India-WRIS: safe, semi-critical, critical or over-exploited, by how much of the yearly extractable ground water is drawn (a CGWB estimate); one block is not assessed. The status is for the whole block, not a well. Click a block for the figures.' },
  { key: 'watertests', label: 'Tested wells: fluoride and nitrate (Central Ground Water Board, 2024)', on: false,
    note: '150 wells the Central Ground Water Board tested in 2024, before and after the monsoon (Ground Water Quality Year Book of Jharkhand). Coloured if fluoride was over 1.5 mg/L or nitrate over 45 mg/L in either test (drinking water limits, BIS IS 10500). Pale blue: both within limits when sampled, which does not show the water is safe. Only these wells are shown: a place without one is not known to be safe. Arsenic and iron are not in these results. Click a well for its values.' },
  { key: 'riverquality', label: 'River water readings (Central Water Commission, 2025)', on: false,
    note: 'The latest reading of 2025 at each of 19 Central Water Commission sampling stations on rivers, as published on data.gov.in: one sample on one day, with its date. Click a station for its latest pH, oxygen, BOD, conductivity, dissolved solids, nitrate and fluoride, and a chart of past readings. Only these stations are shown: other rivers and stretches are not measured here. One station on the state border is left out.' },
  { key: 'surfacewater', label: 'Surface water over time (EU Joint Research Centre)', on: false,
    note: 'How often each spot was water between 1984 and 2021, from Landsat satellite images (European Commission JRC Global Surface Water, 30 m, shown at about 90 m): pale blue = rarely water (flooded now and then), dark blue = almost always water (lakes, reservoirs, wide rivers). Shows tanks, reservoirs and flood plains the maps of rivers miss. Satellite-derived: small or shaded water can be missed.' },
  { key: 'waterbodies', label: 'Water bodies by block (Census of Water Bodies)', on: false,
    note: 'How many ponds, tanks, reservoirs, lakes and check-dams each block has per 100 km\u00B2, from the First Census of Water Bodies (2018-19, Ministry of Jal Shakti; about 107,000 counted). Click a block for the counts by type, how many are in use and who owns them. Shown by block because the census positions are rough (typically 300 to 500 m from the water in satellite images), too rough for single points. A few records beside a block border may be counted in the neighbouring block.' },
  { key: 'population', label: 'Population density by district (Census 2011)', on: false,
    note: 'People per square kilometre in each district at the Census of India 2011 (district totals, Table A-02; area from Survey of India as given by the Forest Survey of India). 2011 is the latest census, so today\u2019s numbers are higher; the next is planned for 2027. Shown by district because village points counted into blocks do not add up to the district Census totals (boundaries have moved). Click a district for its figures.' },
  { key: 'services', label: 'Markets, banks, fuel and bus stands (rural roads programme, PMGSY)', on: false,
    note: 'Banks, fuel stations, bus stands, notified markets, warehouses, cold storage and agro industry surveyed by the Ministry of Rural Development for the rural roads programme (PMGSY), 2019 to 2021. A field survey, not a register; partial: no counts or rankings.' },
  { key: 'healthcentres', label: 'Government health centres (directory of 2016)', on: false,
    note: '8,237 government sub-centres, health centres and hospitals of Odisha in the All India Health Centres Directory as on 7 October 2016, so some may since have moved, closed or changed. Primary health centres show from closer in, sub-centres closer still. 195 of the 8,432 listed are left out: their positions are too rough or fall outside the district named.' },
  { key: 'healthcounts', label: 'Government health centres by district (Health Ministry, 2025)', on: false,
    note: 'Government sub-centres, health centres and hospitals functioning in each district on 31 March 2025, from the Health Ministry\u2019s Health Dynamics of India 2024-25. Click a district for its figures. They are counts, not places: no list with trustworthy positions was found. Every district is one colour. The counts do not say how well a centre is staffed or equipped.' },
  { key: 'localgov', label: 'Block and panchayat headquarters (rural roads programme, PMGSY)', on: false,
    note: 'Block and gram panchayat headquarters as surveyed by the Ministry of Rural Development for the rural roads programme (PMGSY), 2019 to 2021. Positions are those of the survey.' },
  { key: 'monitors', label: 'Registered water monitoring sites (India-WRIS)', on: false,
    note: 'Sites registered in India-WRIS for ground water level, water quality, rainfall and reservoir monitoring (CGWB, CWC, CPCB, the state, DVC). A register of sites, not of working monitors: most publish no open readings, and open daily flow exists for only five CWC gauges in Jharkhand. No counts or readings are shown.' },
  { key: 'aquifers', label: 'Major aquifers (Central Ground Water Board)', on: false,
    note: 'The main aquifer rock types of Jharkhand (sandstone, gneiss, alluvium and others) from the Central Ground Water Board aquifer map, via India-WRIS. A generalised map, not a well-level survey.' },
  { key: 'waterflow', label: 'Water flow (click the map)', on: false,
    note: 'Switch on, then click anywhere: the land that drains to that point and the path surface water takes downstream until it leaves Jharkhand. Surface flow only, from terrain (FABDEM, University of Bristol, 90 m; checked against four large dams\u2019 catchments, within 5%): it does not show ground water or springs, ignores dams, canals and pumping, and can go wrong at reservoirs. The panel adds the block\u2019s ground water status (CGWB). Rivers: India-WRIS. You can also ask the assistant.' },
  { key: 'dams', label: 'Large dams', on: false,
    note: 'Large dams in the National Register of Large Dams (Central Water Commission), via India-WRIS: height, year, reservoir size, purpose and owner. Reservoir size is left out for six dams where official records disagree. Smaller dams are not in the register.' },
  { key: 'places', label: 'Towns and villages (Census 2011)', on: false,
    note: '227 of the 228 towns and 32,073 of the 32,394 villages of the Census of India 2011. People and households are from the Census\u2019s Primary Census Abstract; positions and areas from the Census directories in India-WRIS (Ministry of Jal Shakti). Villages appear from zoom 10. Points are village centres and approximate. Click one for its Scheduled Tribe and Scheduled Caste counts too (Primary Census Abstract 2011).' },
  { key: 'railways', label: 'Railways and stations', on: false,
    note: 'Railway lines, coal sidings and stations from OpenStreetMap (3 Nov 2026).' },
  { key: 'roads', label: 'Main roads', on: false,
    note: 'Main roads from OpenStreetMap (trunk, primary and secondary; 3 Nov 2026).' },
  { key: 'power', label: 'Power lines and substations', on: false,
    note: 'Transmission lines and substations from OpenStreetMap (3 Nov 2026).' },
  { key: 'coalmines', label: 'Coal mines (Global Energy Monitor)', on: false,
    note: '91 Jharkhand coal mines from Global Energy Monitor (August 2026), only those it places exactly: not a complete list. Where the tracker puts a mine on or within 250 m of a mapped coal outline (satellite 2019, OpenStreetMap) or its own boundary, the outline is drawn; this does not mean the whole outline is that mine. Others, often underground or planned, are small rings.' },
  { key: 'mining', label: 'Mines and quarries (all minerals)', on: false,
    note: 'Mine and quarry outlines from satellite imagery of 2019 (Maus et al. 2022) and OpenStreetMap volunteers, coloured by mineral where a source states it, otherwise \u201cnot stated\u201d. Incomplete: small, recent and most stone and sand workings are missing, so an empty place is not proof of no mining. Clay pits are in the brick yards layer. A 150 km\u00B2 laterite plateau outline (not a mine) is left out.' },
  { key: 'brickyards', label: 'Brick yards and clay pits (OpenStreetMap, partial)', on: false,
    note: 'Brick yards and the clay pits beside them (from zoom 9), as outlines mapped by OpenStreetMap volunteers. A yard with a clay pit next to it is more likely real. Not complete: there is no published full list of kilns, so an empty place may still have one. Kiln type, fuel and whether it works now are not in the data.' },
  { key: 'ironmines', label: 'Iron ore mines (Global Energy Monitor)', on: false,
    note: '13 of 18 Jharkhand iron ore mines from Global Energy Monitor (September 2026), all in West Singhbhum; those placed only approximately are left out. Drawn as mapped iron ore outlines (satellite 2019, OpenStreetMap) where a mine is on or within 250 m of one, otherwise as a small ring. Production is blank where the tracker has none. Chiria is listed as Manoharpur (Dhobil).' },
  { key: 'steelplants', label: 'Steel plants (Global Energy Monitor)', on: false,
    note: '8 of the 12 Jharkhand iron and steel plants in Global Energy Monitor (September 2026) that it places exactly (seven operating, one planned): capacities, not output or emissions. Drawn as the OpenStreetMap industrial area the plant stands in, which may hold more than the plant; others are small rings.' },
  { key: 'cementplants', label: 'Cement plants (Global Energy Monitor)', on: false,
    note: '6 of the 7 Jharkhand cement plants in Global Energy Monitor (July 2026), placed exactly. One burns clinker in a kiln; five grind clinker, which raises dust. Capacities, not output or emissions. Drawn as the OpenStreetMap industrial area the plant stands in, which may hold more than the plant.' },
  { key: 'planunits', label: 'Works named in the clean-air plans', on: false,
    note: 'Seven works listed among the industrial units in the clean-air plans of Ranchi and Jamshedpur (JSPCB, September 2021) that could be tied to a mapped outline by name and place. The other listed units could not be placed; they are in the district panel. The outline is the OpenStreetMap area of the works and may hold more than the unit listed. A listing is not a finding about pollution.' },
  { key: 'renewables', label: 'Solar and hydro plants (Global Energy Monitor)', on: false,
    note: '15 solar and hydro plants from Global Energy Monitor (September 2026) placed exactly; not complete (12 projects placed only approximately, the one wind farm and small solar are left out). Drawn as an outline where OpenStreetMap maps a power plant area there, otherwise as a small ring.' },
  { key: 'coalplants', label: 'Coal power plants (Global Energy Monitor)', on: false,
    note: 'The 15 coal-fired power plants of Jharkhand with a unit operating in Global Energy Monitor (July 2026), with owner, unit capacities and start years, including captive plants of steel and other works. Drawn as the OpenStreetMap power or industrial area the plant stands in; a captive plant\u2019s area may be the whole works.' },
  { key: 'airmonitors', label: 'Air monitors in Jharkhand', on: false,
    note: 'Air monitors of Jharkhand in public records: continuous stations in the national real-time feed, and the manual stations on the CPCB list of 19 November 2024. A dot is drawn only where the position is known (published coordinates in Dhanbad, Jamshedpur and Adityapur, and the junction the Ranchi station is listed at); elsewhere the district is tinted and its manual stations counted. Not a complete list; a monitor shown here does not mean it works.' },
  { key: 'forestloss', label: 'Tree cover loss 2001\u20132025 (time-lapse)', on: false,
    note: 'Where tree cover was lost each year, 2001 to 2025: green stood in 2000, pink is lost since (Hansen et al., Global Forest Watch, 30 m, CC BY 4.0; trees over 5 m with 10%+ canopy). Loss is any removal of trees (felling, mining, fire), not only deforestation. Read where it happened, not how much each year: the satellites and method changed (2011, 2015), so years are not comparable and no totals are shown. A second view compares satellite pictures from 2000 on. Press play.' },
  { key: 'waterchange', label: 'Surface water: before and after (EU Joint Research Centre)', on: false,
    note: 'Permanent surface water in any two of the years 1990, 2000, 2005, 2010, 2015 and 2021, side by side with a line to drag. JRC Global Surface Water v1.4 (European Commission JRC / Copernicus; Pekel et al. 2016), 30 m, shown at about 100 m. Only permanent water: seasonal ponds and flooded fields are left out. Grey marks where the satellites saw too little that year, mostly 1990: water there is not known. Dams on the national register show up in the years after they were built.' },
  { key: 'lightschange', label: 'Night lights: before and after (NASA satellite)', on: false,
    note: 'Lights at night in any two of the years 2013, 2015, 2017, 2019 and 2021, side by side with a line to drag. VIIRS annual night-time lights v2.1 (Earth Observation Group, Colorado School of Mines; Elvidge et al. 2021), about 460 m. Lights seen at night are not industry or pollution: towns, plants, mines and some flares glow, and new lamps look different to the sensor. Cloud-free nights only; the product\u2019s own filtering is used as published, with no cut-off of ours.' },
  { key: 'builtchange', label: 'Built-up area: before and after (EU Global Human Settlement Layer)', on: false,
    note: 'Built-up surface in any two of 1990, 2000, 2010 and 2020, side by side with a line to drag. Global Human Settlement Layer GHS-BUILT-S R2023A (European Commission JRC; Pesaresi et al. 2023), 100 m: a satellite estimate, darker where more of a 100 m square is built. Roads, large roofs and mines can read as built-up, and small villages under trees can be missed. JRC fills in years between its source pictures, so a year is not a separate observation; the 2025 and 2030 extrapolations are left out.' },
  { key: 'burnchange', label: 'Burn scars: before and after (NASA satellite)', on: false,
    note: 'The places the satellite saw burn in any two of 2005, 2010, 2015, 2020 and 2025, side by side with a line to drag, coloured by time of year (darker red earlier, brighter red later). MODIS MCD64A1 v6.1 burned area (Giglio et al.; NASA LP DAAC), 500 m, drawn with the catalog\u2019s own range. It maps burn scars, not active fires: small or short fires and fires under cloud or smoke are missed, and it does not say what burned.' },
  { key: 'no2change', label: 'Air: nitrogen dioxide from space (European satellite Sentinel-5P)', on: false,
    note: 'Nitrogen dioxide in the air column seen from space, in any two of 2019 to 2025 (yearly averages), side by side with a line to drag. Sentinel-5P TROPOMI (ESA / Copernicus), about 5 km, drawn with the catalog\u2019s own range. It is a column over a wide area, not what people breathe at street level and not PM2.5. Higher over steel works, coalfields, power plants and cities. Clouds leave gaps in the averages.' },
  { key: 'rainchange', label: 'Rain: monsoon before and after (CHIRPS rainfall data)', on: false,
    note: 'Rain from June to September (the monsoon as IMD counts it) in any two of 1985, 1990, 1995, 2000, 2005, 2010, 2015, 2020 and 2025, side by side with a line to drag. CHIRPS (Funk et al. 2015; Climate Hazards Center, UC Santa Barbara), satellites tuned with rain gauges, about 5.5 km, drawn with the catalog\u2019s own range. One year says little about the climate. Over the state it averages 1,085 mm a monsoon for 1981 to 2020 (our count), about 6% above IMD\u2019s 1971 to 2020 normal of 1,022.9 mm.' },
  { key: 'seismic', label: 'Earthquake zones', on: false,
    note: 'The seismic zones of India (II lowest to V highest) as published in India-WRIS. Jharkhand lies in zones II to IV.' },
  { key: 'floodextent', label: 'Flood extent 2000\u20132018 (Global Flood Database)', on: false,
    note: 'Where flood water was mapped from satellites in 2000 to 2018, darker where more of the mapped events covered the place (the catalog\u2019s own 0 to 10 scale). Global Flood Database (Tellman et al., Nature 2021; Cloud to Street and Dartmouth Flood Observatory), MODIS, 250 m, permanent water removed with JRC data; CC BY-NC 4.0. Shores of reservoirs that fill in the monsoon can also show. Floods not mapped and floods after 2018 are missing; narrow valleys are too fine for 250 m.' },
  { key: 'blocks', label: 'Blocks (community development blocks)', on: false,
    note: 'The 264 community development blocks, as mapped in India-WRIS (Survey of India / NWIC). Click a block for its district and ground water status.' },
  { key: 'constituencies', label: 'Assembly constituencies', on: false,
    note: 'The 81 assembly constituencies of Jharkhand, as published in India-WRIS.' },
  { key: 'landmarks', label: 'Peaks and waterfalls', on: false,
    note: 'Hill peaks (with height where mapped) and waterfalls from OpenStreetMap.' },
] as const satisfies readonly ContextLayerDef[]

/** The notes above describe Jharkhand's files. Another state's layers have their own notes (and, where they differ, labels, sources and
 *  dates below); a layer whose note is true anywhere (imagery, terrain from FABDEM) keeps the one above. */
const STATE_NOTES: Record<string, Partial<Record<string, string>>> = {
  india: {
    districts: 'States and union territories as published in India-WRIS (Ministry of Jal Shakti).',
  },
  odisha: {
    districts: 'Odisha and its 30 districts, from Datameet\u2019s district map (CC BY 2.5 India), as of the Census of India 2011. Not Survey of India\u2019s own file. Click a district, or pick one, and every layer then shows inside it only.',
    blocks: 'Block units of the 2025 ground water assessment, as published in India-WRIS.',
    constituencies: 'The 147 assembly constituencies of Odisha, as published in India-WRIS.',
    localgov: 'Block and gram panchayat headquarters as surveyed by the Ministry of Rural Development for the rural roads programme (PMGSY), 2019 to 2021. Positions are those of the survey.',
    landcover: 'ESA WorldCover 2021 (10 m, European Space Agency, CC BY 4.0), shown at about 170 m. An estimate from satellite pictures, not a land survey; its tree cover is not the official forest cover.',
    nightlights: 'Lights seen at night from space over 2025: the VIIRS Day/Night Band annual composite v2.2 (Earth Observation Group, Colorado School of Mines; Elvidge et al. 2021), about 460 m, linear colours from 0 to 60 nW/(cm2 sr), no cut-off of ours. It shows light, not industry or pollution: towns, mines, flares, fires and lit roads all glow.',
    protected: 'Wildlife sanctuaries and national parks of Odisha listed in India-WRIS. Outlines are approximate.',
    majorrivers: 'The main rivers India-WRIS (Central Water Commission) maps, with the basin each belongs to.',
    water: 'Rivers, canals and lakes that have a name in OpenStreetMap (19 Dec 2026); unnamed ones are left out.',
    canals: 'Canals of water-resource projects recorded in India-WRIS.',
    groundwater: 'Ground water status of each block unit in the Central Ground Water Board assessment of 2025 (Dynamic Ground Water Resources of India), via India-WRIS: safe, semi-critical, critical or over-exploited, by how much of the yearly extractable ground water is drawn (a CGWB estimate). The status is for the whole block, not a well. Click a block for the figures.',
    riverquality: 'The latest reading of 2025 at each of 33 Central Water Commission sampling stations on rivers, as published on data.gov.in: one sample on one day, with its date. Stations sharing a position show as one point. Click a station for its latest pH, oxygen, BOD, conductivity, dissolved solids, nitrate and fluoride, and a chart of past readings. Only these stations are shown: other rivers and stretches are not measured here. One station on the state border is left out.',
    surfacewater: 'How often each spot was water between 1984 and 2021, from Landsat satellite images (European Commission JRC Global Surface Water, 30 m, shown at about 120 m): pale blue = rarely water (flooded now and then), dark blue = almost always water (lakes, reservoirs, wide rivers). Satellite-derived: small or shaded water can be missed.',
    dams: 'Large dams in the National Register of Large Dams, via India-WRIS. Reservoir capacity is left out until it is checked.',
    aquifers: 'The main aquifer rock types of Odisha from the Central Ground Water Board aquifer map, via India-WRIS. A generalised map, not a well-level survey.',
    monitors: 'Sites registered in India-WRIS for ground water level, water quality, rainfall and reservoir monitoring. A register of sites, not of working monitors: most publish no open readings. No counts or readings are shown.',
    seismic: 'The seismic zones of India (II lowest to V highest) as published in India-WRIS. Odisha lies in zones II and III.',
    places: '221 towns and 51,227 villages of the Census of India 2011. People and households are from the Census\u2019s Primary Census Abstract; positions from the Census directories in India-WRIS (Ministry of Jal Shakti). Villages appear from zoom 10. Points are approximate.',
    population: 'People per square kilometre in each district at the Census of India 2011, as published (Table A-01). 2011 is the latest census, so today\u2019s numbers are higher. Click a district for its figures.',
    services: 'Banks, fuel stations, bus stands, notified markets, warehouses, cold storage and agro industry surveyed by the Ministry of Rural Development for the rural roads programme (PMGSY), 2019 to 2021. A field survey, not a register; partial: no counts or rankings.',
    railways: 'Railway lines and sidings from OpenStreetMap (19 Dec 2026).',
    roads: 'Main roads from OpenStreetMap (trunk, primary and secondary; 19 Dec 2026).',
    power: 'Transmission lines and substations from OpenStreetMap (19 Dec 2026).',
    landmarks: 'Hill peaks (with height where mapped) and waterfalls from OpenStreetMap (19 Dec 2026).',
    mining: 'Mine and quarry outlines from satellite imagery of 2019 (Maus et al. 2022) and OpenStreetMap volunteers, coloured by mineral where a source states it, otherwise \u201cnot stated\u201d. Incomplete: small, recent and most stone and sand workings are missing, so an empty place is not proof of no mining.',
    coalmines: '29 Odisha coal mines from Global Energy Monitor (August 2026), only those it places exactly: not a complete list. Where the tracker puts a mine on or within 250 m of a mapped coal outline (satellite 2019, OpenStreetMap) or its own boundary, the outline is drawn; this does not mean the whole outline is that mine.',
    ironmines: '75 Odisha iron ore mines from Global Energy Monitor (September 2026), only those placed exactly. Drawn as mapped iron ore outlines (satellite 2019, OpenStreetMap) where a mine is on or within 250 m of one, otherwise as a small ring. Production is blank where the tracker has none.',
    steelplants: '20 operating Odisha iron and steel plants from Global Energy Monitor (September 2026), only those it places exactly: capacities, not output or emissions. Drawn as the OpenStreetMap industrial area the plant stands in, which may hold more than the plant; others are small rings.',
    cementplants: '15 operating Odisha cement plants from Global Energy Monitor (July 2026), only those placed exactly: capacities, not output or emissions. Drawn as the OpenStreetMap industrial area where one is mapped there, otherwise as a small ring.',
    coalplants: 'Coal-fired power plants of Odisha with a unit operating or under construction in Global Energy Monitor (July 2026), with owner and unit capacities, including captive plants of metal and other works. Drawn as the OpenStreetMap power or industrial area the plant stands in; a captive plant\u2019s area may be the whole works.',
    renewables: 'Solar and hydro plants of Odisha from Global Energy Monitor (September 2026), only those placed exactly: not a complete list (small solar is left out). Drawn as an outline where OpenStreetMap maps a power plant area there, otherwise as a small ring.',
    floodextent: 'Where flood water was mapped from satellites in 2000 to 2018, darker where more of the mapped events covered the place (the catalog\u2019s own 0 to 10 scale). Global Flood Database (Tellman et al., Nature 2021; Cloud to Street and Dartmouth Flood Observatory), MODIS, 250 m, permanent water removed with JRC data; CC BY-NC 4.0. Shores of reservoirs that fill in the monsoon can also show. Floods not mapped and floods after 2018 are missing; narrow valleys are too fine for 250 m.',
    forestloss: 'Where tree cover was lost each year, 2001 to 2025: green stood in 2000, pink is lost since (Hansen et al., Global Forest Watch, 30 m, CC BY 4.0; trees over 5 m with 10%+ canopy). Loss is any removal of trees (felling, mining, fire), not only deforestation. Read where it happened, not how much each year: the satellites and method changed (2011, 2015), so years are not comparable and no totals are shown. A second view compares Sentinel-2 satellite pictures from 2016 on. Press play.',
    waterchange: 'Permanent surface water in any two of the years 1990, 2000, 2005, 2010, 2015 and 2021, side by side with a line to drag. JRC Global Surface Water v1.4 (European Commission JRC / Copernicus; Pekel et al. 2016), 30 m, shown at about 100 m. Only permanent water: seasonal ponds and flooded fields are left out. Grey marks where the satellites saw too little that year: water there is not known.',
    builtchange: 'Built-up surface in any two of 1990, 2000, 2010 and 2020, side by side with a line to drag. Global Human Settlement Layer GHS-BUILT-S R2023A (European Commission JRC; Pesaresi et al. 2023), shown at about 150 m: a satellite estimate, darker where more of a 100 m square is built. Roads, large roofs and mines can read as built-up, and small villages under trees can be missed. JRC fills in years between its source pictures, so a year is not a separate observation; the 2025 and 2030 extrapolations are left out.',
    rainchange: 'Rain from June to September (the monsoon as IMD counts it) in any two of 1985, 1990, 1995, 2000, 2005, 2010, 2015, 2020 and 2025, side by side with a line to drag. CHIRPS (Funk et al. 2015; Climate Hazards Center, UC Santa Barbara), satellites tuned with rain gauges, about 5.5 km, drawn with the catalog\u2019s own range. One year says little about the climate.',
  },
}

export const CONTEXT_LAYER_DEFS: readonly (typeof LAYER_DEFS)[number][] = MAP_STATE.full
  ? LAYER_DEFS.filter((d) => hasLayer(d.key))
  : LAYER_DEFS.map((d) => ({
      ...d,
      label: MAP_STATE.slug === 'odisha' && d.key === 'nightlights' ? 'Night lights (VIIRS annual composite, 2025)' : d.label,
      note: STATE_NOTES[MAP_STATE.slug]?.[d.key] ?? d.note,
    }) as (typeof LAYER_DEFS)[number])

/** The land inside a town's boundary, shown only for the town that was pressed. */
export const TOWN_AREA_COLOR = '#F2D45C'

export type CityContextLayerKey = (typeof LAYER_DEFS)[number]['key']
export type CityContextVisibility = Record<CityContextLayerKey, boolean>

/** Default visibility (the Command overview uses it as is): the state and district outlines only; the reader switches the rest on (owner, 14 Dec 2026). */
export const DEFAULT_CONTEXT_VISIBLE = Object.fromEntries(
  CONTEXT_LAYER_DEFS.map((d) => [d.key, d.on]),
) as CityContextVisibility

/** Satellite imagery, land cover and night lights are full-map pictures that cover each other, so only one of them
 *  can be seen at a time. The one just switched on wins; the others in the same change are switched off. */
export const BASE_IMAGES = ['satellite', 'landcover', 'nightlights', 'elevation'] as const satisfies readonly CityContextLayerKey[]
export function normalizeBaseImages(
  patch: Partial<CityContextVisibility>,
  current: Partial<CityContextVisibility>,
): Partial<CityContextVisibility> {
  const on = BASE_IMAGES.filter((k) => patch[k] === true)
  if (!on.length) return patch
  // If a patch turns several on at once (e.g. "Defaults"), keep the first in the list that is already on, else the first.
  const keep = on.length === 1 ? on[0] : (on.find((k) => current[k]) ?? on[0])
  const next: Partial<CityContextVisibility> = { ...patch }
  for (const k of BASE_IMAGES) if (k !== keep) next[k] = false
  return next
}

/** The layer panel's key for a context layer. */
export type ContextPanelKey = `ctx_${CityContextLayerKey}`
export const ctxPanelKey = (k: CityContextLayerKey): ContextPanelKey => `ctx_${k}`
export const CONTEXT_PANEL_KEYS: ContextPanelKey[] = CONTEXT_LAYER_DEFS.map((d) => ctxPanelKey(d.key))
export function isContextPanelKey(k: string): k is ContextPanelKey {
  return k.startsWith('ctx_')
}

/** Themes for the on-map layer control, and a colour swatch per layer. */
/** A layer's label in two parts: the subject, to scan a list by, and what stands in brackets after it (source, year, how). */
export function labelParts(label: string): { name: string; detail: string } {
  const m = label.match(/^(.*?)\s*\((.*)\)\s*$/)
  return m ? { name: m[1], detail: m[2] } : { name: label, detail: '' }
}

const ALL_GROUPS: { label: string; keys: CityContextLayerKey[] }[] = [
  { label: 'Boundaries', keys: ['districts', 'blocks', 'constituencies', 'localgov'] },
  { label: 'Imagery and terrain', keys: ['satellite', 'elevation', 'terrainslope', 'terrainaspect', 'terrainwetness', 'relief', 'landcover', 'nightlights'] },
  { label: 'Nature', keys: ['protected', 'landmarks'] },
  { label: 'Compare years', keys: ['forestloss', 'waterchange', 'lightschange', 'builtchange'] },
  { label: 'Fire, air and rain', keys: ['burnchange', 'no2change', 'rainchange', 'airmonitors'] },
  { label: 'Rivers and water', keys: ['majorrivers', 'basins', 'waterflow', 'surfacewater', 'waterbodies', 'water', 'canals', 'dams', 'groundwater', 'watertests', 'riverquality', 'aquifers', 'monitors'] },
  { label: 'Hazards', keys: ['seismic', 'floodextent'] },
  { label: 'People', keys: ['places', 'population', 'services', 'healthcentres', 'healthcounts'] },
  { label: 'Transport and energy', keys: ['railways', 'roads', 'power'] },
  { label: 'Mining and power', keys: ['mining', 'ironmines', 'coalmines', 'steelplants', 'cementplants', 'planunits', 'brickyards', 'coalplants', 'renewables'] },
]

/** The groups as listed for the state on screen: only layers it has, and no empty group. */
export const CONTEXT_GROUPS = ALL_GROUPS.map((g) => ({ ...g, keys: g.keys.filter(hasLayer) })).filter((g) => g.keys.length > 0)

/** The layers that have data, out of all. Those without stay off, whatever was stored from another state. */
export const LAYERS_HERE = CONTEXT_LAYER_DEFS.filter((d) => hasLayer(d.key)).length
export function onlyHere(v: CityContextVisibility): CityContextVisibility {
  if (MAP_STATE.layers == null && !MAP_STATE.missing) return v
  return Object.fromEntries(Object.entries(v).map(([k, on]) => [k, on && hasLayer(k)])) as CityContextVisibility
}

export const CONTEXT_SWATCH: Record<CityContextLayerKey, string> = {
  districts: '#2E2219', satellite: '#4A5D3A', relief: '#A9814F', elevation: '#C5D98A', landcover: '#006400',
  nightlights: '#E9B949', terrainslope: '#C98A3E', terrainaspect: '#E07A3F', terrainwetness: '#4388BC', protected: '#1B5E20', water: '#3B82C4', landmarks: '#6D4C41',
  majorrivers: '#1D6FB8', basins: '#5B7FA6', dams: '#0B3C7D', waterflow: '#2563EB',
  canals: '#4FA3D9', coalmines: '#212121', mining: '#8D5A3B', forestloss: '#E8742C', waterchange: '#00B8D4', lightschange: '#D98A00', builtchange: '#9C4A2B', burnchange: '#C61503', no2change: '#7B2FBF', rainchange: '#0AAB1E', floodextent: '#1341E8', brickyards: '#C2571A', ironmines: '#B5472B', steelplants: '#5C4B8A', planunits: '#7A5C9E', cementplants: '#6B7280', renewables: '#F2B01E', coalplants: '#B23A48', airmonitors: '#5E35B1', aquifers: '#8FB8A8', seismic: '#F08A4B', groundwater: '#E8B93C', watertests: '#D9480F', riverquality: '#6A1B9A', healthcentres: '#C62828', healthcounts: '#C62828', monitors: '#00796B', surfacewater: '#2878D2', waterbodies: '#4F93D0', population: '#D25532', services: '#546E7A', localgov: '#00ACC1', blocks: '#7A7A7A', constituencies: '#7E57C2',
  places: '#5B4A3A', railways: '#2B2B2B', roads: '#C0392B',
  power: '#8E44AD',
}

/** Who the data of each layer comes from, short, for the strip along the bottom of the map. Only layers that are on are
 *  listed, each source once. The full notes (with dates) are in CONTEXT_LAYER_DEFS and in the popups. */
export const CONTEXT_SOURCES: Record<CityContextLayerKey, string[]> = {
  districts: MAP_STATE.full ? ['Datameet / Census 2011', 'OpenStreetMap contributors (ODbL)', 'geoBoundaries (CC BY 4.0)'] : IS_INDIA ? ['State boundaries: India-WRIS'] : ['Datameet / Census 2011'],
  landcover: ['© ESA WorldCover 2021 (CC BY 4.0)'],
  nightlights: [MAP_STATE.full ? 'NASA Black Marble VNP46A4 (2025)' : 'VIIRS annual night-time lights v2.2, 2025 (Earth Observation Group, Colorado School of Mines)'],
  satellite: ['Esri World Imagery'], // the imagery source adds its own credit to the map as well
  relief: ['FABDEM (Univ. of Bristol, CC BY-NC-SA 4.0)', 'MapTiler contours'],
  elevation: ['FABDEM (Univ. of Bristol, CC BY-NC-SA 4.0)'],
  terrainslope: ['FABDEM (Univ. of Bristol, CC BY-NC-SA 4.0)', 'FAO Guidelines for soil description (2006)'],
  terrainaspect: ['FABDEM (Univ. of Bristol, CC BY-NC-SA 4.0)'],
  terrainwetness: ['FABDEM (Univ. of Bristol, CC BY-NC-SA 4.0)', 'Beven and Kirkby (1979); Tarboton (1997)'],
  protected: ['India-WRIS'],
  majorrivers: ['India-WRIS'],
  basins: ['India-WRIS'],
  waterflow: ['FABDEM (Univ. of Bristol, CC BY-NC-SA 4.0)', 'India-WRIS'],
  water: ['OpenStreetMap contributors (ODbL)'],
  canals: ['India-WRIS'],
  groundwater: ['CGWB', 'India-WRIS'],
  monitors: ['India-WRIS'],
  watertests: ['CGWB'],
  riverquality: ['Central Water Commission, via data.gov.in (Government Open Data License - India)'],
  healthcounts: ['Health Dynamics of India 2024-25 (Ministry of Health and Family Welfare)'],
  healthcentres: ['All India Health Centres Directory 2016 (Ministry of Health and Family Welfare), via data.gov.in (Government Open Data License - India)'],
  surfacewater: ['JRC Global Surface Water (European Commission)'],
  waterbodies: ['Census of Water Bodies (Ministry of Jal Shakti), via data.gov.in'],
  population: ['Census of India 2011'],
  services: ['PMGSY Rural Dataset (Ministry of Rural Development, omms.nic.in), Government Open Data License - India'],
  localgov: ['PMGSY Rural Dataset (Ministry of Rural Development, omms.nic.in), Government Open Data License - India'],
  aquifers: ['CGWB', 'India-WRIS'],
  dams: ['CWC', 'India-WRIS'],
  places: ['Census of India 2011', 'India-WRIS'],
  railways: ['OpenStreetMap contributors (ODbL)'],
  roads: ['OpenStreetMap contributors (ODbL)'],
  power: ['OpenStreetMap contributors (ODbL)'],
  coalmines: ['Global Energy Monitor (CC BY 4.0)', 'Maus et al. 2022, PANGAEA (CC BY-SA 4.0)', 'OpenStreetMap contributors (ODbL)'],
  brickyards: ['OpenStreetMap contributors (ODbL)'],
  forestloss: ['Hansen et al. / Global Forest Watch (CC BY 4.0)', 'Sentinel-2 cloudless by EOX (CC BY-NC-SA 4.0)'],
  waterchange: ['JRC Global Surface Water (European Commission JRC / Copernicus)', 'National Register of Large Dams (CWC)'],
  lightschange: ['VIIRS night-time lights (Earth Observation Group, Colorado School of Mines)'],
  builtchange: ['Global Human Settlement Layer (European Commission JRC)'],
  burnchange: ['MODIS burned area MCD64A1 (NASA LP DAAC)'],
  no2change: ['Sentinel-5P TROPOMI (ESA / Copernicus)'],
  rainchange: ['CHIRPS rainfall (Climate Hazards Center, UC Santa Barbara)'],
  floodextent: ['Global Flood Database (Tellman et al. 2021; Cloud to Street, Dartmouth Flood Observatory)'],
  ironmines: ['Global Energy Monitor (CC BY 4.0)', 'Maus et al. 2022, PANGAEA (CC BY-SA 4.0)', 'OpenStreetMap contributors (ODbL)'],
  steelplants: ['Global Energy Monitor (CC BY 4.0)', 'OpenStreetMap contributors (ODbL)'],
  cementplants: ['Global Energy Monitor (CC BY 4.0)', 'OpenStreetMap contributors (ODbL)'],
  planunits: ['JSPCB clean-air action plans, Ranchi and Jamshedpur (2021)', 'OpenStreetMap contributors (ODbL)', 'Global Energy Monitor (CC BY 4.0)'],
  renewables: ['Global Energy Monitor (CC BY 4.0)', 'OpenStreetMap contributors (ODbL)'],
  mining: ['Maus et al. 2022, PANGAEA (CC BY-SA 4.0)', 'OpenStreetMap contributors (ODbL)', 'Global Energy Monitor (CC BY 4.0)'],
  coalplants: ['Global Energy Monitor (CC BY 4.0)', 'OpenStreetMap contributors (ODbL)'],
  airmonitors: ['CPCB real-time feed (data.gov.in)', 'CPCB manual station list (19 Nov 2024)', 'Dhanbad city action plan, National Clean Air Programme', 'Jharkhand State Pollution Control Board: Saraikela action plan', 'OpenStreetMap contributors (ODbL)'],
  seismic: ['India-WRIS'],
  blocks: ['India-WRIS'],
  constituencies: ['India-WRIS'],
  landmarks: ['OpenStreetMap contributors (ODbL)'],
}

/** The date of each layer's data, only where its note or label states one (a test holds this to those words). */
const ALL_DATES: Partial<Record<CityContextLayerKey, string>> = {
  districts: 'Census 2011 and later open outlines',
  landcover: '2021', nightlights: '2025', satellite: 'Varies by place', elevation: '2011 to 2015', terrainslope: '2011 to 2015', terrainaspect: '2011 to 2015', terrainwetness: '2011 to 2015', relief: '2011 to 2015', water: '3 Nov 2026', groundwater: '2025 assessment', watertests: '2024', riverquality: '2025', healthcentres: '7 October 2016', healthcounts: '31 March 2025',
  surfacewater: '1984 to 2021', waterbodies: '2018-19', population: '2011', services: '2019 to 2021', localgov: '2019 to 2021', places: '2011',
  railways: '3 Nov 2026', roads: '3 Nov 2026', power: '3 Nov 2026',
  coalmines: 'August 2026', mining: 'Satellite 2019, with OpenStreetMap', ironmines: 'September 2026', steelplants: 'September 2026',
  cementplants: 'July 2026', planunits: 'September 2021 plans', renewables: 'September 2026', coalplants: 'July 2026', airmonitors: 'Public records, 2024 and later',
  forestloss: '2001 to 2025', waterchange: '1990 to 2021', lightschange: '2013 to 2021', builtchange: '1990 to 2020',
  burnchange: '2005 to 2025', no2change: '2019 to 2025', rainchange: '1985 to 2025', floodextent: '2000 to 2018',
}
/** Where another state's files were taken on a different day from Jharkhand's. */
const STATE_DATES: Record<string, Partial<Record<CityContextLayerKey, string>>> = {
  odisha: { water: '19 Dec 2026', railways: '19 Dec 2026', roads: '19 Dec 2026', power: '19 Dec 2026' },
}
export const LAYER_DATES: Partial<Record<CityContextLayerKey, string>> = Object.fromEntries(
  Object.entries({ ...ALL_DATES, ...STATE_DATES[MAP_STATE.slug] }).filter(([key]) => hasLayer(key)),
)

/** Sources of the district profile (shown while a district is open). */
export const DISTRICT_PROFILE_SOURCES = ['Census of India 2011', 'FSI India State of Forest Report 2023', 'FABDEM (Univ. of Bristol)', 'ESA WorldCover 2021', 'CGWB 2025', 'Global Energy Monitor']

/** The sources of the layers that are on, each once, in layer order. */
export function activeSources(v: Partial<CityContextVisibility>): string[] {
  const seen = new Set<string>()
  for (const d of CONTEXT_LAYER_DEFS) {
    if (!v[d.key as CityContextLayerKey]) continue
    for (const s of CONTEXT_SOURCES[d.key as CityContextLayerKey]) seen.add(s)
  }
  return [...seen]
}

/** What a layer's symbols mean on the map. Colours match the renderer (CityContextLayers.tsx). */
export interface LegendSymbol {
  shape: 'area' | 'line' | 'dash' | 'dot' | 'ring' | 'ramp' | 'column'
  color: string
  label: string
  /** Shown only while the map is in 3D. */
  only3D?: boolean
}

export const CONTEXT_LEGEND: Record<CityContextLayerKey, LegendSymbol[]> = {
  districts: [{ shape: 'line', color: '#2E2219', label: 'State and district outline' }],
  landcover: [], // the land-cover colour key is shown from its own metadata (landcover_2021.json)
  nightlights: [{ shape: 'ramp', color: 'linear-gradient(90deg,#0b0b12,#f5d76e,#ffffff)', label: 'Lights at night: dark to bright' }],
  satellite: [],
  relief: [{ shape: 'line', color: '#6B4F2E', label: 'Contour line (10 to 100 m)' }],
  elevation: [], // the colour scale is drawn from the current range (see ViewControl.renderLegend)
  terrainslope: [
    { shape: 'area', color: '#EFEBD8', label: 'Under 2 % (flat to very gently sloping)' },
    { shape: 'area', color: '#E4D8A0', label: '2 to 5 % (gently sloping)' },
    { shape: 'area', color: '#D9B85F', label: '5 to 10 % (sloping)' },
    { shape: 'area', color: '#C98A3E', label: '10 to 15 % (strongly sloping)' },
    { shape: 'area', color: '#A8572E', label: '15 to 30 % (moderately steep)' },
    { shape: 'area', color: '#7A2F23', label: '30 to 60 % (steep)' },
    { shape: 'area', color: '#4A1620', label: 'Over 60 % (very steep)' },
  ],
  terrainaspect: [
    { shape: 'area', color: '#3B6FB6', label: 'North' },
    { shape: 'area', color: '#4FA3A5', label: 'North-east' },
    { shape: 'area', color: '#7DB46C', label: 'East' },
    { shape: 'area', color: '#C9D45B', label: 'South-east' },
    { shape: 'area', color: '#E8B04B', label: 'South' },
    { shape: 'area', color: '#E07A3F', label: 'South-west' },
    { shape: 'area', color: '#C8553D', label: 'West' },
    { shape: 'area', color: '#8E5CA8', label: 'North-west' },
  ],
  terrainwetness: [
    { shape: 'area', color: '#F4F1E4', label: 'Under 6 (driest)' },
    { shape: 'area', color: '#DCE8DD', label: '6 to 8' },
    { shape: 'area', color: '#BAD9D4', label: '8 to 10' },
    { shape: 'area', color: '#95C5D2', label: '10 to 12' },
    { shape: 'area', color: '#6BA9CB', label: '12 to 14' },
    { shape: 'area', color: '#4388BC', label: '14 to 16' },
    { shape: 'area', color: '#1F5FA0', label: '16 and over (wettest)' },
  ],
  protected: [{ shape: 'dash', color: '#1B5E20', label: 'Protected area (national park, sanctuary)' }],
  water: [
    { shape: 'area', color: '#3B82C4', label: 'Lake or reservoir (mapped)' },
    { shape: 'line', color: '#3B82C4', label: 'River, stream or canal (mapped)' },
  ],
  majorrivers: [{ shape: 'line', color: '#1D6FB8', label: 'Major river' }],
  basins: [{ shape: 'dash', color: '#5B7FA6', label: 'River basin or sub-basin boundary' }],
  waterflow: [
    { shape: 'area', color: '#2563EB', label: 'Area whose water reaches the clicked point' },
    { shape: 'line', color: '#0B3C7D', label: 'Path of the water downstream' },
    { shape: 'dash', color: '#F59E0B', label: 'Very flat stretch: direction less certain' },
  ],
  dams: [
    { shape: 'dot', color: '#0B3C7D', label: 'Large dam' },
    { shape: 'column', color: '#0B3C7D', label: COLUMN_SCALE.dams.label, only3D: true },
  ],
  places: [
    { shape: 'ring', color: '#2E2219', label: 'City or town (Census 2011)' },
    { shape: 'dot', color: '#5B4A3A', label: 'Village (Census 2011)' },
  ],
  canals: [{ shape: 'line', color: '#4FA3D9', label: 'Canal' }],
  waterchange: [
    { shape: 'area', color: '#1E5AA8', label: 'Permanent water' },
    { shape: 'area', color: '#BDB8AD', label: 'No satellite data that year (not known)' },
  ],
   lightschange: [
    { shape: 'area', color: '#090D1C', label: 'Dark' },
    { shape: 'area', color: '#1E2860', label: 'Faint light' },
    { shape: 'area', color: '#AA692D', label: 'Brighter' },
    { shape: 'area', color: '#FAC34B', label: 'Bright' },
    { shape: 'area', color: '#FFFAE4', label: 'Brightest (60 nW/(cm\u00B2 sr) or more)' },
  ],
  builtchange: [
    { shape: 'area', color: '#E3CFAE', label: 'A little built' },
    { shape: 'area', color: '#C8895A', label: 'Some' },
    { shape: 'area', color: '#9C4A2B', label: 'More built' },
    { shape: 'area', color: '#4F1F12', label: 'Mostly built' },
  ],
  burnchange: [
    { shape: 'area', color: '#4E0400', label: 'Burned early in the year' },
    { shape: 'area', color: '#951003', label: 'Early to middle' },
    { shape: 'area', color: '#C61503', label: 'Middle to late' },
    { shape: 'area', color: '#FF1901', label: 'Burned late in the year' },
  ],
  no2change: [
    { shape: 'area', color: '#000000', label: 'Almost none' },
    { shape: 'area', color: '#0000FF', label: 'Low' },
    { shape: 'area', color: '#800080', label: 'Some' },
    { shape: 'area', color: '#00FFFF', label: 'More' },
    { shape: 'area', color: '#00FF00', label: 'High' },
    { shape: 'area', color: '#FFFF00', label: 'Higher' },
    { shape: 'area', color: '#FF0000', label: 'Highest' },
  ],
  rainchange: [
    { shape: 'area', color: '#001137', label: 'Least rain' },
    { shape: 'area', color: '#0AAB1E', label: 'Some' },
    { shape: 'area', color: '#E7EB05', label: 'More' },
    { shape: 'area', color: '#FF4A2D', label: 'Much' },
    { shape: 'area', color: '#E90000', label: 'Most' },
  ],
  floodextent: [
    { shape: 'area', color: '#C3EFFE', label: 'Flooded in one event' },
    { shape: 'area', color: '#1341E8', label: 'A few events' },
    { shape: 'area', color: '#051CB0', label: 'Several events' },
    { shape: 'area', color: '#001133', label: 'Ten or more events' },
  ],
  forestloss: [
    { shape: 'area', color: '#2E7D32', label: 'Tree cover that stood in 2000' },
    { shape: 'area', color: '#C2185B', label: 'Tree cover lost since 2001' },
    { shape: 'area', color: '#FFB300', label: 'Lost in the last year or so (while playing)' },
  ],
  brickyards: [
    { shape: 'area', color: '#C2571A', label: 'Brick yard (outline mapped in OpenStreetMap)' },
    { shape: 'area', color: '#C9A66B', label: 'Clay pit (brick earth)' },
  ],
  mining: MINERAL_CLASSES.map((m) => ({ shape: 'area' as const, color: m.color, label: m.label })),
  coalplants: [
    { shape: 'area', color: '#B23A48', label: 'Ground where a coal power plant stands' },
    { shape: 'column', color: '#B23A48', label: COLUMN_SCALE.plants.label, only3D: true },
  ],
  airmonitors: [
    { shape: 'dot', color: '#5E35B1', label: 'Continuous monitor' },
    { shape: 'dot', color: '#F57C00', label: 'Manual station (sampled, results later)' },
    { shape: 'area', color: '#F9C795', label: 'District with manual stations, position not published' },
  ],
  planunits: [
    { shape: 'area', color: '#7A5C9E', label: 'Works listed in a clean-air plan (2021)' },
  ],
  cementplants: [
    { shape: 'area', color: '#3F4650', label: 'Cement plant with kiln (makes clinker)' },
    { shape: 'area', color: '#8D96A3', label: 'Cement grinding plant (dust)' },
  ],
  renewables: [
    { shape: 'area', color: '#D99400', label: 'Solar plant (outline)' },
    { shape: 'ring', color: '#D99400', label: 'Solar plant with no outline mapped' },
    { shape: 'ring', color: '#2A7FB8', label: 'Hydro plant (position only)' },
  ],
  steelplants: [
    { shape: 'area', color: '#5C4B8A', label: 'Ground where a steel plant stands' },
    { shape: 'ring', color: '#5C4B8A', label: 'Plant with no outline mapped' },
    { shape: 'ring', color: '#A99BD0', label: 'Planned (position only)' },
  ],
  ironmines: [
    { shape: 'area', color: '#B5472B', label: 'Iron ore workings (mapped outline)' },
    { shape: 'ring', color: '#B5472B', label: 'Mine with no outline mapped: operating' },
    { shape: 'ring', color: '#F9A825', label: 'Proposed (position only)' },
  ],
  coalmines: [
    { shape: 'area', color: '#3A3A3A', label: 'Coal workings (mapped outline)' },
    { shape: 'ring', color: '#212121', label: 'Mine with no outline mapped: operating' },
    { shape: 'ring', color: '#F9A825', label: 'Proposed (position only)' },
    { shape: 'ring', color: '#8E8E8E', label: 'Mothballed or shelved, no outline' },
    { shape: 'ring', color: '#C62828', label: 'Closed, no outline' },
    { shape: 'column', color: '#212121', label: COLUMN_SCALE.mines.label, only3D: true },
  ],
  seismic: [
    { shape: 'area', color: '#FFE9A8', label: 'Zone II (low)' },
    { shape: 'area', color: '#F9C46B', label: 'Zone III (moderate)' },
    { shape: 'area', color: '#F08A4B', label: 'Zone IV (severe)' },
  ],
  aquifers: [
    { shape: 'area', color: '#E8B77A', label: 'Sandstone' },
    { shape: 'area', color: '#F2E08A', label: 'Alluvium' },
    { shape: 'area', color: '#9CC5A1', label: 'Gneiss and basement complex' },
    { shape: 'area', color: '#7FB69E', label: 'Schist' },
    { shape: 'area', color: '#6C7A89', label: 'Basalt' },
    { shape: 'area', color: '#8EC9E8', label: 'Limestone' },
    { shape: 'area', color: '#D98C5F', label: 'Laterite' },
    { shape: 'area', color: '#B8A9C9', label: 'Other (granite, intrusive, quartzite, charnockite)' },
  ],
  groundwater: [
    { shape: 'area', color: '#7CC576', label: 'Block: safe' },
    { shape: 'area', color: '#F2D45C', label: 'Block: semi-critical' },
    { shape: 'area', color: '#F29B4B', label: 'Block: critical' },
    { shape: 'area', color: '#D9534F', label: 'Block: over-exploited' },
    { shape: 'area', color: '#BDBDBD', label: 'Block: not assessed' },
  ],
  watertests: [
    { shape: 'dot', color: WATER_TEST_COLORS.fluoride, label: 'Fluoride over 1.5 mg/L' },
    { shape: 'dot', color: WATER_TEST_COLORS.nitrate, label: 'Nitrate over 45 mg/L' },
    { shape: 'dot', color: WATER_TEST_COLORS.both, label: 'Both over their limits' },
    { shape: 'dot', color: WATER_TEST_COLORS.none, label: 'These two within limits (not a safety test)' },
  ],
  riverquality: [{ shape: 'dot', color: '#6A1B9A', label: 'River sampling station (not coloured by quality)' }],
  healthcounts: [{ shape: 'area', color: '#E9B9B9', label: 'District: click it for its health centre counts' }],
  healthcentres: [
    { shape: 'dot', color: '#7F1D1D', label: 'District or sub-district hospital' },
    { shape: 'dot', color: '#C62828', label: 'Community health centre' },
    { shape: 'dot', color: '#E57373', label: 'Primary health centre (from closer in)' },
    { shape: 'dot', color: '#F4B4B4', label: 'Sub-centre (from closer in still)' },
  ],
  surfacewater: [
    { shape: 'area', color: '#6EB4EB', label: 'Rarely water (flooded now and then)' },
    { shape: 'area', color: '#2878D2', label: 'Often water' },
    { shape: 'area', color: '#083082', label: 'Almost always water (lake, reservoir, wide river)' },
  ],
  waterbodies: [
    ...WATERBODY_COLORS.map((color, i) => ({ shape: 'area' as const, color, label: waterBodyClassLabel(i) })),
  ],
  population: [
    ...POPULATION_COLORS.map((color, i) => ({ shape: 'area' as const, color, label: populationClassLabel(i) })),
  ],
  services: [{ shape: 'dot', color: '#546E7A', label: 'Market, bank, fuel or bus stand (PMGSY survey)' }],
  localgov: [{ shape: 'dot', color: '#00ACC1', label: 'Block or panchayat headquarters (PMGSY survey)' }],
  monitors: [
    { shape: 'dot', color: '#00796B', label: 'Ground water level station' },
    { shape: 'dot', color: '#C2185B', label: 'Water quality station' },
    { shape: 'dot', color: '#0277BD', label: 'Rainfall station' },
    { shape: 'dot', color: '#283593', label: 'Reservoir station' },
  ],
  blocks: [{ shape: 'dash', color: '#7A7A7A', label: 'Block boundary' }],
  constituencies: [{ shape: 'dash', color: '#7E57C2', label: 'Assembly constituency boundary' }],
  railways: [
    { shape: 'line', color: '#2B2B2B', label: 'Railway line' },
    { shape: 'line', color: '#7A4E2D', label: 'Siding or yard' },
    { shape: 'dot', color: '#2B2B2B', label: 'Station' },
  ],
  roads: [{ shape: 'line', color: '#C0392B', label: 'Main road' }],
  power: [
    { shape: 'line', color: '#8E44AD', label: 'Power line' },
    { shape: 'dot', color: '#8E44AD', label: 'Substation' },
  ],
  landmarks: [
    { shape: 'dot', color: '#6D4C41', label: 'Hill peak' },
    { shape: 'dot', color: '#0288D1', label: 'Waterfall' },
  ],
}
