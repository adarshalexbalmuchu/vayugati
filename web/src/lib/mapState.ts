/**
 * What the map shows: /disum is the whole of India, /disum?state=jharkhand or ?state=odisha is that state. Read once when the page loads;
 * choosing another loads the page again, so nothing of one state can be left behind in another. Pages other than the map are Jharkhand's.
 *
 * Jharkhand is the full map. Another state has the layers listed here, from web/public/city-packs/<slug>/ (ingest/scripts/states/), with the
 * same file names and fields as Jharkhand's. The tools built on Jharkhand's own data (district pages, compare districts, 3D, assistant) are
 * not offered for it. To add a state: build its files and add an entry.
 */
export interface MapState {
  slug: string
  name: string
  /** [west, south, east, north] */
  bounds: [number, number, number, number]
  /** The full map, with every layer and tool. */
  full: boolean
  /** Layer keys (lib/contextLayers.ts) that have data; null: all. */
  layers: readonly string[] | null
  /** Where `layers` is null (all): the few that have no usable data for this state. */
  missing?: readonly string[]
  /** Data files (keys of FILES in components/map/context/pack.ts) that exist; null: all. */
  files: readonly string[] | null
}

/** Odisha's layers and files: all of Jharkhand's except those with no complete or checked source for it (brick yards, water bodies by block,
 *  tested wells, the air monitor register, clean-air plan works, water flow). Built by ingest/scripts/states/. */
const ODISHA_LAYERS = ['districts', 'blocks', 'constituencies', 'localgov', 'satellite', 'elevation', 'terrainslope', 'terrainaspect', 'terrainwetness', 'relief',
  'landcover', 'nightlights', 'protected', 'landmarks', 'forestloss', 'waterchange', 'lightschange', 'builtchange', 'burnchange', 'no2change', 'rainchange',
  'majorrivers', 'basins', 'surfacewater', 'water', 'canals', 'dams', 'groundwater', 'riverquality', 'aquifers', 'monitors', 'seismic', 'floodextent', 'places', 'population',
  'services', 'healthcentres', 'railways', 'roads', 'power', 'mining', 'ironmines', 'coalmines', 'steelplants', 'cementplants', 'coalplants', 'renewables'] as const
const ODISHA_FILES = ['state', 'districts', 'blocks', 'assembly', 'protected', 'places', 'roads', 'railways', 'rivers', 'water', 'majorrivers', 'basins', 'dams', 'canals',
  'landmarks', 'power', 'monitors', 'riverquality', 'healthcentres', 'facilities', 'seismic', 'aquifers', 'cementplants', 'renewables', 'steelplants', 'ironmines', 'mining', 'coalmines',
  'coalboundaries', 'coaloutlines', 'ironoutlines', 'coalplantoutlines', 'steelplantoutlines', 'cementplantoutlines', 'renewableoutlines', 'coalplants'] as const

/** The opening view: the states and union territories as outlines. Layers belong to a state, so there are none until one is chosen.
 *  Its "districts" are the states (web/public/city-packs/india, ingest/scripts/states/india_states.py). */
export const INDIA: MapState = { slug: 'india', name: 'India', bounds: [68.1, 6.6, 97.5, 37.2], full: false, layers: ['districts'], files: ['state', 'districts', 'basins'] }

/** The states that have layers. */
export const STATES: readonly MapState[] = [
  { slug: 'jharkhand', name: 'Jharkhand', bounds: [83.33, 21.97, 87.98, 25.35], full: true, layers: null, files: null,
    missing: ['healthcentres'] }, // the positions the 2016 directory gives for Jharkhand are too rough to draw
  { slug: 'odisha', name: 'Odisha', bounds: [81.35, 17.78, 87.52, 22.58], full: false, layers: ODISHA_LAYERS, files: ODISHA_FILES },
]

/** What an address shows. */
export function stateAt(pathname: string, search: string): MapState {
  if (!/^\/(disum|command)(-dev)?\/?$/.test(pathname)) return STATES[0]
  const asked = new URLSearchParams(search).get('state')
  return STATES.find((s) => s.slug === asked) ?? INDIA
}

export const MAP_STATE: MapState = typeof window === 'undefined' ? STATES[0] : stateAt(window.location.pathname, window.location.search)
export const IS_INDIA = MAP_STATE === INDIA

export const hasLayer = (key: string): boolean => (MAP_STATE.layers == null ? !MAP_STATE.missing?.includes(key) : MAP_STATE.layers.includes(key))
export const hasFile = (key: string): boolean => (MAP_STATE.files == null ? !MAP_STATE.missing?.includes(key) : MAP_STATE.files.includes(key))

export function openState(slug: string): void {
  window.location.assign(slug === INDIA.slug ? '/disum' : `/disum?state=${slug}`)
}
