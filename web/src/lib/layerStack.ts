/**
 * The stacking order and opacity of the Jharkhand map layers. Pure: no MapLibre, no DOM.
 *
 * Bottom to top, the map is: the base picture (satellite, elevation colours, land cover or night lights: one at a time, always
 * at the bottom), then the layers you switched on in the order below, then name labels (always on top, so a reorder can never
 * bury a name), then the district cover (see components/map/context/ids.ts). The default order puts areas under lines under
 * points, so nothing bright hides what is above it. The viewer can move a layer up or down and set its opacity; both are kept
 * in the browser.
 *
 * Adding a layer: add its key to DEFAULT_STACK (or BASE_IMAGES in contextLayers.ts if it is a full-map picture). A test fails
 * if a layer is in neither.
 */
import { BASE_IMAGES, CONTEXT_LAYER_DEFS, type CityContextLayerKey } from './contextLayers'

/** Bottom to top. Excludes the base pictures (always at the bottom) and the water tool (it draws on top of its own accord). */
export const DEFAULT_STACK: CityContextLayerKey[] = [
  // areas
  'terrainslope', 'terrainaspect', 'terrainwetness', 'relief', 'forestloss', 'waterchange', 'lightschange', 'builtchange', 'burnchange', 'no2change', 'rainchange', 'floodextent', 'population', 'healthcounts', 'seismic', 'aquifers', 'groundwater', 'waterbodies', 'protected', 'mining', 'blocks', 'surfacewater', 'water', 'districts',
  // lines
  'basins', 'canals', 'constituencies', 'majorrivers', 'roads', 'railways', 'power',
  // points
  'places', 'healthcentres', 'services', 'localgov', 'landmarks', 'monitors', 'watertests', 'riverquality', 'dams', 'brickyards', 'ironmines', 'steelplants', 'cementplants', 'planunits', 'renewables', 'coalmines', 'coalplants', 'airmonitors',
]

/** Layers that are not in the order list: the base pictures, and the water tool. */
export const NOT_ORDERABLE: readonly CityContextLayerKey[] = [...BASE_IMAGES, 'waterflow']

export interface LayerStack {
  /** Bottom to top. */
  order: CityContextLayerKey[]
  /** 0.1 to 1 per layer; missing = 1. */
  opacity: Partial<Record<CityContextLayerKey, number>>
}

export const OPACITY_MIN = 0.1
export const STORAGE_KEY = 'vayugati.layerStack.v1'

export function defaultStack(): LayerStack {
  return { order: [...DEFAULT_STACK], opacity: {} }
}

const known = new Set<string>(CONTEXT_LAYER_DEFS.map((d) => d.key))

/** Make a stored value safe to use: drop unknown keys and repeats, put missing layers where the default has them, and keep opacity
 *  within range. Anything unreadable gives the default. */
export function sanitizeStack(raw: unknown): LayerStack {
  const out = defaultStack()
  if (!raw || typeof raw !== 'object') return out
  const r = raw as { order?: unknown; opacity?: unknown }
  if (Array.isArray(r.order)) {
    const seen = new Set<string>()
    const order = r.order.filter((k): k is CityContextLayerKey => typeof k === 'string' && DEFAULT_STACK.includes(k as CityContextLayerKey) && !seen.has(k) && !!seen.add(k))
    // a layer added since the order was saved goes right above the layer that precedes it in the default order
    for (const k of DEFAULT_STACK) {
      if (order.includes(k)) continue
      const before = DEFAULT_STACK[DEFAULT_STACK.indexOf(k) - 1]
      const at = before ? order.indexOf(before) : -1
      order.splice(at + 1, 0, k)
    }
    out.order = order
  }
  if (r.opacity && typeof r.opacity === 'object') {
    for (const [k, v] of Object.entries(r.opacity as Record<string, unknown>)) {
      if (!known.has(k) || typeof v !== 'number' || !Number.isFinite(v)) continue
      const o = Math.min(1, Math.max(OPACITY_MIN, v))
      if (o < 1) out.opacity[k as CityContextLayerKey] = Math.round(o * 100) / 100
    }
  }
  return out
}

