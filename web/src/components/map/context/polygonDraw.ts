/**
 * Polygon, point by point: with the header's Polygon tool on, each click puts down a corner and the lines follow the pointer. The shape is
 * closed by clicking the first corner again, double-clicking, or pressing Enter, and then opens in 3D. Backspace takes the last corner
 * away. The map still pans and zooms while it is drawn: only a press that barely moves counts as a click.
 */
import type * as maplibregl from 'maplibre-gl'
import { SHAPE_MAX_POINTS, crossing, refusal, type Pt } from '../../../lib/drawnShape'

const SRC = 'vg-poly-draw'
const LAYERS = ['vg-poly-draw-fill', 'vg-poly-draw-line', 'vg-poly-draw-points']
/** a press that moves less than this many pixels is a click, not a drag of the map */
const CLICK_PX = 8
/** a click this close to the first corner closes the shape */
const CLOSE_PX = 14
/** two clicks this close together in time and place are a double-click */
const DOUBLE_MS = 350
const DOUBLE_PX = 8

export interface PolygonDraw {
  detach: () => void
  /** take the last corner away */
  undo: () => void
  /** close the shape and open it (when it is a good one) */
  finish: () => void
}

/** Whether a new corner `next` would make the outline cross itself. */
export function crossesAfter(pts: Pt[], next: Pt): boolean {
  const n = pts.length
  if (n < 2) return false
  for (let i = 0; i < n - 2; i++) if (crossing(pts[n - 1], next, pts[i], pts[i + 1])) return true
  return false
}

/** Whether closing the outline (last corner back to the first) would cross it. */
export function crossesWhenClosed(pts: Pt[]): boolean {
  const n = pts.length
  for (let i = 1; i < n - 2; i++) if (crossing(pts[n - 1], pts[0], pts[i], pts[i + 1])) return true
  return false
}

