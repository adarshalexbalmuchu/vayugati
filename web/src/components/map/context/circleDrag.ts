/**
 * Circle slab, drag version: with the header's circle tool on, press where the centre should be, drag out to the radius you want and let go.
 * A live circle and its radius follow the pointer; on release the 3D slab of that circle opens. A plain click (no drag) opens nothing: the
 * facts around a point have their own tool (attachPointPick below), so drawing a 3D area never opens them by mistake.
 * The map's own drag-to-move is switched off while a drawing tool is on.
 */
import type * as maplibregl from 'maplibre-gl'
import { CIRCLE_MAX_KM, CIRCLE_MIN_KM, circleRing } from '../../../lib/airScene'
import { boxRing, refusal, type Pt } from '../../../lib/drawnShape'

const SRC = 'vg-circle-draw'
const LAYERS = ['vg-circle-draw-fill', 'vg-circle-draw-line', 'vg-circle-draw-centre']
/** a press that moves less than this many pixels is a click, not a drag */
const DRAG_PX = 8

export interface CircleDragHooks {
  inState: (lng: number, lat: number) => boolean
  /** A plain click (no drag): nothing opens, this only lets the map know the click was the tool's, so it does not also open a popup. */
  onClick: () => void
  /** A drag: the centre and the radius in km (between the smallest and largest allowed, in half kilometres). */
  onCircle: (lng: number, lat: number, km: number) => void
  /** A box or a polygon: its corners. */
  onShape: (ring: Pt[]) => void
}

/** Radius in km from the centre to a point, measured the way circleRing draws (flat, scaled by latitude). */
export function radiusKm(lng0: number, lat0: number, lng: number, lat: number): number {
  const dx = (lng - lng0) * 111320 * Math.cos((lat0 * Math.PI) / 180)
  const dy = (lat - lat0) * 110574
  return Math.hypot(dx, dy) / 1000
}

export function clampRadius(km: number): number {
  return Math.min(CIRCLE_MAX_KM, Math.max(CIRCLE_MIN_KM, Math.round(km * 2) / 2))
}

