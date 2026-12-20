import * as maplibregl from '../../../lib/maplibre'
import { type ColumnKind } from '../../../lib/columns'
import type { CityContextLayerKey } from '../../../lib/contextLayers'
import { FILES } from './pack'

export const SRC = {
  state: 'ctx-state',
  districts: 'ctx-districts',
  roads: 'ctx-roads',
  railways: 'ctx-railways',
  rivers: 'ctx-rivers',
  water: 'ctx-water',
  protected: 'ctx-protected',
  places: 'ctx-places',
  townareas: 'ctx-townareas',
  landmarks: 'ctx-landmarks',
  transport: 'ctx-transport',
  power: 'ctx-power',
  majorrivers: 'ctx-majorrivers',
  basins: 'ctx-basins',
  dams: 'ctx-dams',
  blocks: 'ctx-blocks',
  assembly: 'ctx-assembly',
  monitors: 'ctx-monitors',
  watertests: 'ctx-watertests',
  riverquality: 'ctx-riverquality',
  canals: 'ctx-canals',
  seismic: 'ctx-seismic',
  aquifers: 'ctx-aquifers',
  cementplants: 'ctx-cementplants',
  renewables: 'ctx-renewables',
  steelplants: 'ctx-steelplants',
  ironmines: 'ctx-ironmines',
  brickyardoutlines: 'ctx-brickyardoutlines',
  coalplantoutlines: 'ctx-coalplantoutlines',
  steelplantoutlines: 'ctx-steelplantoutlines',
  cementplantoutlines: 'ctx-cementplantoutlines',
  planunitoutlines: 'ctx-planunitoutlines',
  renewableoutlines: 'ctx-renewableoutlines',
  coalmines: 'ctx-coalmines',
  coalboundaries: 'ctx-coalboundaries',
  coaloutlines: 'ctx-coaloutlines',
  ironoutlines: 'ctx-ironoutlines',
  coalplants: 'ctx-coalplants',
  airmonitors: 'ctx-airmonitors',
  airmonitorareas: 'ctx-airmonitorareas',
} as const

/** Which layer toggles a source feeds (for the loading / failed note next to a checkbox). */
export const SRC_KEYS: Record<string, CityContextLayerKey[]> = {
  'ctx-roads': ['roads'], 'ctx-railways': ['railways'],
  'ctx-transport': ['railways'], 'ctx-rivers': ['water'], 'ctx-water': ['water'], 
  'ctx-protected': ['protected'], 'ctx-places': ['places'], 'ctx-townareas': ['places'],
  'ctx-landmarks': ['landmarks'], 'ctx-power': ['power'],
  'ctx-majorrivers': ['majorrivers'], 'ctx-basins': ['basins'], 'ctx-dams': ['dams'],
  'ctx-blocks': ['blocks', 'groundwater', 'waterbodies'], 'ctx-assembly': ['constituencies'], 'ctx-monitors': ['monitors'], 'ctx-watertests': ['watertests'], 'ctx-riverquality': ['riverquality'], 'ctx-healthcentres': ['healthcentres'], 'ctx-healthcounts': ['healthcounts'], 'ctx-facilities': ['services', 'localgov'], 'ctx-canals': ['canals'],
  'ctx-seismic': ['seismic'], 'ctx-aquifers': ['aquifers'],
  'ctx-cementplants': ['cementplants'], 'ctx-renewables': ['renewables'], 'ctx-steelplants': ['steelplants'], 'ctx-ironmines': ['ironmines'], 'ctx-ironoutlines': ['ironmines'], 'ctx-coaloutlines': ['coalmines'], 'ctx-brickyardoutlines': ['brickyards'], 'ctx-coalplantoutlines': ['coalplants'], 'ctx-steelplantoutlines': ['steelplants'], 'ctx-cementplantoutlines': ['cementplants'], 'ctx-planunitoutlines': ['planunits'], 'ctx-renewableoutlines': ['renewables'], 'ctx-claypits': ['brickyards'], 'ctx-mining': ['mining'], 'ctx-coalmines': ['coalmines'], 'ctx-coalboundaries': ['coalmines'], 'ctx-coalplants': ['coalplants'], 'ctx-airmonitors': ['airmonitors'], 'ctx-airmonitorareas': ['airmonitors'],
}