/** Move a layer one place up or down among the layers that are switched on (the others keep their places). */
export function moveInStack(order: CityContextLayerKey[], key: CityContextLayerKey, dir: 'up' | 'down', isOn: (k: CityContextLayerKey) => boolean): CityContextLayerKey[] {
  const i = order.indexOf(key)
  if (i < 0) return order
  const step = dir === 'up' ? 1 : -1
  let j = i + step
  while (j >= 0 && j < order.length && !isOn(order[j])) j += step
  if (j < 0 || j >= order.length) return order
  const next = [...order]
  next[i] = order[j]
  next[j] = key
  return next
}

/** Drag a layer to a place in the list as the viewer sees it: index 0 is the top of the map, among the layers that are switched on.
 *  The switched-off layers keep their places. */
export function dragInStack(order: CityContextLayerKey[], key: CityContextLayerKey, toIndexTopFirst: number, isOn: (k: CityContextLayerKey) => boolean): CityContextLayerKey[] {
  if (!order.includes(key) || !isOn(key)) return order
  const visible = order.filter(isOn) // bottom first
  const n = visible.length
  const t = Math.min(n - 1, Math.max(0, Math.round(toIndexTopFirst)))
  const without = visible.filter((k) => k !== key)
  without.splice(n - 1 - t, 0, key)
  let i = 0
  return order.map((k) => (isOn(k) ? without[i++] : k))
}

/** Put `key` directly above or below `ref` in the order (bottom to top). Either layer may be switched off: the order covers all. */
export function placeRelative(order: CityContextLayerKey[], key: CityContextLayerKey, ref: CityContextLayerKey, where: 'above' | 'below'): CityContextLayerKey[] {
  if (key === ref || !order.includes(key) || !order.includes(ref)) return order
  const rest = order.filter((k) => k !== key)
  rest.splice(rest.indexOf(ref) + (where === 'above' ? 1 : 0), 0, key)
  return rest
}

/** Top or bottom of the whole order (a layer that is off goes there too, so it is there when switched on). */
export function placeEnd(order: CityContextLayerKey[], key: CityContextLayerKey, end: 'top' | 'bottom'): CityContextLayerKey[] {
  if (!order.includes(key)) return order
  const rest = order.filter((k) => k !== key)
  return end === 'top' ? [...rest, key] : [key, ...rest]
}

export function withOpacity(s: LayerStack, key: CityContextLayerKey, value: number): LayerStack {
  const o = Math.min(1, Math.max(OPACITY_MIN, value))
  const opacity = { ...s.opacity }
  if (o >= 1) delete opacity[key]
  else opacity[key] = Math.round(o * 100) / 100
  return { order: s.order, opacity }
}

export function isDefaultStack(s: LayerStack): boolean {
  return s.order.every((k, i) => k === DEFAULT_STACK[i]) && Object.keys(s.opacity).length === 0
}

/** A paint opacity (number, expression, or unset) multiplied by a factor. A zoom-dependent expression is scaled at its stops,
 *  because MapLibre allows a zoom curve only at the top of an expression. Returns undefined for an expression it cannot scale
 *  safely (the layer is then left as it is). */
export function scaleOpacity(base: unknown, factor: number): unknown {
  if (factor >= 1 && (base === undefined || typeof base === 'number')) return base === undefined ? 1 : base
  if (base === undefined || base === null) return factor
  if (typeof base === 'number') return Math.round(base * factor * 1000) / 1000
  if (!Array.isArray(base)) return undefined
  const text = JSON.stringify(base)
  if (!text.includes('"zoom"')) return ['*', factor, base]
  if (base[0] === 'interpolate' && Array.isArray(base[2]) && base[2][0] === 'zoom') {
    const out: unknown[] = base.slice(0, 3)
    for (let i = 3; i + 1 < base.length; i += 2) out.push(base[i], ['*', factor, base[i + 1]])
    return out
  }
  return undefined
}
