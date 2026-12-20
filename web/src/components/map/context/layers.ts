import { IS_INDIA, MAP_STATE, STATES, hasFile } from '../../../lib/mapState'
import { drawPieces, removePieces } from './yearPics'
import { loadYearTopic } from './yearScene'
import { OVERLAYS } from './yearTopics'
import * as maplibregl from '../../../lib/maplibre'
import { BASEMAP_LAYER_FLAG } from '../../../lib/basemaps'
import type { FeatureCollection } from 'geojson'
import { buildColumns, COLUMN_NEAR_FROM_ZOOM, type ColumnKind } from '../../../lib/columns'
import { WATER_LAYER_IDS, WATER_SOURCE_IDS } from '../waterTool'
import { MINERAL_CLASSES, POPULATION_BREAKS, POPULATION_COLORS, TOWN_AREA_COLOR, WATER_TEST_COLORS } from '../../../lib/contextLayers'
import type { CityContextLayerKey, CityContextVisibility } from '../../../lib/contextLayers'
import { COLUMN_DEFS, COLUMN_LAYER_IDS, DISTRICT_SELECTED, LAYERS, MASK_COLOR, MASK_DISTRICT, MASK_STATE, SRC } from './ids'
import { EMPTY_FC, FILES, type LandcoverMeta, NEEDED, type PackData } from './pack'
import { alive, labelFont, maskOutside } from './geo'
import { forgetStack } from './stack'
import { loadWaterBodyBlocks, waterBodyFillExpression } from './waterBodies'
import { removeElevation, removeRelief, removeSatellite } from './terrain'
import { FOREST_LAYER_ID, ForestTimeLayer, loadForestData, registerForestLayer } from './timeLayer'

export const columnCache = new Map<string, Promise<Record<ColumnKind, FeatureCollection>>>()
export function loadColumns(base: string): Promise<Record<ColumnKind, FeatureCollection>> {
  let p = columnCache.get(base)
  if (!p) {
    p = Promise.all(COLUMN_DEFS.map(async (d) => {
      const res = await fetch(`${base}/${FILES[d.file]}`)
      if (!res.ok) throw new Error(`${FILES[d.file]}: HTTP ${res.status}`)
      return [d.kind, buildColumns(d.kind, (await res.json()) as FeatureCollection)] as const
    })).then((e) => Object.fromEntries(e) as Record<ColumnKind, FeatureCollection>)
    p.catch(() => columnCache.delete(base))
    columnCache.set(base, p)
  }
  return p
}