/** Layer ids per toggle. The state outline goes with the districts toggle. */
export const LAYERS: Record<CityContextLayerKey, string[]> = {
  districts: ['ctx-districts-fill', 'ctx-districts-line', 'ctx-state-line'],
  landcover: ['ctx-landcover'],
  nightlights: ['ctx-nightlights'],
  satellite: [], // added and removed on demand (see ensureSatellite)
  relief: [], // added and removed on demand (see ensureRelief)
  elevation: [], // added and removed on demand (see ensureElevation)
  protected: ['ctx-protected-fill', 'ctx-protected-line'],
  water: ['ctx-water-fill', 'ctx-rivers-line'],
  majorrivers: ['ctx-majorrivers-line', 'ctx-majorrivers-label'],
  basins: ['ctx-basins-line', 'ctx-basins-label'],
  waterflow: [], // drawn on demand by the water tool (waterTool.ts), not a fixed layer
  dams: ['ctx-dams', 'ctx-dams-label'],
  canals: ['ctx-canals-line'],
  mining: ['ctx-mining-fill', 'ctx-mining-line'],
  brickyards: ['ctx-brickyards', 'ctx-brickyards-line', 'ctx-claypits-fill', 'ctx-claypits-line'],
  forestloss: ['ctx-forestloss'], // a GPU layer added on demand (addLazyLayers)
  waterchange: ['ctx-wc-bg', 'ctx-wc-districts', 'ctx-wc-img-state_r0c0', 'ctx-wc-img-state_r0c1', 'ctx-wc-img-state_r0c2', 'ctx-wc-img-state_r1c0', 'ctx-wc-img-state_r1c1', 'ctx-wc-img-state_r1c2', 'ctx-wc-img-state_r2c0', 'ctx-wc-img-state_r2c1', 'ctx-wc-img-state_r2c2', 'ctx-wc-dams', 'ctx-wc-dam-labels', 'ctx-wc-place-labels'], // added by the compare-two-years views (yearScene.ts)
  lightschange: ['ctx-lc-bg', 'ctx-lc-districts', 'ctx-lc-img-state_r0c0', 'ctx-lc-img-state_r0c1', 'ctx-lc-img-state_r0c2', 'ctx-lc-img-state_r1c0', 'ctx-lc-img-state_r1c1', 'ctx-lc-img-state_r1c2', 'ctx-lc-img-state_r2c0', 'ctx-lc-img-state_r2c1', 'ctx-lc-img-state_r2c2', 'ctx-lc-place-labels'],
  builtchange: ['ctx-bc-bg', 'ctx-bc-districts', 'ctx-bc-img-state_r0c0', 'ctx-bc-img-state_r0c1', 'ctx-bc-img-state_r0c2', 'ctx-bc-img-state_r1c0', 'ctx-bc-img-state_r1c1', 'ctx-bc-img-state_r1c2', 'ctx-bc-img-state_r2c0', 'ctx-bc-img-state_r2c1', 'ctx-bc-img-state_r2c2', 'ctx-bc-place-labels'],
  burnchange: ['ctx-bn-bg', 'ctx-bn-districts', 'ctx-bn-img-state_r0c0', 'ctx-bn-img-state_r0c1', 'ctx-bn-img-state_r0c2', 'ctx-bn-img-state_r1c0', 'ctx-bn-img-state_r1c1', 'ctx-bn-img-state_r1c2', 'ctx-bn-img-state_r2c0', 'ctx-bn-img-state_r2c1', 'ctx-bn-img-state_r2c2', 'ctx-bn-place-labels'],
  no2change: ['ctx-no-bg', 'ctx-no-districts', 'ctx-no-img-state_r0c0', 'ctx-no-img-state_r0c1', 'ctx-no-img-state_r0c2', 'ctx-no-img-state_r1c0', 'ctx-no-img-state_r1c1', 'ctx-no-img-state_r1c2', 'ctx-no-img-state_r2c0', 'ctx-no-img-state_r2c1', 'ctx-no-img-state_r2c2', 'ctx-no-place-labels'],
  rainchange: ['ctx-rn-bg', 'ctx-rn-districts', 'ctx-rn-img-state_r0c0', 'ctx-rn-img-state_r0c1', 'ctx-rn-img-state_r0c2', 'ctx-rn-img-state_r1c0', 'ctx-rn-img-state_r1c1', 'ctx-rn-img-state_r1c2', 'ctx-rn-img-state_r2c0', 'ctx-rn-img-state_r2c1', 'ctx-rn-img-state_r2c2', 'ctx-rn-place-labels'],
  floodextent: ['ctx-fl-img-state_r0c0', 'ctx-fl-img-state_r0c1', 'ctx-fl-img-state_r0c2', 'ctx-fl-img-state_r1c0', 'ctx-fl-img-state_r1c1', 'ctx-fl-img-state_r1c2', 'ctx-fl-img-state_r2c0', 'ctx-fl-img-state_r2c1', 'ctx-fl-img-state_r2c2'], // one picture in nine pieces (floodextent.json), added the first time it is switched on (addLazyLayers)
  ironmines: ['ctx-ironoutlines-fill', 'ctx-ironoutlines-line', 'ctx-ironmines', 'ctx-ironmines-label'],
  steelplants: ['ctx-steelplantoutlines-fill', 'ctx-steelplantoutlines-line', 'ctx-steelplants', 'ctx-steelplants-label'],
  cementplants: ['ctx-cementplantoutlines-fill', 'ctx-cementplantoutlines-line', 'ctx-cementplants', 'ctx-cementplants-label'],
  planunits: ['ctx-planunitoutlines-fill', 'ctx-planunitoutlines-line', 'ctx-planunitoutlines-label'],
  renewables: ['ctx-renewableoutlines-fill', 'ctx-renewableoutlines-line', 'ctx-renewables', 'ctx-renewables-label'],
  coalmines: ['ctx-coalmines', 'ctx-coalmines-label', 'ctx-coalboundaries-fill', 'ctx-coalboundaries-line', 'ctx-coaloutlines-fill', 'ctx-coaloutlines-line'],
  coalplants: ['ctx-coalplantoutlines-fill', 'ctx-coalplantoutlines-line', 'ctx-coalplants', 'ctx-coalplants-label'],
  airmonitors: ['ctx-airmonitorareas-fill', 'ctx-airmonitorareas-line', 'ctx-airmonitorareas-label', 'ctx-airmonitors', 'ctx-airmonitors-label'],
  seismic: ['ctx-seismic-fill'],
  aquifers: ['ctx-aquifers-fill'],
  groundwater: ['ctx-groundwater-fill'],
  monitors: ['ctx-monitors'],
  watertests: ['ctx-watertests'],
  riverquality: ['ctx-riverquality'],
  healthcentres: ['ctx-healthcentres'],
  healthcounts: ['ctx-healthcounts-fill', 'ctx-healthcounts-line'],
  surfacewater: ['ctx-surfacewater', 'ctx-surfacewater-lo'],
  terrainslope: ['ctx-terrainslope'],
  terrainaspect: ['ctx-terrainaspect'],
  terrainwetness: ['ctx-terrainwetness'],
  waterbodies: ['ctx-waterbodies'],
  population: ['ctx-population'],
  services: ['ctx-fac-services'],
  localgov: ['ctx-fac-localgov'],
  blocks: ['ctx-blocks-fill', 'ctx-blocks-line', 'ctx-blocks-label'],
  constituencies: ['ctx-assembly-line', 'ctx-assembly-label'],
  places: ['ctx-places-area-fill', 'ctx-places-area-line', 'ctx-places-town', 'ctx-places-village', 'ctx-places-label-town', 'ctx-places-label-town2', 'ctx-places-label-town3', 'ctx-places-label-village'],
  railways: ['ctx-railways-main', 'ctx-railways-siding', 'ctx-transport'],
  roads: ['ctx-roads-line'],
  power: ['ctx-power-line', 'ctx-power-sub'],
  landmarks: ['ctx-landmarks', 'ctx-landmarks-label'],
}

