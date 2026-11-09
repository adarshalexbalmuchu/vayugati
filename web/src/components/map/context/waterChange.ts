import type { Feature, Polygon } from 'geojson'
import * as maplibregl from '../../../lib/maplibre'
import { WORLD_RING, alive, labelFont } from './geo'
import { MASK_DISTRICT, MASK_STATE } from './ids'

/**
 * Permanent surface water at the start of the satellite record and in 2021 (JRC Global Surface Water v1.4 transitions, built by
 * ingest/scripts/jharkhand/water_change.py): two pictures on one frame, drawn on the main map (the "after" side) and on the look-alike map of the
 * comparison (the "before" side). Both sides get the same plain background, district lines, dam names with the year each was completed
 * (National Register of Large Dams) and the larger towns, so the only thing that differs is the water.
 */
export interface WaterChangeMeta {
  start: string
  end: string
  size: [number, number]
  coordinates: [[number, number], [number, number], [number, number], [number, number]]
  source: string
}

export const WC_PREFIX = 'ctx-wc-'
const WORLD: Feature<Polygon> = { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [WORLD_RING] } }

let metaPromise: Promise<WaterChangeMeta | null> | null = null
export function loadWaterChange(base: string): Promise<WaterChangeMeta | null> {
  if (!metaPromise) {
    metaPromise = fetch(`${base}/rasters.json`).then((r) => (r.ok ? r.json() : null)).then((j) => (j?.water_change as WaterChangeMeta | undefined) ?? null).catch(() => null)
  }
  return metaPromise
}

/** The water picture of one side with its plain background and labels, under the cover that hides everything outside the state. */
export function addWaterScene(map: maplibregl.Map, base: string, meta: WaterChangeMeta, side: 'start' | 'end', font?: string[] | null): void {
  if (!alive(map) || map.getSource(`${WC_PREFIX}img`)) return
  const before = map.getLayer(MASK_DISTRICT) ? MASK_DISTRICT : map.getLayer(MASK_STATE) ? MASK_STATE : map.getLayer('cover') ? 'cover' : undefined
  const f = font ?? labelFont(map)
  map.addSource(`${WC_PREFIX}bg`, { type: 'geojson', data: WORLD })
  map.addLayer({ id: `${WC_PREFIX}bg`, type: 'fill', source: `${WC_PREFIX}bg`, paint: { 'fill-color': '#F6F3EC', 'fill-opacity': 1 } }, before)
  map.addSource(`${WC_PREFIX}img`, { type: 'image', url: `${base}/${side === 'start' ? meta.start : meta.end}`, coordinates: meta.coordinates })
  map.addLayer({ id: `${WC_PREFIX}img`, type: 'raster', source: `${WC_PREFIX}img`, paint: { 'raster-resampling': 'nearest', 'raster-fade-duration': 0 } }, before)
  map.addSource(`${WC_PREFIX}districts`, { type: 'geojson', data: `${base}/districts.geojson` })
  map.addLayer({ id: `${WC_PREFIX}districts`, type: 'line', source: `${WC_PREFIX}districts`, paint: { 'line-color': '#8E8A82', 'line-width': 0.8, 'line-opacity': 0.7 } }, before)
  map.addSource(`${WC_PREFIX}dams`, { type: 'geojson', data: `${base}/dams.geojson` })
  map.addLayer({ id: `${WC_PREFIX}dams`, type: 'circle', source: `${WC_PREFIX}dams`, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 1.8, 11, 4], 'circle-color': '#37474F', 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 1 } }, before)
  map.addSource(`${WC_PREFIX}places`, { type: 'geojson', data: `${base}/water_places.geojson` })
  if (f) {
    map.addLayer({ id: `${WC_PREFIX}dam-labels`, type: 'symbol', source: `${WC_PREFIX}dams`, minzoom: 8.8,
      layout: { 'text-field': ['concat', ['get', 'name'], ' dam (', ['to-string', ['get', 'year']], ')'], 'text-font': f, 'text-size': 10.5, 'text-offset': [0, 0.9], 'text-anchor': 'top', 'text-optional': true, 'text-max-width': 9 },
      paint: { 'text-color': '#263238', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.3 } }, before)
    map.addLayer({ id: `${WC_PREFIX}place-labels`, type: 'symbol', source: `${WC_PREFIX}places`,
      layout: { 'text-field': ['get', 'name'], 'text-font': f, 'text-size': ['match', ['get', 'kind'], 'city', 12.5, 10.5], 'text-optional': true, 'text-max-width': 8 },
      paint: { 'text-color': '#5D5A54', 'text-halo-color': '#F6F3EC', 'text-halo-width': 1.4 } }, before)
  }
}

export function removeWaterScene(map: maplibregl.Map | null): void {
  if (!alive(map)) return
  for (const l of map.getStyle()?.layers ?? []) if (l.id.startsWith(WC_PREFIX)) map.removeLayer(l.id)
  for (const id of Object.keys(map.getStyle()?.sources ?? {})) if (id.startsWith(WC_PREFIX)) map.removeSource(id)
}