/** Add the column layers (hidden: the view control shows them in 3D). Safe to call again after a style reload. */
export async function addColumns(map: maplibregl.Map, base: string): Promise<void> {
  if (!MAP_STATE.full) return
  const cols = await loadColumns(base)
  if (!alive(map)) return
  for (const d of COLUMN_DEFS) {
    const src = `ctx-col-${d.kind}`
    if (!map.getSource(src)) map.addSource(src, { type: 'geojson', data: cols[d.kind] })
    for (const tier of ['far', 'near'] as const) {
      const id = `ctx-col-${d.kind}-${tier}`
      if (map.getLayer(id)) continue
      map.addLayer({
        id, type: 'fill-extrusion', source: src, filter: ['==', ['get', 'tier'], tier],
        ...(tier === 'far' ? { maxzoom: COLUMN_NEAR_FROM_ZOOM } : { minzoom: COLUMN_NEAR_FROM_ZOOM }),
        layout: { visibility: 'none' },
        paint: { 'fill-extrusion-color': d.color as never, 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-base': 0, 'fill-extrusion-opacity': 0.92 },
      }, map.getLayer(MASK_DISTRICT) ? MASK_DISTRICT : undefined)
    }
  }
}


export function addAll(map: maplibregl.Map, data: PackData, visible: CityContextVisibility, landcover: LandcoverMeta | null, base: string) {
  if (map.getSource(SRC.state)) return
  for (const [k, id] of Object.entries(SRC)) {
    const needed = (NEEDED as readonly string[]).includes(k)
    // tolerance 0 for the site outlines: by default the map throws away shapes too small to see, which at state zoom is nearly every brick yard
    map.addSource(id, { type: 'geojson', data: needed ? data[k as keyof PackData] : hasFile(k) ? `${base}/${FILES[k as keyof typeof FILES]}` : EMPTY_FC, ...(k.endsWith('outlines') ? { tolerance: 0 } : {}) })
  }
  const vis = (key: CityContextLayerKey) => (visible[key] ? 'visible' : 'none') as 'visible' | 'none'
  syncBasemap(map, visible)
  const font = labelFont(map)
  // Rasters first (bottom): land cover, night lights.
  if (landcover) {
    // The picture is about 1 MB: it is fetched when the layer is first switched on (ViewControl.setVisible), not at start-up.
    map.addSource('ctx-landcover', { type: 'image', url: visible.landcover ? `${base}/landcover_2021.png` : BLANK_PNG, coordinates: landcover.coordinates })
    map.addLayer({ id: 'ctx-landcover', type: 'raster', source: 'ctx-landcover', layout: { visibility: vis('landcover') },
      paint: { 'raster-opacity': 0.5, 'raster-resampling': 'nearest' } })
  }
  // Areas
  map.addLayer({ id: 'ctx-protected-fill', type: 'fill', source: SRC.protected, layout: { visibility: vis('protected') },
    paint: { 'fill-color': '#1B5E20', 'fill-opacity': 0.12 } })
  map.addLayer({ id: 'ctx-protected-line', type: 'line', source: SRC.protected, layout: { visibility: vis('protected') },
    paint: { 'line-color': '#1B5E20', 'line-width': 1.4, 'line-dasharray': [3, 2] } })
  map.addLayer({ id: 'ctx-coalboundaries-fill', type: 'fill', source: SRC.coalboundaries, layout: { visibility: vis('coalmines') },
    paint: { 'fill-color': '#212121', 'fill-opacity': 0.22 } })
  map.addLayer({ id: 'ctx-coalboundaries-line', type: 'line', source: SRC.coalboundaries, layout: { visibility: vis('coalmines') },
    paint: { 'line-color': '#212121', 'line-width': 1.2 } })
  // Mines, plants and brick yards are drawn as their mapped ground outlines, thicker when zoomed out so that they can be seen.
  const outlines: [string, string, string, CityContextLayerKey, maplibregl.ExpressionSpecification | string][] = [
    [`${SRC.coaloutlines}-fill`, `${SRC.coaloutlines}-line`, SRC.coaloutlines, 'coalmines', '#3A3A3A'],
    [`${SRC.ironoutlines}-fill`, `${SRC.ironoutlines}-line`, SRC.ironoutlines, 'ironmines', '#B5472B'],
    [`${SRC.coalplantoutlines}-fill`, `${SRC.coalplantoutlines}-line`, SRC.coalplantoutlines, 'coalplants', '#B23A48'],
    [`${SRC.steelplantoutlines}-fill`, `${SRC.steelplantoutlines}-line`, SRC.steelplantoutlines, 'steelplants', '#5C4B8A'],
    [`${SRC.cementplantoutlines}-fill`, `${SRC.cementplantoutlines}-line`, SRC.cementplantoutlines, 'cementplants', ['match', ['get', 'type'], 'integrated', '#3F4650', '#8D96A3']],
    [`${SRC.planunitoutlines}-fill`, `${SRC.planunitoutlines}-line`, SRC.planunitoutlines, 'planunits', '#7A5C9E'],
    [`${SRC.renewableoutlines}-fill`, `${SRC.renewableoutlines}-line`, SRC.renewableoutlines, 'renewables', ['match', ['get', 'kind'], 'hydro', '#2A7FB8', '#D99400']],
    ['ctx-brickyards', 'ctx-brickyards-line', SRC.brickyardoutlines, 'brickyards', '#C2571A'],
  ]
  for (const [fill, line, src, key, color] of outlines) {
    map.addLayer({ id: fill, type: 'fill', source: src, layout: { visibility: vis(key) }, paint: { 'fill-color': color, 'fill-opacity': 0.55 } })
    // a plant or brick yard can be far smaller than a pixel when zoomed out: a thick edge keeps it visible, and thins to its real shape close up
    const small = key !== 'coalmines' && key !== 'ironmines'
    map.addLayer({ id: line, type: 'line', source: src, layout: { visibility: vis(key), 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': color, 'line-width': small ? ['interpolate', ['linear'], ['zoom'], 6, 4, 9, 3.5, 12, 2, 14, 1.2] : ['interpolate', ['linear'], ['zoom'], 6, 2, 10, 1.1] } })
  }
  map.addLayer({ id: 'ctx-seismic-fill', type: 'fill', source: SRC.seismic, layout: { visibility: vis('seismic') },
    paint: { 'fill-color': ['match', ['get', 'zone'], 'II', '#FFE9A8', 'III', '#F9C46B', 'IV', '#F08A4B', 'V', '#D9534F', '#DDDDDD'], 'fill-opacity': 0.5 } })
  map.addLayer({ id: 'ctx-aquifers-fill', type: 'fill', source: SRC.aquifers, layout: { visibility: vis('aquifers') },
    paint: { 'fill-color': ['match', ['get', 'aquifer'], 'Sandstone', '#E8B77A', 'Alluvium', '#F2E08A', 'Gneiss', '#9CC5A1',
      'Basement Gneissic Complex', '#9CC5A1', 'Schist', '#7FB69E', 'Basalt', '#6C7A89', 'Limestone', '#8EC9E8', 'Laterite', '#D98C5F',
      '#B8A9C9'], 'fill-opacity': 0.55 } })
  map.addLayer({ id: 'ctx-groundwater-fill', type: 'fill', source: SRC.blocks, layout: { visibility: vis('groundwater') },
    paint: { 'fill-color': ['match', ['get', 'gw_class'], 'Safe', '#7CC576', 'Semi-Critical', '#F2D45C', 'Critical', '#F29B4B',
      'Over Exploited', '#D9534F', 'Saline', '#8E7CC3', '#BDBDBD'], 'fill-opacity': 0.55 } })
  map.addLayer({ id: 'ctx-blocks-fill', type: 'fill', source: SRC.blocks, layout: { visibility: vis('blocks') },
    paint: { 'fill-color': '#000000', 'fill-opacity': 0 } })
  map.addLayer({ id: 'ctx-water-fill', type: 'fill', source: SRC.water, layout: { visibility: vis('water') },
    paint: { 'fill-color': '#3B82C4', 'fill-opacity': 0.75 } })
  map.addLayer({ id: 'ctx-basins-line', type: 'line', source: SRC.basins, layout: { visibility: vis('basins') },
    paint: { 'line-color': '#5B7FA6', 'line-width': 1.1, 'line-opacity': 0.85, 'line-dasharray': [4, 3] } })
  map.addLayer({ id: 'ctx-rivers-line', type: 'line', source: SRC.rivers, layout: { visibility: vis('water') },
    paint: { 'line-color': '#3B82C4', 'line-width': ['interpolate', ['linear'], ['zoom'], 6,
      ['match', ['get', 'kind'], 'river', 0.8, 0.4], 11, ['match', ['get', 'kind'], 'river', 2.4, 1.2]] } })
  map.addLayer({ id: 'ctx-blocks-line', type: 'line', source: SRC.blocks, minzoom: 6.5, layout: { visibility: vis('blocks') },
    paint: { 'line-color': '#7A7A7A', 'line-width': 0.9, 'line-dasharray': [3, 2] } })
  map.addLayer({ id: 'ctx-assembly-line', type: 'line', source: SRC.assembly, minzoom: 6.5, layout: { visibility: vis('constituencies') },
    paint: { 'line-color': '#7E57C2', 'line-width': 1.1, 'line-dasharray': [5, 3] } })
  map.addLayer({ id: 'ctx-canals-line', type: 'line', source: SRC.canals, minzoom: 7, layout: { visibility: vis('canals') },
    paint: { 'line-color': '#4FA3D9', 'line-width': ['interpolate', ['linear'], ['zoom'], 7, 0.7, 12, 2] } })
  map.addLayer({ id: 'ctx-majorrivers-line', type: 'line', source: SRC.majorrivers, layout: { visibility: vis('majorrivers'), 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#1D6FB8', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 1.5, 11, 3.2] } })
  // population density by district (Census 2011): the district outlines in classes
  map.addLayer({ id: 'ctx-population', type: 'fill', source: SRC.districts, layout: { visibility: vis('population') },
    paint: { 'fill-color': ['step', ['coalesce', ['get', 'density2011'], 0], POPULATION_COLORS[0],
      ...POPULATION_BREAKS.flatMap((b, i) => [b, POPULATION_COLORS[i + 1]])] as unknown as maplibregl.ExpressionSpecification, 'fill-opacity': 0.72 } })
  map.addLayer({
    id: 'ctx-districts-fill',
    type: 'fill',
    source: SRC.districts,
    layout: { visibility: vis('districts') },
    // Near-transparent: the fill is only there so a district can be clicked. On the India view, the states that have layers are shaded.
    paint: IS_INDIA
      ? { 'fill-color': '#2F7D5C', 'fill-opacity': ['match', ['get', 'name'], STATES.map((s) => s.name), 0.3, 0.01] }
      : { 'fill-color': '#FFFFFF', 'fill-opacity': 0.01 },
  })
  map.addLayer({
    id: 'ctx-districts-line',
    type: 'line',
    source: SRC.districts,
    layout: { visibility: vis('districts') },
    paint: { 'line-color': '#5B4A3A', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.6, 10, 1.4], 'line-opacity': 0.8 },
  })
  map.addLayer({
    id: 'ctx-roads-line',
    type: 'line',
    source: SRC.roads,
    minzoom: 7,
    layout: { visibility: vis('roads') },
    paint: {
      'line-color': '#C0392B',
      'line-opacity': 0.75,
      'line-width': [
        'interpolate', ['linear'], ['zoom'],
        7, ['match', ['get', 'highway'], ['motorway', 'trunk'], 1.2, 'primary', 0.7, 0.3],
        11, ['match', ['get', 'highway'], ['motorway', 'trunk'], 2.4, 'primary', 1.6, 1],
      ],
    },
  })
  map.addLayer({ id: 'ctx-railways-siding', type: 'line', source: SRC.railways, filter: ['==', ['get', 'kind'], 'siding'],
    minzoom: 9, layout: { visibility: vis('railways') }, paint: { 'line-color': '#7A4E2D', 'line-width': 1.1 } })
  map.addLayer({ id: 'ctx-railways-main', type: 'line', source: SRC.railways, filter: ['!=', ['get', 'kind'], 'siding'],
    layout: { visibility: vis('railways') },
    paint: { 'line-color': '#2B2B2B', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 1, 11, 2.4] } })
  map.addLayer({ id: 'ctx-power-line', type: 'line', source: SRC.power, filter: ['==', ['get', 'kind'], 'line'],
    layout: { visibility: vis('power') }, paint: { 'line-color': '#8E44AD', 'line-width': 1, 'line-opacity': 0.8 } })
  map.addLayer({ id: 'ctx-power-sub', type: 'circle', source: SRC.power, filter: ['==', ['get', 'kind'], 'substation'],
    layout: { visibility: vis('power') },
    paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, 1.5, 8, 3.5], 'circle-color': '#8E44AD', 'circle-stroke-color': '#fff',
      'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 6, 0, 8, 1] } })
  // each town's own boundary (the 205 towns that have one), under the dots and names; villages have no published boundary, only a point
  map.addLayer({ id: 'ctx-places-area-fill', type: 'fill', source: SRC.townareas, minzoom: 7, layout: { visibility: vis('places') },
    paint: { 'fill-color': TOWN_AREA_COLOR, 'fill-opacity': 0.28 } })
  map.addLayer({ id: 'ctx-places-area-line', type: 'line', source: SRC.townareas, minzoom: 7, layout: { visibility: vis('places') },
    paint: { 'line-color': '#9A7B0A', 'line-width': ['interpolate', ['linear'], ['zoom'], 7, 0.6, 12, 1.6] } })
  map.addLayer({ id: 'ctx-places-village', type: 'circle', source: SRC.places, filter: ['==', ['get', 'kind'], 'village'],
    minzoom: 10, layout: { visibility: vis('places') },
    paint: { 'circle-radius': 2.2, 'circle-color': '#5B4A3A', 'circle-opacity': 0.8 } })
  map.addLayer({ id: 'ctx-places-town', type: 'circle', source: SRC.places, filter: ['in', ['get', 'kind'], ['literal', ['city', 'town']]],
    layout: { visibility: vis('places') },
    // 229 towns would pile up in the coalfield at state zoom: the larger ones first, smaller ones as you zoom in.
    paint: { 'circle-radius': ['step', ['zoom'],
      ['case', ['>=', ['coalesce', ['get', 'pop'], 0], 100000], 4.5, 0],
      8, ['case', ['>=', ['coalesce', ['get', 'pop'], 0], 30000], 4, 0],
      9.5, ['match', ['get', 'kind'], 'city', 5, 3.5]],
      'circle-color': '#FFFFFF', 'circle-stroke-color': '#2E2219',
      'circle-stroke-width': ['step', ['zoom'], ['case', ['>=', ['coalesce', ['get', 'pop'], 0], 100000], 1.5, 0],
        8, ['case', ['>=', ['coalesce', ['get', 'pop'], 0], 30000], 1.5, 0], 9.5, 1.5] } })
  map.addLayer({ id: 'ctx-transport', type: 'circle', source: SRC.transport, layout: { visibility: vis('railways') },
    paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, ['match', ['get', 'kind'], 'airport', 3, 1.6], 8, ['match', ['get', 'kind'], 'airport', 5, 3]], 'circle-color': ['match', ['get', 'kind'], 'airport', '#00796B', '#2B2B2B'],
      'circle-stroke-color': '#fff', 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 6, 0, 8, 1] } })
  map.addLayer({ id: 'ctx-landmarks', type: 'circle', source: SRC.landmarks, layout: { visibility: vis('landmarks') },
    paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, 2.2, 8, 4], 'circle-stroke-color': '#fff', 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 6, 0, 8, 1],
      'circle-color': ['match', ['get', 'kind'], 'peak', '#6D4C41', 'waterfall', '#0288D1', '#455A64'] } })
  // Only mines and plants with no mapped outline get a marker: a small hollow ring (not to be taken for a town, a white circle), all one size.
  const rings: [string, string, CityContextLayerKey, maplibregl.ExpressionSpecification | string][] = [
    ['ctx-ironmines', SRC.ironmines, 'ironmines', ['match', ['get', 'status'], 'Operating', '#B5472B', 'Proposed', '#F9A825', '#8E8E8E']],
    ['ctx-coalmines', SRC.coalmines, 'coalmines', ['match', ['get', 'status'], 'Operating', '#212121', 'Proposed', '#F9A825', 'Closed', '#C62828', '#8E8E8E']],
    ['ctx-steelplants', SRC.steelplants, 'steelplants', ['match', ['get', 'status'], 'Operating', '#5C4B8A', '#A99BD0']],
    ['ctx-cementplants', SRC.cementplants, 'cementplants', ['match', ['get', 'type'], 'integrated', '#3F4650', '#8D96A3']],
    ['ctx-renewables', SRC.renewables, 'renewables', ['match', ['get', 'kind'], 'hydro', '#2A7FB8', '#D99400']],
    ['ctx-coalplants', SRC.coalplants, 'coalplants', '#B23A48'],
  ]
  for (const [id, src, key, color] of rings) {
    map.addLayer({ id, type: 'circle', source: src, filter: ['!=', ['get', 'has_outline'], true], layout: { visibility: vis(key) },
      paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 2.2, 11, 5], 'circle-color': '#FFFFFF', 'circle-opacity': 0,
        'circle-stroke-width': 1.6, 'circle-stroke-color': color } })
  }
  map.addLayer({ id: 'ctx-monitors', type: 'circle', source: SRC.monitors, layout: { visibility: vis('monitors') },
    paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, 1.4, 7, 2.5, 12, 5],
      'circle-color': ['match', ['get', 'kind'], 'groundwater_level', '#00796B', 'water_quality', '#C2185B', 'rainfall', '#0277BD', '#283593'],
      'circle-stroke-color': '#fff', 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 6, 0, 8, 0.9] } })
  // Wells tested for fluoride and nitrate: coloured by which limit a sample was over. Those within both are pale blue with a dark ring,
  // smaller, and drawn underneath, so that they are not taken for villages or towns.
  map.addLayer({ id: 'ctx-watertests', type: 'circle', source: SRC.watertests, layout: { visibility: vis('watertests'), 'circle-sort-key': ['match', ['get', 'over'], 'none', 0, 1] },
    paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, ['match', ['get', 'over'], 'none', 3, 4], 11, ['match', ['get', 'over'], 'none', 6.5, 7.5]],
      'circle-color': ['match', ['get', 'over'], 'fluoride', WATER_TEST_COLORS.fluoride, 'nitrate', WATER_TEST_COLORS.nitrate, 'both', WATER_TEST_COLORS.both, WATER_TEST_COLORS.none],
      'circle-stroke-color': ['match', ['get', 'over'], 'none', '#1D5C8A', '#FFFFFF'], 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 6, 0.8, 9, 1.5] } })
  // river sampling stations: one colour, since the readings are shown as published and not graded
  if (map.getSource(SRC.riverquality)) {
    map.addLayer({ id: 'ctx-riverquality', type: 'circle', source: SRC.riverquality, layout: { visibility: vis('riverquality') },
      paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 4.2, 11, 8], 'circle-color': '#6A1B9A',
        'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 } })
  }
  map.addLayer({ id: 'ctx-dams', type: 'circle', source: SRC.dams, layout: { visibility: vis('dams') },
    paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 3.5, 11, 6.5], 'circle-color': '#0B3C7D',
      'circle-stroke-color': '#fff', 'circle-stroke-width': 1.3 } })
  // Districts whose manual stations have no published position: the whole district is tinted and counted, so no dot claims a place.
  map.addLayer({ id: 'ctx-airmonitorareas-fill', type: 'fill', source: SRC.airmonitorareas, filter: ['==', ['geometry-type'], 'Polygon'],
    layout: { visibility: vis('airmonitors') }, paint: { 'fill-color': '#F57C00', 'fill-opacity': 0.16 } })
  map.addLayer({ id: 'ctx-airmonitorareas-line', type: 'line', source: SRC.airmonitorareas, filter: ['==', ['geometry-type'], 'Polygon'],
    layout: { visibility: vis('airmonitors') }, paint: { 'line-color': '#C2620A', 'line-width': 1, 'line-dasharray': [3, 2] } })
  // Air monitors named in public records, drawn only where a position is published.
  map.addLayer({ id: 'ctx-airmonitors', type: 'circle', source: SRC.airmonitors, layout: { visibility: vis('airmonitors') },
    paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 7, 4, 12, 7.5],
      'circle-color': ['match', ['get', 'kind'], 'manual', '#F57C00', '#5E35B1'],
      'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 1.5 } })
  if (font) {
    map.addLayer({ id: 'ctx-airmonitorareas-label', type: 'symbol', source: SRC.airmonitorareas, filter: ['==', ['geometry-type'], 'Point'],
      layout: { visibility: vis('airmonitors'), 'text-field': ['get', 'label'], 'text-font': font, 'text-size': 11, 'text-max-width': 8, 'text-allow-overlap': true },
      paint: { 'text-color': '#8A4300', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.5 } })
    map.addLayer({ id: 'ctx-airmonitors-label', type: 'symbol', source: SRC.airmonitors, minzoom: 9.5,
      layout: { visibility: vis('airmonitors'), 'text-field': ['get', 'label'], 'text-font': font, 'text-size': 10, 'text-offset': [0, 1.1],
        'text-anchor': 'top', 'text-optional': true, 'text-max-width': 9 },
      paint: { 'text-color': '#3E2A7A', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.3 } })
    map.addLayer({ id: 'ctx-coalplants-label', type: 'symbol', source: SRC.coalplants, minzoom: 8,
      layout: { visibility: vis('coalplants'), 'text-field': ['get', 'name'], 'text-font': font, 'text-size': 10.5, 'text-offset': [0, 1.2],
        'text-anchor': 'top', 'text-optional': true, 'text-max-width': 9 },
      paint: { 'text-color': '#7A2430', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.3 } })
    // a works drawn as an outline is named on it
    map.addLayer({ id: 'ctx-planunitoutlines-label', type: 'symbol', source: SRC.planunitoutlines, minzoom: 7,
      layout: { visibility: vis('planunits'), 'text-field': ['get', 'name'], 'text-font': font, 'text-size': 11, 'text-anchor': 'center', 'text-optional': true, 'text-max-width': 8 },
      paint: { 'text-color': '#3E2A7A', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.6 } })
    map.addLayer({ id: 'ctx-cementplants-label', type: 'symbol', source: SRC.cementplants, minzoom: 9,
      layout: { visibility: vis('cementplants'), 'text-field': ['get', 'name'], 'text-font': font, 'text-size': 10, 'text-offset': [0, 1.1],
        'text-anchor': 'top', 'text-optional': true, 'text-max-width': 9 },
      paint: { 'text-color': '#3F4650', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.3 } })
    map.addLayer({ id: 'ctx-renewables-label', type: 'symbol', source: SRC.renewables, minzoom: 10,
      layout: { visibility: vis('renewables'), 'text-field': ['get', 'name'], 'text-font': font, 'text-size': 9.5, 'text-offset': [0, 1],
        'text-anchor': 'top', 'text-optional': true, 'text-max-width': 9 },
      paint: { 'text-color': '#5A4A12', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.3 } })
    map.addLayer({ id: 'ctx-steelplants-label', type: 'symbol', source: SRC.steelplants, minzoom: 8,
      layout: { visibility: vis('steelplants'), 'text-field': ['get', 'name'], 'text-font': font, 'text-size': 10.5, 'text-offset': [0, 1.2],
        'text-anchor': 'top', 'text-optional': true, 'text-max-width': 9 },
      paint: { 'text-color': '#3F3366', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.3 } })
    map.addLayer({ id: 'ctx-ironmines-label', type: 'symbol', source: SRC.ironmines, minzoom: 9,
      layout: { visibility: vis('ironmines'), 'text-field': ['get', 'name'], 'text-font': font, 'text-size': 10, 'text-offset': [0, 1],
        'text-anchor': 'top', 'text-optional': true, 'text-max-width': 9 },
      paint: { 'text-color': '#7A2E1B', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.3 } })
    map.addLayer({ id: 'ctx-coalmines-label', type: 'symbol', source: SRC.coalmines, minzoom: 9,
      layout: { visibility: vis('coalmines'), 'text-field': ['get', 'name'], 'text-font': font, 'text-size': 10, 'text-offset': [0, 1],
        'text-anchor': 'top', 'text-optional': true, 'text-max-width': 9 },
      paint: { 'text-color': '#212121', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.3 } })
    map.addLayer({ id: 'ctx-blocks-label', type: 'symbol', source: SRC.blocks, minzoom: 8.5,
      layout: { visibility: vis('blocks'), 'text-field': ['get', 'name'], 'text-font': font, 'text-size': 10, 'text-max-width': 7, 'text-optional': true },
      paint: { 'text-color': '#4A4A4A', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.2 } })
    map.addLayer({ id: 'ctx-assembly-label', type: 'symbol', source: SRC.assembly, minzoom: 8,
      layout: { visibility: vis('constituencies'), 'text-field': ['get', 'name'], 'text-font': font, 'text-size': 10, 'text-max-width': 7, 'text-optional': true },
      paint: { 'text-color': '#5E3FA0', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.2 } })
    map.addLayer({ id: 'ctx-basins-label', type: 'symbol', source: SRC.basins, minzoom: 6,
      filter: ['!=', ['get', 'sub_basin'], ''], layout: { visibility: vis('basins'),
        'text-field': ['get', 'sub_basin'], 'text-font': font, 'text-size': 10, 'text-max-width': 8, 'text-optional': true },
      paint: { 'text-color': '#3F5F86', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.2, 'text-opacity': 0.9 } })
    map.addLayer({ id: 'ctx-majorrivers-label', type: 'symbol', source: SRC.majorrivers, minzoom: 7,
      layout: { visibility: vis('majorrivers'), 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': font,
        'text-size': 11, 'text-letter-spacing': 0.08, 'text-optional': true },
      paint: { 'text-color': '#154F85', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.4 } })
    map.addLayer({ id: 'ctx-dams-label', type: 'symbol', source: SRC.dams, minzoom: 8,
      filter: ['!=', ['get', 'name'], ''], layout: { visibility: vis('dams'), 'text-field': ['get', 'name'], 'text-font': font,
        'text-size': 10, 'text-offset': [0, 0.9], 'text-anchor': 'top', 'text-optional': true },
      paint: { 'text-color': '#0B3C7D', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.2 } })
    // Town names in three tiers, matching the dots: the bigger town keeps its name when names collide.
    const townKinds: maplibregl.ExpressionSpecification = ['in', ['get', 'kind'], ['literal', ['city', 'town']]]
    const popOf: maplibregl.ExpressionSpecification = ['coalesce', ['get', 'pop'], 0]
    const townLabel = (id: string, minzoom: number, extra: maplibregl.ExpressionSpecification[]) => map.addLayer({ id, type: 'symbol', source: SRC.places,
      filter: ['all', townKinds, ...extra], minzoom, layout: { visibility: vis('places'),
        'text-field': ['get', 'name'], 'text-font': font, 'text-size': ['match', ['get', 'kind'], 'city', 13, 11],
        'text-offset': [0, 0.9], 'text-anchor': 'top', 'text-optional': true, 'symbol-sort-key': ['-', 0, popOf] },
      paint: { 'text-color': '#2E2219', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.5 } })
    townLabel('ctx-places-label-town', 6.5, [['>=', popOf, 100000]])
    townLabel('ctx-places-label-town2', 8, [['<', popOf, 100000], ['>=', popOf, 30000]])
    townLabel('ctx-places-label-town3', 9.5, [['<', popOf, 30000]])
    map.addLayer({ id: 'ctx-places-label-village', type: 'symbol', source: SRC.places, filter: ['==', ['get', 'kind'], 'village'],
      minzoom: 11.5, layout: { visibility: vis('places'), 'text-field': ['get', 'name'], 'text-font': font, 'text-size': 10,
        'text-offset': [0, 0.7], 'text-anchor': 'top', 'text-optional': true },
      paint: { 'text-color': '#4A3B2E', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.2 } })
    map.addLayer({ id: 'ctx-landmarks-label', type: 'symbol', source: SRC.landmarks, minzoom: 9,
      filter: ['!=', ['get', 'name'], ''], layout: { visibility: vis('landmarks'),
        'text-field': ['case', ['all', ['==', ['get', 'kind'], 'peak'], ['!=', ['get', 'ele'], '']],
          ['concat', ['get', 'name'], ' (', ['get', 'ele'], ' m)'], ['get', 'name']],
        'text-font': font, 'text-size': 10, 'text-offset': [0, 0.8], 'text-anchor': 'top', 'text-optional': true },
      paint: { 'text-color': '#3E2723', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.2 } })
  }
  // Everything outside the selected district is dimmed, and everything
  // outside the state on screen is covered: the map shows one state at a time.
  map.addSource(MASK_DISTRICT, { type: 'geojson', data: EMPTY_FC })
  map.addLayer({ id: MASK_DISTRICT, type: 'fill', source: MASK_DISTRICT, paint: { 'fill-color': MASK_COLOR, 'fill-opacity': 1 } })
  const stateGeom = data.state.features[0]?.geometry
  map.addSource(MASK_STATE, { type: 'geojson', data: stateGeom ? maskOutside(stateGeom) : EMPTY_FC })
  map.addLayer({ id: MASK_STATE, type: 'fill', source: MASK_STATE, paint: { 'fill-color': MASK_COLOR, 'fill-opacity': 1 } })
  map.addLayer({
    id: 'ctx-state-line',
    type: 'line',
    source: SRC.state,
    layout: { visibility: vis('districts') },
    paint: { 'line-color': '#2E2219', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 1.6, 10, 2.6] },
  })
  map.addLayer({
    id: DISTRICT_SELECTED,
    type: 'line',
    source: SRC.districts,
    filter: ['==', ['get', 'name'], ''],
    paint: { 'line-color': '#B5542E', 'line-width': 3 },
  })
}