/** 3D columns (see lib/columns.ts): wide ones for the state view, narrow ones from zoom 8.5. They are drawn only while the
 *  map is in 3D and their layer is on, so they are not in LAYERS; the view control switches them (syncColumns). */
export const COLUMN_DEFS: { kind: ColumnKind; key: CityContextLayerKey; file: keyof typeof FILES; popup: string; color: maplibregl.ExpressionSpecification | string }[] = [
  { kind: 'mines', key: 'coalmines', file: 'coalmines', popup: 'ctx-coalmines',
    color: ['match', ['get', 'status'], 'Operating', '#212121', 'Proposed', '#F9A825', 'Closed', '#C62828', '#8E8E8E'] },
  { kind: 'plants', key: 'coalplants', file: 'coalplants', popup: 'ctx-coalplants', color: '#B23A48' },
  { kind: 'dams', key: 'dams', file: 'dams', popup: 'ctx-dams', color: '#0B3C7D' },
]
export const columnLayerIds = (kind: ColumnKind) => [`ctx-col-${kind}-far`, `ctx-col-${kind}-near`]
export const COLUMN_LAYER_IDS = COLUMN_DEFS.flatMap((d) => columnLayerIds(d.kind))
export const COLUMN_POPUP: Record<string, string> = Object.fromEntries(COLUMN_DEFS.flatMap((d) => columnLayerIds(d.kind).map((id) => [id, d.popup])))

