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

/** `shares`: 0 to 1 against the largest, null without a figure. `zero`: the shade for a share of 0, when that means "none". */
export function showShade(map: maplibregl.Map, districts: FeatureCollection, shares: Map<string, number | null>, ramp: Ramp, zero: string | null): void {
  if (!alive(map)) return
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
  if (src) {
    src.setData(data)
    map.setPaintProperty(FILL, 'fill-color', shade)
    return
  }
  map.addSource(SRC, { type: 'geojson', data })
  // under the district outlines (and the rivers and dots above them), so names and lines stay readable
  const before = map.getLayer('ctx-districts-line') ? 'ctx-districts-line' : undefined
  map.addLayer({ id: FILL, type: 'fill', source: SRC,
    paint: { 'fill-color': shade, 'fill-opacity': 0.85 } }, before)
  map.addLayer({ id: HOT, type: 'line', source: SRC, filter: ['==', ['get', 'name'], ''], paint: { 'line-color': '#F59E0B', 'line-width': 3.5 } })
}

export function pointShade(map: maplibregl.Map, name: string | null): void {
  if (alive(map) && map.getLayer(HOT)) map.setFilter(HOT, ['==', ['get', 'name'], name ?? ''])
}

export function clearShade(map: maplibregl.Map): void {
  if (!alive(map)) return
  for (const id of [HOT, FILL]) if (map.getLayer(id)) map.removeLayer(id)
  if (map.getSource(SRC)) map.removeSource(SRC)
}