/** The basemap draws things we also draw from our own data: administrative lines (in places they disagree with ours,
 *  e.g. OSM's Kodarma is 35% too small), town names, roads, rivers, parks, forest shading. Two copies of one thing,
 *  slightly apart, read as an error and clutter the points on top. So a basemap feature class is hidden while the same
 *  class is shown from our data, and comes back when ours is switched off. A few classes (shops, trails, ...) have no
 *  use here and are always hidden. Keyed by the source layer of the OpenMapTiles schema that the basemap styles use. */
export type BasemapRule = { when: (v: CityContextVisibility) => boolean; id?: RegExp }
export const BASEMAP_RULES: Record<string, BasemapRule[]> = {
  boundary: [{ when: (v) => v.districts }],
  place: [{ when: (v) => v.places }],
  transportation: [{ when: (v) => v.railways, id: /rail/i }, { when: (v) => v.roads, id: /^(?!.*rail)/i }],
  transportation_name: [{ when: (v) => v.roads }],
  aeroway: [{ when: (v) => v.railways }],
  aerodrome_label: [{ when: (v) => v.railways }],
  waterway: [{ when: (v) => v.water }],
  water: [{ when: (v) => v.water }],
  water_name: [{ when: (v) => v.water }],
  park: [{ when: (v) => v.protected }],
  landcover: [{ when: (v) => v.landcover || v.satellite }],
  globallandcover: [{ when: (v) => v.landcover || v.satellite }],
  mountain_peak: [{ when: (v) => v.landmarks }],
  contour: [{ when: (v) => v.relief }],
  hillshade: [{ when: (v) => v.relief }],
  poi: [{ when: () => true }],
  outdoor_poi: [{ when: () => true }],
  trail: [{ when: () => true }],
}
/** Colour of a mine or quarry outline by its mineral (a `match` on the feature's `mineral`). */
export function mineralColorExpression(): maplibregl.ExpressionSpecification {
  return ['match', ['get', 'mineral'], ...MINERAL_CLASSES.flatMap((m) => [m.key, m.color]), '#8D5A3B'] as unknown as maplibregl.ExpressionSpecification
}
export const hiddenBasemap = new WeakMap<maplibregl.Map, Set<string>>()
export function syncBasemap(map: maplibregl.Map, v: CityContextVisibility) {
  const mine = hiddenBasemap.get(map) ?? new Set<string>()
  for (const l of map.getStyle()?.layers ?? []) {
    if (l.id.startsWith('ctx-')) continue
    const sourceLayer = (l as { 'source-layer'?: string })['source-layer']
    // The free background maps draw some of India's borders differently from India: on the India view only the official outlines show.
    const border = IS_INDIA && sourceLayer === 'boundary'
    const rules = BASEMAP_RULES[sourceLayer ?? l.type]
    // Satellite imagery covers the whole style underneath, so every layer of the style is switched off while it is on: MapLibre then
    // fetches none of their tiles (about a third of the requests of a satellite session). Layers the app added itself are not touched.
    const covered = v.satellite && l.type !== 'background' && !!(l.metadata as Record<string, unknown> | undefined)?.[BASEMAP_LAYER_FLAG]
    if (!rules && !covered && !border && !mine.has(l.id)) continue
    const hide = border || covered || (rules?.some((r) => r.when(v) && (!r.id || r.id.test(l.id))) ?? false)
    const shown = map.getLayoutProperty(l.id, 'visibility') !== 'none'
    if (hide && shown) {
      map.setLayoutProperty(l.id, 'visibility', 'none')
      mine.add(l.id)
    } else if (!hide && !shown && mine.has(l.id)) {
      map.setLayoutProperty(l.id, 'visibility', 'visible')
      mine.delete(l.id)
    }
  }
  hiddenBasemap.set(map, mine)
}
export function restoreBasemap(map: maplibregl.Map) {
  for (const id of hiddenBasemap.get(map) ?? []) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'visible')
  hiddenBasemap.delete(map)
}