/** Topmost first: a click shows the popup of the highest feature under it. */
export const CLICKABLE = [...COLUMN_LAYER_IDS, 'ctx-airmonitors', 'ctx-coalplants', 'ctx-coalmines', 'ctx-cementplants', 'ctx-renewables', 'ctx-steelplants', 'ctx-ironmines', 'ctx-brickyards', 'ctx-watertests', 'ctx-riverquality', 'ctx-dams', 'ctx-healthcentres', 'ctx-fac-services', 'ctx-fac-localgov', 'ctx-monitors', 'ctx-landmarks', 'ctx-transport',
  'ctx-power-sub', 'ctx-places-town', 'ctx-places-village', 'ctx-coalplantoutlines-fill', 'ctx-cementplantoutlines-fill', 'ctx-planunitoutlines-fill', 'ctx-renewableoutlines-fill', 'ctx-steelplantoutlines-fill', 'ctx-coaloutlines-fill', 'ctx-ironoutlines-fill', 'ctx-coalboundaries-fill', 'ctx-mining-fill', 'ctx-claypits-fill', 'ctx-railways-main',
  'ctx-railways-siding', 'ctx-majorrivers-line', 'ctx-canals-line', 'ctx-rivers-line', 'ctx-water-fill', 'ctx-protected-fill', 'ctx-waterbodies', 'ctx-healthcounts-fill', 'ctx-population', 'ctx-groundwater-fill', 'ctx-blocks-fill', 'ctx-aquifers-fill', 'ctx-seismic-fill', 'ctx-airmonitorareas-fill', 'ctx-districts-fill']

/** District shading is only clickable zoomed out, so it never competes with
 *  ward cells and mapped features in the city view. */
export const DISTRICT_CLICK_MAX_ZOOM = 9

/** Layers that are not tied to a toggle: the masks and the selected-district outline. */
export const MASK_STATE = 'ctx-mask-state'
export const MASK_DISTRICT = 'ctx-mask-district'

/**
 * THE RULE (owner, 7 Nov 2026): with a district open, every layer shows inside that district only, and this holds for every
 * layer added later too, unless the owner says a layer should show everywhere. It is enforced, not remembered:
 *   - the cover (MASK_DISTRICT) is drawn above every layer, and keepBelowCover() (layers.ts) moves any `ctx-` layer that
 *     lands above it back under it, so a new layer needs no extra code to be clipped;
 *   - a layer that should show outside the open district must be listed here, with the reason;
 *   - `npm run test:cover` switches on every layer in lib/contextLayers.ts, one at a time and all together, and checks that
 *     nothing is drawn outside the district, so a new layer is tested the moment it is added to CONTEXT_LAYER_DEFS.
 */
export const SHOWS_OUTSIDE_DISTRICT: readonly string[] = [
  'ctx-mask-state', // covers everything outside Jharkhand
  'ctx-district-selected', // the open district's own outline
  'ctx-state-line', // the state outline (context for where the district sits)
]
export const DISTRICT_SELECTED = 'ctx-district-selected'
export const MASK_COLOR = '#EFECE6'