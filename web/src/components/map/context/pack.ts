import type { FeatureCollection } from 'geojson'
import { MAP_STATE } from '../../../lib/mapState'

export interface ContextPack {
  base: string
  /** Label of the wider view, for the zoom control. */
  regionLabel: string
  /** [W, S, E, N] of the wider view (the state outline's extent). */
  regionBounds: [number, number, number, number]
}

/** City codes with a context pack, and where its files are served from. */
export const CONTEXT_PACKS: Record<string, ContextPack> = {
  dhanbad: {
    base: `/city-packs/${MAP_STATE.slug}`, // Jharkhand, unless the address names another state (lib/mapState.ts)
    regionLabel: MAP_STATE.name,
    regionBounds: MAP_STATE.bounds,
  },
}

export function hasContextPack(cityCode: string | null | undefined): boolean {
  return cityCode != null && cityCode in CONTEXT_PACKS
}

export const FILES = {
  state: 'state.geojson',
  districts: 'districts.geojson',
  roads: 'roads.geojson',
  railways: 'railways.geojson',
  rivers: 'rivers.geojson',
  water: 'water.geojson',
  protected: 'protected.geojson',
  places: 'places.geojson',
  landmarks: 'landmarks.geojson',
  transport: 'transport.geojson',
  power: 'power.geojson',
  majorrivers: 'majorrivers.geojson',
  basins: 'basins.geojson',
  dams: 'dams.geojson',
  blocks: 'blocks.geojson',
  assembly: 'assembly.geojson',
  monitors: 'monitors.geojson',
  watertests: 'waterquality.geojson',
  riverquality: 'riverquality.geojson', // from data.gov.in (ingest/scripts/states/datagov_layers.py)
  healthcentres: 'healthcentres.geojson', // added on demand (addLazyLayers), not with the rest
  healthcounts: 'healthcounts.geojson', // district counts (ingest/scripts/jharkhand/health_counts.py); added on demand
  facilities: 'facilities.geojson', // added on demand (addLazyLayers), not with the rest
  canals: 'canals.geojson',
  seismic: 'seismic.geojson',
  aquifers: 'aquifers.geojson',
  cementplants: 'cementplants.geojson',
  renewables: 'renewables.geojson',
  steelplants: 'steelplants.geojson',
  ironmines: 'ironmines.geojson',
  brickyards: 'brickyards.geojson',
  claypits: 'claypits.geojson', // added on demand (addLazyLayers), not with the rest
  mining: 'mining.geojson', // added on demand (addLazyLayers), not with the rest
  coalmines: 'coalmines.geojson',
  coalboundaries: 'coalboundaries.geojson',
  coaloutlines: 'coaloutlines.geojson', // coal and iron outlines with their mines (ingest/scripts/jharkhand/mine_outlines.py)
  ironoutlines: 'ironoutlines.geojson',
  coalplantoutlines: 'coalplantoutlines.geojson', // plant and brick yard outlines (ingest/scripts/jharkhand/plant_outlines.py)
  steelplantoutlines: 'steelplantoutlines.geojson',
  cementplantoutlines: 'cementplantoutlines.geojson',
  renewableoutlines: 'renewableoutlines.geojson',
  brickyardoutlines: 'brickyardoutlines.geojson',
  coalplants: 'coalplants.geojson',
  planunitoutlines: 'planunitoutlines.geojson', // outlines of the industrial units a city clean-air plan lists that could be placed (ingest/scripts/jharkhand/plan_units.py)
  townareas: 'townareas.geojson', // towns with a boundary (ingest/scripts/jharkhand/town_areas.py)
  airmonitors: 'airmonitors.geojson',
  airmonitorareas: 'airmonitorareas.geojson', // districts with manual stations but no published position
} as const
/** Files the code itself needs (the state mask, district lookup and heat-detection dates). Everything else is given to
 *  MapLibre as a URL, so each layer loads on its own: one slow or missing file cannot hold up the rest. */
export const NEEDED = ['state', 'districts', 'basins'] as const

export interface LandcoverMeta {
  coordinates: [[number, number], [number, number], [number, number], [number, number]]
  classes: { value: number; label: string; color: string }[]
  source: string
}

export type PackData = Record<(typeof NEEDED)[number], FeatureCollection>

export const EMPTY_FC: FeatureCollection = { type: 'FeatureCollection', features: [] }

export const cache = new Map<string, Promise<PackData>>()

export const landcoverCache = new Map<string, Promise<LandcoverMeta | null>>()
export function loadLandcover(base: string): Promise<LandcoverMeta | null> {
  let p = landcoverCache.get(base)
  if (!p) {
    p = fetch(`${base}/landcover_2021.json`)
      .then((r) => (r.ok && (r.headers.get('content-type') ?? '').includes('json') ? (r.json() as Promise<LandcoverMeta>) : null))
      .catch(() => null)
    landcoverCache.set(base, p)
  }
  return p
}

export function loadPack(base: string): Promise<PackData> {
  let p = cache.get(base)
  if (!p) {
    p = Promise.all(
      NEEDED.map(async (k) => {
        const res = await fetch(`${base}/${FILES[k]}`)
        if (!res.ok) throw new Error(`${FILES[k]}: HTTP ${res.status}`)
        return [k, (await res.json()) as FeatureCollection] as const
      }),
    ).then((entries) => Object.fromEntries(entries) as PackData)
    p.catch(() => cache.delete(base))
    cache.set(base, p)
  }
  return p
}