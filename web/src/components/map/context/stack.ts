import * as maplibregl from '../../../lib/maplibre'
import type { CityContextLayerKey, CityContextVisibility } from '../../../lib/contextLayers'
import { BASE_IMAGES } from '../../../lib/contextLayers'
import { type LayerStack, scaleOpacity } from '../../../lib/layerStack'
import { WATER_LAYER_IDS } from '../waterTool'
import { alive } from './geo'
import { COLUMN_DEFS, LAYERS, MASK_DISTRICT, SHOWS_OUTSIDE_DISTRICT, columnLayerIds } from './ids'

/** Layers a switch draws that are added on demand (not in LAYERS, which lists the ones added up front). */
const ON_DEMAND: Partial<Record<CityContextLayerKey, string[]>> = {
  satellite: ['ctx-satellite'],
  elevation: ['ctx-elevation'],
  relief: ['ctx-hillshade', 'ctx-contours-line', 'ctx-contours-label'],
}

/** Every map layer a switch draws: its fixed layers, its on-demand layers and its 3D columns. */
export function layerIdsOf(key: CityContextLayerKey): string[] {
  const cols = COLUMN_DEFS.filter((d) => d.key === key).flatMap((d) => columnLayerIds(d.kind))
  return [...LAYERS[key], ...(ON_DEMAND[key] ?? []), ...cols].filter((id) => !SHOWS_OUTSIDE_DISTRICT.includes(id))
}

/** The paint opacity properties of each layer type (symbols are left alone: names stay readable). */
const OPACITY_PROPS: Record<string, string[]> = {
  fill: ['fill-opacity'],
  line: ['line-opacity'],
  circle: ['circle-opacity', 'circle-stroke-opacity'],
  raster: ['raster-opacity'],
  'fill-extrusion': ['fill-extrusion-opacity'],
  'color-relief': ['color-relief-opacity'],
}

// what each layer's opacity was before we scaled it, so changing the slider always scales the original
const originals = new WeakMap<maplibregl.Map, Map<string, unknown>>()

export function forgetStack(map: maplibregl.Map): void {
  originals.delete(map)
}

function original(map: maplibregl.Map, id: string, prop: string): unknown {
  let m = originals.get(map)
  if (!m) originals.set(map, (m = new Map()))
  const k = `${id}|${prop}`
  if (!m.has(k)) m.set(k, map.getPaintProperty(id, prop as never))
  return m.get(k)
}

type AnyLayer = { id: string; type: string }

/**
 * Put the layers in the viewer's order and apply the viewer's opacity, then keep everything under the district cover.
 * Bottom to top: the base picture, the switched layers in order (areas, lines, points), name labels, the water tool's drawing.
 * Cheap when nothing changed: it only moves layers when the order on the map differs from the wanted one.
 */
export function applyLayerStack(map: maplibregl.Map, stack: LayerStack, visible: CityContextVisibility): void {
  if (!alive(map)) return
  if (map.getLayer(MASK_DISTRICT)) {
    const type = (id: string) => (map.getLayer(id) as AnyLayer | undefined)?.type
    const pictures = BASE_IMAGES.flatMap((k) => layerIdsOf(k))
    const ordered = stack.order.flatMap((k) => layerIdsOf(k))
    const body = ordered.filter((id) => type(id) !== 'symbol')
    const labels = ordered.filter((id) => type(id) === 'symbol')
    const water = [WATER_LAYER_IDS[4], WATER_LAYER_IDS[2], WATER_LAYER_IDS[1], WATER_LAYER_IDS[0]] // catchment, casing, line, flow... then the point
    const want = [...pictures, ...body, ...labels, ...water, WATER_LAYER_IDS[0]].filter((id, i, a) => map.getLayer(id) && a.indexOf(id) === i)
    const wantSet = new Set(want)
    const have = (map.getStyle()?.layers ?? []).map((l) => l.id).filter((id) => wantSet.has(id))
    if (have.length !== want.length || have.some((id, i) => id !== want[i])) {
      for (const id of want) map.moveLayer(id, MASK_DISTRICT)
    }
  }
  // opacity
  for (const key of [...BASE_IMAGES, ...stack.order] as CityContextLayerKey[]) {
    const factor = stack.opacity[key] ?? 1
    for (const id of layerIdsOf(key)) {
      const layer = map.getLayer(id) as AnyLayer | undefined
      if (!layer) continue
      for (const prop of OPACITY_PROPS[layer.type] ?? []) {
        const next = scaleOpacity(original(map, id, prop), factor)
        if (next !== undefined) map.setPaintProperty(id, prop as never, next as never)
      }
      // shaded relief has no opacity: its strength is (ensureRelief sets 0.85 on plain ground and 0.4 over satellite)
      if (layer.type === 'hillshade') map.setPaintProperty(id, 'hillshade-exaggeration', (visible.satellite ? 0.4 : 0.85) * factor)
    }
  }
  keepBelowCover(map)
}

/** Keep every `ctx-` layer under the district cover (see the rule in ids.ts). Layers can arrive above the cover when they
 *  are added later without a position (satellite, relief, labels, tools); this moves them back, so a new layer is clipped to
 *  the open district without any code of its own. Cheap: it only moves what is out of place. */
export function keepBelowCover(map: maplibregl.Map): void {
  if (!alive(map) || !map.getLayer(MASK_DISTRICT)) return
  const layers = map.getStyle()?.layers ?? []
  const coverAt = layers.findIndex((l) => l.id === MASK_DISTRICT)
  if (coverAt < 0) return
  for (const l of layers.slice(coverAt + 1)) {
    if (l.id.startsWith('ctx-') && !SHOWS_OUTSIDE_DISTRICT.includes(l.id)) map.moveLayer(l.id, MASK_DISTRICT)
  }
}