export function attachPolygonDraw(
  map: maplibregl.Map,
  hooks: { inState: (lng: number, lat: number) => boolean; onShape: (ring: Pt[]) => void; onClick: () => void },
): PolygonDraw {
  const el = map.getCanvasContainer()
  const host = map.getContainer()
  const wasDoubleZoom = map.doubleClickZoom.isEnabled()
  if (wasDoubleZoom) map.doubleClickZoom.disable()

  let pts: Pt[] = []
  let cursor: Pt | null = null
  let press: { x: number; y: number; id: number } | null = null
  let last = { t: 0, x: 0, y: 0 }
  let label: HTMLDivElement | null = null
  let flashUntil = 0
  let fade = 0

  const clearLayers = () => {
    for (const id of LAYERS) if (map.getLayer(id)) map.removeLayer(id)
    if (map.getSource(SRC)) map.removeSource(SRC)
  }

  const render = () => {
    const features: GeoJSON.Feature[] = []
    if (pts.length >= 3) features.push({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[...pts, pts[0]]] } })
    const line = cursor ? [...pts, cursor] : pts
    if (line.length >= 2) features.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: line } })
    pts.forEach((p, i) => features.push({ type: 'Feature', properties: { first: i === 0 ? 1 : 0 }, geometry: { type: 'Point', coordinates: p } }))
    const data: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features }
    const src = map.getSource(SRC) as maplibregl.GeoJSONSource | undefined
    if (src) {
      src.setData(data)
      return
    }
    map.addSource(SRC, { type: 'geojson', data })
    map.addLayer({ id: LAYERS[0], type: 'fill', source: SRC, filter: ['==', '$type', 'Polygon'], paint: { 'fill-color': '#2563eb', 'fill-opacity': 0.14 } })
    map.addLayer({ id: LAYERS[1], type: 'line', source: SRC, filter: ['==', '$type', 'LineString'], paint: { 'line-color': '#1d4ed8', 'line-width': 2.5 } })
    map.addLayer({
      id: LAYERS[2], type: 'circle', source: SRC, filter: ['==', '$type', 'Point'],
      paint: { 'circle-radius': ['case', ['==', ['get', 'first'], 1], 7, 4.5], 'circle-color': '#ffffff', 'circle-stroke-color': '#1d4ed8', 'circle-stroke-width': 2.5 },
    })
  }

  const place = (clientX: number, clientY: number, text: string) => {
    if (!label) {
      label = document.createElement('div')
      label.style.cssText =
        'position:absolute;z-index:6;pointer-events:none;background:#1d4ed8;color:#fff;font:600 12px system-ui,sans-serif;padding:4px 9px;border-radius:999px;box-shadow:0 4px 14px rgba(0,0,0,.25);white-space:nowrap'
      host.appendChild(label)
    }
    label.textContent = text
    const r = host.getBoundingClientRect()
    label.style.left = `${Math.max(4, Math.min(clientX - r.left + 14, r.width - 300))}px`
    label.style.top = `${Math.max(clientY - r.top - 34, 4)}px`
  }
  const dropLabel = () => {
    label?.remove()
    label = null
  }
  let pointer = { x: 0, y: 0 }
  const say = (text: string, ms = 0) => {
    window.clearTimeout(fade)
    place(pointer.x, pointer.y, text)
    flashUntil = ms ? Date.now() + ms : 0
    if (ms) fade = window.setTimeout(dropLabel, ms)
  }
  const progress = () => {
    const n = pts.length
    return n === 0 ? 'Click to put down the first corner' : n < 3 ? `${n} corner${n === 1 ? '' : 's'} · keep clicking` : `${n} corners · click the first one to finish`
  }

  const lngLatAt = (e: PointerEvent): Pt => {
    const r = el.getBoundingClientRect()
    const ll = map.unproject([e.clientX - r.left, e.clientY - r.top])
    return [ll.lng, ll.lat]
  }

  const finish = () => {
    if (pts.length < 3) return say('Put down at least 3 corners first', 3000)
    if (crossesWhenClosed(pts)) return say('Closing it here would make the lines cross: take a corner away or move on', 4000)
    const why = refusal(pts)
    if (why) return say(why, 4000)
    const ring = pts
    pts = []
    cursor = null
    clearLayers()
    dropLabel()
    hooks.onShape(ring)
  }

  const undo = () => {
    if (!pts.length) return
    pts = pts.slice(0, -1)
    render()
    say(progress())
  }

  const down = (e: PointerEvent) => {
    if (e.button !== 0 || !e.isPrimary) return
    press = { x: e.clientX, y: e.clientY, id: e.pointerId }
  }

  const up = (e: PointerEvent) => {
    if (!press || e.pointerId !== press.id) return
    const p = press
    press = null
    pointer = { x: e.clientX, y: e.clientY }
    if (Math.hypot(e.clientX - p.x, e.clientY - p.y) >= CLICK_PX) return // the map was moved
    hooks.onClick() // the click is this tool's: the map must not also pick a district or open a popup with it
    const at = lngLatAt(e)
    // a double-click closes the shape: the second click is not a new corner
    const now = Date.now()
    const dbl = now - last.t < DOUBLE_MS && Math.hypot(e.clientX - last.x, e.clientY - last.y) < DOUBLE_PX
    last = { t: now, x: e.clientX, y: e.clientY }
    if (dbl && pts.length >= 3) {
      finish()
      return
    }
    if (dbl) return
    // a click on the first corner closes the shape
    if (pts.length >= 3) {
      const r = el.getBoundingClientRect()
      const f = map.project(pts[0])
      if (Math.hypot(e.clientX - r.left - f.x, e.clientY - r.top - f.y) <= CLOSE_PX) {
        finish()
        return
      }
    }
    if (!hooks.inState(at[0], at[1])) return say('Keep the corners inside Jharkhand', 3000)
    if (pts.length >= SHAPE_MAX_POINTS) return say(`That is as many corners as one shape can have (${SHAPE_MAX_POINTS}): click the first one to finish`, 4000)
    if (crossesAfter(pts, at)) return say('That line would cross another one: choose a different spot', 3500)
    pts = [...pts, at]
    render()
    say(progress())
  }

  const move = (e: PointerEvent) => {
    pointer = { x: e.clientX, y: e.clientY }
    if (e.pointerType === 'touch') return
    cursor = pts.length ? lngLatAt(e) : null
    if (pts.length) render()
    if (Date.now() >= flashUntil) place(e.clientX, e.clientY, progress())
    else if (label) place(e.clientX, e.clientY, label.textContent ?? '')
  }
  const leave = () => {
    cursor = null
    if (pts.length) render()
    if (Date.now() >= flashUntil) dropLabel()
  }
  const cancel = () => {
    press = null
  }
  const key = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement | null
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return
    if (e.key === 'Enter') {
      e.preventDefault()
      finish()
    } else if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault()
      undo()
    }
  }

  el.addEventListener('pointerdown', down)
  el.addEventListener('pointerup', up)
  el.addEventListener('pointermove', move)
  el.addEventListener('pointerleave', leave)
  el.addEventListener('pointercancel', cancel)
  document.addEventListener('keydown', key)
  return {
    undo,
    finish,
    detach: () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerleave', leave)
      el.removeEventListener('pointercancel', cancel)
      document.removeEventListener('keydown', key)
      window.clearTimeout(fade)
      dropLabel()
      clearLayers()
      if (wasDoubleZoom) map.doubleClickZoom.enable()
    },
  }
}