export function removeAll(map: maplibregl.Map) {
  forgetStack(map)
  for (const id of RASTER_IDS) {
    if (map.getLayer(id)) map.removeLayer(id)
    if (map.getSource(id)) map.removeSource(id)
  }
  if (map.getLayer(FOREST_LAYER_ID)) map.removeLayer(FOREST_LAYER_ID)
  for (const def of Object.values(OVERLAYS)) removePieces(map, def.prefix)
  for (const src of ['ctx-mining', 'ctx-claypits']) {
    if (!map.getSource(src)) continue
    for (const id of src === 'ctx-mining' ? ['ctx-mining-fill', 'ctx-mining-line'] : ['ctx-claypits-fill', 'ctx-claypits-line']) if (map.getLayer(id)) map.removeLayer(id)
    map.removeSource(src)
  }
  if (map.getSource('ctx-healthcentres')) {
    if (map.getLayer('ctx-healthcentres')) map.removeLayer('ctx-healthcentres')
    map.removeSource('ctx-healthcentres')
  }
  if (map.getSource('ctx-healthcounts')) {
    for (const id of ['ctx-healthcounts-fill', 'ctx-healthcounts-line']) if (map.getLayer(id)) map.removeLayer(id)
    map.removeSource('ctx-healthcounts')
  }
  if (map.getSource('ctx-facilities')) {
    for (const [g] of FACILITY_GROUPS) if (map.getLayer(`ctx-fac-${g}`)) map.removeLayer(`ctx-fac-${g}`)
    map.removeSource('ctx-facilities')
  }
  restoreBasemap(map)
  for (const id of [DISTRICT_SELECTED, MASK_STATE, MASK_DISTRICT]) if (map.getLayer(id)) map.removeLayer(id)
  for (const ids of Object.values(LAYERS)) for (const id of ids) if (map.getLayer(id)) map.removeLayer(id)
  for (const id of [...WATER_LAYER_IDS, ...COLUMN_LAYER_IDS]) if (map.getLayer(id)) map.removeLayer(id)
  for (const id of WATER_SOURCE_IDS) if (map.getSource(id)) map.removeSource(id)
  for (const d of COLUMN_DEFS) if (map.getSource(`ctx-col-${d.kind}`)) map.removeSource(`ctx-col-${d.kind}`)
  for (const id of [...Object.values(SRC), MASK_STATE, MASK_DISTRICT, 'ctx-landcover', 'ctx-nightlights']) if (map.getSource(id)) map.removeSource(id)
  removeSatellite(map)
  removeRelief(map)
  removeElevation(map)
}