/** The circle and the box are dragged out; the polygon is drawn point by point (polygonDraw.ts). */
export function attachCircleDrag(map: maplibregl.Map, hooks: CircleDragHooks, shape: 'circle' | 'box' = 'circle'): () => void {
  const el = map.getCanvasContainer()
  const host = map.getContainer()
  const wasPanning = map.dragPan.isEnabled()
  if (wasPanning) map.dragPan.disable()
  // with the map's own panning off, a finger drag would otherwise scroll the page and cancel ours
  const touched = [el, map.getCanvas()]
  const touchWas = touched.map((n) => n.style.touchAction)
  for (const n of touched) n.style.touchAction = 'none'
  let start: { x: number; y: number; lng: number; lat: number; id: number } | null = null
  let dragged = false
  let label: HTMLDivElement | null = null
  let fade = 0

  const clear = () => {
    window.clearTimeout(fade)
    for (const id of LAYERS) if (map.getLayer(id)) map.removeLayer(id)
    if (map.getSource(SRC)) map.removeSource(SRC)
    label?.remove()
    label = null
  }

  /** The area being drawn: `ring` closed, and the circle's centre where there is one. */
  const draw = (ring: number[][], centre?: Pt) => {
    const data: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[...ring, ring[0]]] } },
        ...(centre ? [{ type: 'Feature' as const, properties: {}, geometry: { type: 'Point' as const, coordinates: centre } }] : []),
      ],
    }
    const src = map.getSource(SRC) as maplibregl.GeoJSONSource | undefined
    if (src) {
      src.setData(data)
      return
    }
    map.addSource(SRC, { type: 'geojson', data })
    map.addLayer({ id: LAYERS[0], type: 'fill', source: SRC, filter: ['==', '$type', 'Polygon'], paint: { 'fill-color': '#2563eb', 'fill-opacity': 0.14 } })
    map.addLayer({ id: LAYERS[1], type: 'line', source: SRC, filter: ['==', '$type', 'Polygon'], paint: { 'line-color': '#1d4ed8', 'line-width': 2.5 } })
    map.addLayer({ id: LAYERS[2], type: 'circle', source: SRC, filter: ['==', '$type', 'Point'], paint: { 'circle-radius': 5, 'circle-color': '#ffffff', 'circle-stroke-color': '#1d4ed8', 'circle-stroke-width': 2.5 } })
  }

  const showLabel = (clientX: number, clientY: number, text: string) => {
    if (!label) {
      label = document.createElement('div')
      label.style.cssText =
        'position:absolute;z-index:6;pointer-events:none;background:#1d4ed8;color:#fff;font:600 12px system-ui,sans-serif;padding:4px 9px;border-radius:999px;box-shadow:0 4px 14px rgba(0,0,0,.25);white-space:nowrap'
      host.appendChild(label)
    }
    label.textContent = text
    const r = host.getBoundingClientRect()
    label.style.left = `${Math.min(clientX - r.left + 14, r.width - 220)}px`
    label.style.top = `${Math.max(clientY - r.top - 34, 4)}px`
  }

  const lngLatAt = (e: PointerEvent) => {
    const r = el.getBoundingClientRect()
    return map.unproject([e.clientX - r.left, e.clientY - r.top])
  }

  const down = (e: PointerEvent) => {
    if (e.button !== 0 || !e.isPrimary) return
    const ll = lngLatAt(e)
    if (!hooks.inState(ll.lng, ll.lat)) return
    clear()
    start = { x: e.clientX, y: e.clientY, lng: ll.lng, lat: ll.lat, id: e.pointerId }
    dragged = false
    try { el.setPointerCapture(e.pointerId) } catch { /* the pointer is gone */ }
  }

  const move = (e: PointerEvent) => {
    if (!start || e.pointerId !== start.id) return
    if (!dragged && Math.hypot(e.clientX - start.x, e.clientY - start.y) < DRAG_PX) return
    dragged = true
    const ll = lngLatAt(e)
    if (shape === 'circle') {
      const raw = radiusKm(start.lng, start.lat, ll.lng, ll.lat)
      const km = clampRadius(raw)
      draw(circleRing(start.lat, start.lng, km, 120), [start.lng, start.lat])
      showLabel(e.clientX, e.clientY, `${km} km${raw > CIRCLE_MAX_KM ? ' (largest)' : raw < CIRCLE_MIN_KM ? ' (smallest)' : ''} · let go to open in 3D`)
      return
    }
    draw(boxRing([start.lng, start.lat], [ll.lng, ll.lat]))
    showLabel(e.clientX, e.clientY, 'let go to open in 3D')
  }

  const up = (e: PointerEvent) => {
    if (!start || e.pointerId !== start.id) return
    const s = start
    start = null
    try { el.releasePointerCapture(e.pointerId) } catch { /* already released */ }
    if (!dragged) {
      clear()
      hooks.onClick()
      return
    }
    const ll = lngLatAt(e)
    if (shape === 'circle') {
      const km = clampRadius(radiusKm(s.lng, s.lat, ll.lng, ll.lat))
      clear()
      hooks.onCircle(s.lng, s.lat, km)
      return
    }
    const ring = boxRing([s.lng, s.lat], [ll.lng, ll.lat])
    const why = refusal(ring)
    clear()
    if (!why) {
      hooks.onShape(ring)
      return
    }
    // say why nothing opened, for a few seconds
    showLabel(e.clientX, e.clientY, why)
    fade = window.setTimeout(clear, 3500)
  }

  const cancel = () => {
    start = null
    clear()
  }

  el.addEventListener('pointerdown', down)
  el.addEventListener('pointermove', move)
  el.addEventListener('pointerup', up)
  el.addEventListener('pointercancel', cancel)
  return () => {
    el.removeEventListener('pointerdown', down)
    el.removeEventListener('pointermove', move)
    el.removeEventListener('pointerup', up)
    el.removeEventListener('pointercancel', cancel)
    clear()
    touched.forEach((n, i) => { n.style.touchAction = touchWas[i] })
    if (wasPanning) map.dragPan.enable()
  }
}

/**
 * "Around a point": the next plain click on the map (a press that moves less than a few pixels) gives the card for that point. Dragging still
 * moves the map. This is its own tool, apart from the circle, box and polygon, which only ever draw an area for the 3D view.
 */
export function attachPointPick(map: maplibregl.Map, hooks: { inState: (lng: number, lat: number) => boolean; onPoint: (lng: number, lat: number) => void }): () => void {
  const el = map.getCanvasContainer()
  let start: { x: number; y: number; id: number } | null = null
  const down = (e: PointerEvent) => {
    if (e.button !== 0 || !e.isPrimary) return
    start = { x: e.clientX, y: e.clientY, id: e.pointerId }
  }
  const up = (e: PointerEvent) => {
    if (!start || e.pointerId !== start.id) return
    const s = start
    start = null
    if (Math.hypot(e.clientX - s.x, e.clientY - s.y) >= DRAG_PX) return
    const r = el.getBoundingClientRect()
    const ll = map.unproject([e.clientX - r.left, e.clientY - r.top])
    if (hooks.inState(ll.lng, ll.lat)) hooks.onPoint(ll.lng, ll.lat)
  }
  const cancel = () => { start = null }
  el.addEventListener('pointerdown', down)
  el.addEventListener('pointerup', up)
  el.addEventListener('pointercancel', cancel)
  return () => {
    el.removeEventListener('pointerdown', down)
    el.removeEventListener('pointerup', up)
    el.removeEventListener('pointercancel', cancel)
  }
}
