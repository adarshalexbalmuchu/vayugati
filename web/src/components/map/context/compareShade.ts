/**
 * The map side of "Compare districts": each district shaded from light to dark by its figure (one colour per subject, darker is larger), and one
 * district picked out while it is pointed at. Only on the whole-state view: with a district open nothing of this is drawn (the district rule, ids.ts).
 */
import type { FeatureCollection } from 'geojson'
import type * as maplibregl from 'maplibre-gl'
import type { Ramp } from '../../../lib/compare'
import { alive } from './geo'

const SRC = 'vg-compare'
const FILL = 'vg-compare-fill'
const HOT = 'vg-compare-hot'

/** a district with no figure */
const SHADE_NONE = '#D1D5DB'

/**
 * Draw the shading, and keep it drawn. The background map may still be loading (or be switching after its provider failed), when adding to it
 * throws; the shading is then added as soon as the map takes it, and the panel works meanwhile. Returns what stops the retrying.
 * `shares`: 0 to 1 against the largest, null without a figure. `zero`: the shade for a share of 0, when that means "none".
 */
export function showShade(map: maplibregl.Map, districts: FeatureCollection, shares: Map<string, number | null>, ramp: Ramp, zero: string | null): () => void {
  const apply = () => {
    try {
      draw(map, districts, shares, ramp, zero)
    } catch {
      // the style is not ready: the listener below tries again
    }
  }
  // a new basemap style drops everything added to the old one, so draw again whenever ours is missing
  const again = () => {
    if (alive(map) && !map.getLayer(FILL)) apply()
  }
  apply()
  map.on('styledata', again)
  map.on('idle', again)
  return () => {
    map.off('styledata', again)
    map.off('idle', again)
  }
}

function draw(map: maplibregl.Map, districts: FeatureCollection, shares: Map<string, number | null>, ramp: Ramp, zero: string | null): void {
  const data: FeatureCollection = {
    type: 'FeatureCollection',
    features: districts.features.map((f) => {
      const name = String(f.properties?.name)
      const share = shares.get(name)
      return { type: 'Feature', geometry: f.geometry, properties: { name, share: share ?? -1 } }
    }),
  }
  const shade: maplibregl.ExpressionSpecification = ['case',
    ['<', ['get', 'share'], 0], SHADE_NONE,
    ['all', ['literal', zero != null], ['==', ['get', 'share'], 0]], zero ?? ramp[0],
    ['interpolate', ['linear'], ['get', 'share'], 0, ramp[0], 1, ramp[1]]]
  const src = map.getSource(SRC) as maplibregl.GeoJSONSource | undefined
  if (src && map.getLayer(FILL)) {
    src.setData(data)
    map.setPaintProperty(FILL, 'fill-color', shade)
    return
  }
  if (src) src.setData(data)
  else map.addSource(SRC, { type: 'geojson', data })
  // under the district outlines (and the rivers and dots above them), so names and lines stay readable
  const before = map.getLayer('ctx-districts-line') ? 'ctx-districts-line' : undefined
  map.addLayer({ id: FILL, type: 'fill', source: SRC,
    paint: { 'fill-color': shade, 'fill-opacity': 0.85 } }, before)
  if (!map.getLayer(HOT)) map.addLayer({ id: HOT, type: 'line', source: SRC, filter: ['==', ['get', 'name'], ''], paint: { 'line-color': '#F59E0B', 'line-width': 3.5 } })
}

export function pointShade(map: maplibregl.Map, name: string | null): void {
  if (alive(map) && map.getLayer(HOT)) map.setFilter(HOT, ['==', ['get', 'name'], name ?? ''])
}

export function clearShade(map: maplibregl.Map): void {
  if (!alive(map)) return
  try {
    for (const id of [HOT, FILL]) if (map.getLayer(id)) map.removeLayer(id)
    if (map.getSource(SRC)) map.removeSource(SRC)
  } catch {
    // the style has gone, and our layers with it
  }
}