// ---- layers added the first time they are switched on (so the start-up download stays small) -------------------------------------
//   the PMGSY facilities, and the images made from open rasters (surface water and night lights)

/** A one-pixel transparent picture, held in place of a picture that has not been asked for yet. */
export const BLANK_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

const RASTER_IDS = ['ctx-surfacewater', 'ctx-surfacewater-lo', 'ctx-nightlights', 'ctx-terrainslope', 'ctx-terrainaspect', 'ctx-terrainwetness']
const RASTER_SPLIT_ZOOM = 10.5
const FACILITY_GROUPS = [['localgov', '#00ACC1'], ['services', '#546E7A']] as const
const RASTERS: { key: 'surfacewater' | 'nightlights' | 'terrainslope' | 'terrainaspect' | 'terrainwetness'; id: string; meta: 'surface_water' | 'night_lights' | 'terrain_slope' | 'terrain_aspect' | 'terrain_wetness'; resampling?: 'nearest' | 'linear' }[] = [
  { key: 'surfacewater', id: 'ctx-surfacewater', meta: 'surface_water' },
  { key: 'nightlights', id: 'ctx-nightlights', meta: 'night_lights', resampling: 'linear' }, // night lights of 2025 (NASA Black Marble for Jharkhand, VIIRS V2.2 for Odisha), smooth when zoomed in
  { key: 'terrainslope', id: 'ctx-terrainslope', meta: 'terrain_slope' }, // classes, so no blending between them
  { key: 'terrainaspect', id: 'ctx-terrainaspect', meta: 'terrain_aspect' },
  { key: 'terrainwetness', id: 'ctx-terrainwetness', meta: 'terrain_wetness' },
]
interface RasterMeta { coordinates: [[number, number], [number, number], [number, number], [number, number]]; surface_water?: { image: string; image_lo?: string }; terrain_slope?: { image: string; image_lo?: string }; terrain_aspect?: { image: string; image_lo?: string }; terrain_wetness?: { image: string; image_lo?: string }; night_lights?: { image: string; image_lo?: string; coordinates?: [[number, number], [number, number], [number, number], [number, number]] } }
const rasterCache = new Map<string, Promise<RasterMeta | null>>()

/** Add the on-demand layers whose switch is on and that are not on the map yet. Safe to call often. They arrive after the rest, so
 *  call applyLayerStack afterwards to put them in their place. Returns true when something was added. */
export async function addLazyLayers(map: maplibregl.Map, base: string, visible: () => CityContextVisibility): Promise<boolean> {
  if (!alive(map)) return false
  let added = false
  const before = map.getLayer(MASK_DISTRICT) ? MASK_DISTRICT : undefined
  // PMGSY facilities: one source, four layers by group, from zoom 8 (there are 15,000 of them)
  if (FACILITY_GROUPS.some(([g]) => visible()[g]) && !map.getSource('ctx-facilities')) {
    map.addSource('ctx-facilities', { type: 'geojson', data: `${base}/${FILES.facilities}` })
    for (const [group, color] of FACILITY_GROUPS) {
      map.addLayer({ id: `ctx-fac-${group}`, type: 'circle', source: 'ctx-facilities', filter: ['==', ['get', 'group'], group],
        layout: { visibility: visible()[group] ? 'visible' : 'none' },
        paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, 1.1, 8, 2, 12, 4.5], 'circle-color': color,
          'circle-stroke-color': '#fff', 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 6, 0, 9, 0.8] } }, before)
    }
    added = true
  }
  // government health centres: over 8,000, so the higher levels are drawn first and the rest from closer in
  if (visible().healthcentres && hasFile('healthcentres') && !map.getSource('ctx-healthcentres')) {
    const level = (hospital: number, chc: number, phc: number, sub: number): maplibregl.ExpressionSpecification =>
      ['match', ['get', 'kind'], ['District hospital', 'Sub-district hospital'], hospital, 'Community health centre', chc, 'Primary health centre', phc, sub]
    map.addSource('ctx-healthcentres', { type: 'geojson', data: `${base}/${FILES.healthcentres}` })
    map.addLayer({ id: 'ctx-healthcentres', type: 'circle', source: 'ctx-healthcentres', layout: { visibility: 'visible', 'circle-sort-key': level(4, 3, 2, 1) },
      filter: ['step', ['zoom'], ['in', ['get', 'kind'], ['literal', ['District hospital', 'Sub-district hospital', 'Community health centre']]],
        7.2, ['!=', ['get', 'kind'], 'Sub-centre'], 8, true],
      paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, level(3.6, 2.6, 1.6, 1.3), 11, level(8, 6.5, 4.8, 3.6)],
        'circle-color': ['match', ['get', 'kind'], ['District hospital', 'Sub-district hospital'], '#7F1D1D', 'Community health centre', '#C62828', 'Primary health centre', '#E57373', '#F4B4B4'],
        'circle-stroke-color': ['match', ['get', 'kind'], 'Sub-centre', '#B23B3B', '#FFFFFF'],
        'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 6, 0.5, 10, 1] } }, before)
    added = true
  }
  // health centres counted by district, where there are no positions to draw: every district one colour, the figures on a click
  if (visible().healthcounts && hasFile('healthcounts') && !map.getSource('ctx-healthcounts')) {
    map.addSource('ctx-healthcounts', { type: 'geojson', data: `${base}/${FILES.healthcounts}` })
    map.addLayer({ id: 'ctx-healthcounts-fill', type: 'fill', source: 'ctx-healthcounts', layout: { visibility: 'visible' },
      paint: { 'fill-color': '#C62828', 'fill-opacity': 0.12 } }, before)
    map.addLayer({ id: 'ctx-healthcounts-line', type: 'line', source: 'ctx-healthcounts', layout: { visibility: 'visible' },
      paint: { 'line-color': '#C62828', 'line-opacity': 0.55, 'line-width': 1 } }, before)
    added = true
  }
  // tree cover loss time-lapse (0.9 MB, drawn on the GPU by timeLayer.ts): the first time its switch is on
  if (visible().forestloss && !map.getLayer(FOREST_LAYER_ID)) {
    try {
      const data = await loadForestData(base)
      if (alive(map) && !map.getLayer(FOREST_LAYER_ID)) {
        const layer = new ForestTimeLayer(data)
        registerForestLayer(map, layer)
        map.addLayer(layer, before)
        added = true
      }
    } catch (err) {
      console.warn('[forest time-lapse]', err)
    }
  }
  // mines and quarries (about 0.25 MB of outlines): loaded the first time the layer is switched on
  if (visible().mining && !map.getSource('ctx-mining')) {
    map.addSource('ctx-mining', { type: 'geojson', data: `${base}/${FILES.mining}` })
    map.addLayer({ id: 'ctx-mining-fill', type: 'fill', source: 'ctx-mining', layout: { visibility: 'visible' },
      paint: { 'fill-color': mineralColorExpression(), 'fill-opacity': 0.5 } }, before)
    map.addLayer({ id: 'ctx-mining-line', type: 'line', source: 'ctx-mining', layout: { visibility: 'visible' },
      paint: { 'line-color': mineralColorExpression(), 'line-width': 1.1 } }, before)
    added = true
  }
  // clay pits beside the brick yards (about 0.45 MB, 1,030 outlines): loaded with the brick yards layer, drawn from zoom 9
  if (visible().brickyards && !map.getSource('ctx-claypits')) {
    map.addSource('ctx-claypits', { type: 'geojson', data: `${base}/${FILES.claypits}` })
    map.addLayer({ id: 'ctx-claypits-fill', type: 'fill', source: 'ctx-claypits', minzoom: 9, layout: { visibility: 'visible' },
      paint: { 'fill-color': '#C9A66B', 'fill-opacity': 0.6 } }, before)
    map.addLayer({ id: 'ctx-claypits-line', type: 'line', source: 'ctx-claypits', minzoom: 9, layout: { visibility: 'visible' },
      paint: { 'line-color': '#A07C3E', 'line-width': 0.8 } }, before)
    added = true
  }
  // water bodies by block (First Census of Water Bodies): the blocks drawn in classes of how many there are per 100 km2
  if (visible().waterbodies && !map.getLayer('ctx-waterbodies')) {
    const counts = await loadWaterBodyBlocks(base)
    if (counts && alive(map) && !map.getLayer('ctx-waterbodies')) {
      map.addLayer({ id: 'ctx-waterbodies', type: 'fill', source: SRC.blocks, layout: { visibility: 'visible' },
        paint: { 'fill-color': waterBodyFillExpression(counts), 'fill-opacity': 0.72 } }, before)
      added = true
    }
  }
  // single-picture layers made on Earth Engine (flood extent): nine pieces, loaded the first time the switch is on (ingest/scripts/jharkhand/ee_flood.py)
  for (const def of Object.values(OVERLAYS)) {
    if (!visible()[def.key] || (map.getStyle()?.layers ?? []).some((l) => l.id.startsWith(def.prefix))) continue
    const data = await loadYearTopic(base, def)
    if (!data || !alive(map) || (map.getStyle()?.layers ?? []).some((l) => l.id.startsWith(def.prefix))) continue
    drawPieces(map, base, data.set, data.set.years[0].key, map.getLayer(MASK_DISTRICT) ? MASK_DISTRICT : undefined)
    added = true
  }
  // images made from open rasters (built by ingest/scripts/jharkhand/open_rasters.py)
  const wanted = RASTERS.filter((r) => visible()[r.key] && !map.getLayer(r.id))
  if (wanted.length) {
    let p = rasterCache.get(base)
    if (!p) {
      p = fetch(`${base}/rasters.json`).then((r) => (r.ok ? (r.json() as Promise<RasterMeta>) : null)).catch(() => null)
      rasterCache.set(base, p)
    }
    const meta = await p
    if (!meta || !alive(map)) return added
    for (const r of wanted) {
      const m = meta[r.meta]
      if (!m || map.getLayer(r.id)) continue
      const before = map.getLayer(MASK_DISTRICT) ? MASK_DISTRICT : undefined
      const vis = visible()[r.key] ? 'visible' : 'none'
      // Zoomed out, a 90 m picture is thinner than a screen pixel and a river drops out: below zoom 10.5 a coarser copy (360 m, highest
      // value of each block) is drawn instead, so thin rivers stay visible; the full one takes over when zoomed in.
      const split = m.image_lo ? RASTER_SPLIT_ZOOM : null
      const coords = ('coordinates' in m && m.coordinates) || meta.coordinates // a picture with its own frame (night lights) names it
      map.addSource(r.id, { type: 'image', url: `${base}/${m.image}`, coordinates: coords })
      map.addLayer({ id: r.id, type: 'raster', source: r.id, ...(split ? { minzoom: split } : {}), layout: { visibility: vis },
        paint: { 'raster-opacity': 0.9, 'raster-resampling': r.resampling ?? 'nearest' } }, before)
      if (m.image_lo) {
        map.addSource(`${r.id}-lo`, { type: 'image', url: `${base}/${m.image_lo}`, coordinates: meta.coordinates })
        map.addLayer({ id: `${r.id}-lo`, type: 'raster', source: `${r.id}-lo`, maxzoom: split ?? 24, layout: { visibility: vis },
          paint: { 'raster-opacity': 0.9, 'raster-resampling': 'nearest' } }, before)
      }
      added = true
    }
  }
  return added
}
