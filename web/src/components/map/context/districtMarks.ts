/**
 * Showing which district is which: for people who do not know Jharkhand's districts by sight.
 *  - DistrictMarks: shade the districts an answer is about and put their name (and rank) on each; a click on a label opens that district.
 *  - attachDistrictNameTip: on a computer, a small label follows the pointer over the state view with the name of the district under it.
 */
import type { Feature, FeatureCollection, Geometry, Position } from 'geojson'
import * as maplibregl from '../../../lib/maplibre'
import { alive, districtAt, ringArea } from './geo'
import { framePadding, sheetCover, sheetCoverSide } from './phoneSheet'

export interface PlaceMark {
  name: string
  lng: number
  lat: number
}

export interface DistrictMark {
  name: string
  /** place in a ranked answer, or null when the answer is about this one district */
  rank: number | null
}

function inRing(r: Position[], x: number, y: number): boolean {
  let inside = false
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i]
    const [xj, yj] = r[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** A point inside a district to hang its name on: the middle of its largest piece, moved inside it when the middle falls outside. */
export function labelPoint(g: Geometry): [number, number] | null {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []
  const ring = polys.map((p) => p[0]).sort((a, b) => Math.abs(ringArea(b)) - Math.abs(ringArea(a)))[0]
  if (!ring || ring.length < 3) return null
  let a = 0
  let cx = 0
  let cy = 0
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const f = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1]
    a += f
    cx += (ring[j][0] + ring[i][0]) * f
    cy += (ring[j][1] + ring[i][1]) * f
  }
  if (a === 0) return [ring[0][0], ring[0][1]]
  const x = cx / (3 * a)
  const y = cy / (3 * a)
  if (inRing(ring, x, y)) return [x, y]
  // the middle is outside (a bent shape): take the middle of the widest stretch inside, on the same latitude
  const xs: number[] = []
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > y !== yj > y) xs.push(((xj - xi) * (y - yi)) / (yj - yi) + xi)
  }
  xs.sort((p, q) => p - q)
  let best: [number, number] | null = null
  let width = -1
  for (let i = 0; i + 1 < xs.length; i += 2) {
    if (xs[i + 1] - xs[i] > width) {
      width = xs[i + 1] - xs[i]
      best = [(xs[i] + xs[i + 1]) / 2, y]
    }
  }
  return best
}

const SRC = 'vg-district-marks'
const FILL = 'vg-district-marks-fill'
const LINE = 'vg-district-marks-line'

/**
 * Draw the shading of the marked districts, and keep it drawn. The background map may still be loading, or be switching after it failed, when
 * adding to it throws: the shading is then added as soon as the map takes it, and the answer and the names do not wait. Returns what stops it.
 */
export function keepShaded(map: maplibregl.Map, features: () => Feature[]): () => void {
  const draw = () => {
    try {
      if (!map.getSource(SRC)) map.addSource(SRC, { type: 'geojson', data: { type: 'FeatureCollection', features: features() } })
      if (!map.getLayer(FILL)) map.addLayer({ id: FILL, type: 'fill', source: SRC, paint: { 'fill-color': '#0F6CBD', 'fill-opacity': ['case', ['get', 'hot'], 0.6, 0.32] } })
      if (!map.getLayer(LINE)) map.addLayer({ id: LINE, type: 'line', source: SRC, paint: { 'line-color': '#0A4A82', 'line-width': 2.4 } })
    } catch {
      // the style is not ready: the listeners below try again
    }
  }
  const again = () => { if (alive(map) && !map.getLayer(LINE)) draw() }
  draw()
  map.on('styledata', again)
  map.on('idle', again)
  return () => {
    map.off('styledata', again)
    map.off('idle', again)
  }
}

/** A label's box on the screen: its middle and size, in pixels. */
export interface LabelBox { x: number; y: number; w: number; h: number }

/** How many name heights a name may be moved up or down. */
const REACH_ROWS = 3

/** The part of the screen names may be moved within, in pixels. */
export interface FreeArea { left: number; top: number; right: number; bottom: number }

/**
 * How far each label must move so that none lies on another. The labels come most important first: each keeps its own place if it is free,
 * else takes the nearest free one just above, below or to a side, without being carried out of the free area. A name is never moved far, as
 * it would then seem to name another district: where nothing near is free it takes the place that covers least. Pixels, rightward and
 * downward positive.
 */
export function spreadLabels(boxes: LabelBox[], area?: FreeArea, gap = 2): [number, number][] {
  const placed: LabelBox[] = []
  const covered = (a: LabelBox) => placed.reduce((sum, p) => sum
    + Math.max(0, (a.w + p.w) / 2 + gap - Math.abs(a.x - p.x)) * Math.max(0, (a.h + p.h) / 2 + gap - Math.abs(a.y - p.y)), 0)
  const inside = (a: LabelBox) => !area || (a.x - a.w / 2 >= area.left && a.x + a.w / 2 <= area.right && a.y - a.h / 2 >= area.top && a.y + a.h / 2 <= area.bottom)
  return boxes.map((box) => {
    const moves: { dx: number; dy: number; cost: number }[] = []
    for (let row = -REACH_ROWS; row <= REACH_ROWS; row++) {
      for (let side = -4; side <= 4; side++) { // sideways in quarters of the name's width, at most one width
        // a step up costs a shade less than a step down, and a step aside more than either
        moves.push({ dx: side * (box.w / 4), dy: row * (box.h + gap), cost: Math.abs(row) + 0.8 * Math.abs(side) + (row > 0 ? 0.1 : 0) + (side > 0 ? 0.05 : 0) })
      }
    }
    moves.sort((a, b) => a.cost - b.cost)
    let best: { dx: number; dy: number; over: number } = { dx: 0, dy: 0, over: covered(box) }
    for (const m of moves) {
      if (best.over === 0) break
      const at = { ...box, x: box.x + m.dx, y: box.y + m.dy }
      if (!inside(at)) continue
      const over = covered(at)
      if (over < best.over) best = { dx: m.dx, dy: m.dy, over }
    }
    placed.push({ ...box, x: box.x + best.dx, y: box.y + best.dy })
    return [best.dx, best.dy]
  })
}

export class DistrictMarks {
  private markers = new Map<string, maplibregl.Marker>()
  private features: Feature[] = []
  private stopShading: (() => void) | null = null
  private stopSpacing: (() => void) | null = null

  constructor(
    private map: maplibregl.Map,
    private districts: () => FeatureCollection | undefined,
    private regionBounds: [number, number, number, number],
    private onPick: (name: string) => void,
  ) {}

  show(marks: DistrictMark[] | null, places: PlaceMark[] = []): void {
    this.clear()
    const map = this.map
    const all = this.districts()?.features ?? []
    if (!alive(map)) return
    // a place the answer went to: its name and the district it is in
    for (const p of places) {
      const inside = districtAt(this.districts(), p.lng, p.lat)
      const el = document.createElement('div')
      el.setAttribute('data-place-mark', p.name)
      el.className = 'flex flex-col items-center'
      const text = document.createElement('span')
      text.className = 'whitespace-nowrap rounded-full border border-white bg-accent-700 px-2 py-0.5 text-[11px] font-semibold text-white shadow-lg'
      text.textContent = inside ? `${p.name} · ${inside} district` : p.name
      const dot = document.createElement('span')
      dot.className = 'mt-0.5 h-3 w-3 rounded-full border-2 border-white bg-accent-700 shadow'
      el.append(text, dot)
      this.markers.set(`place:${p.name}`, new maplibregl.Marker({ element: el, anchor: 'bottom', offset: [0, 6] }).setLngLat([p.lng, p.lat]).addTo(map))
    }
    if (!marks?.length) return
    const found = marks.flatMap((m) => {
      const f = all.find((d) => d.properties?.name === m.name)
      const at = f ? labelPoint(f.geometry) : null
      return f && at ? [{ m, f, at }] : []
    })
    if (!found.length) return
    this.features = found.map(({ m, f }) => ({ type: 'Feature', properties: { name: m.name, hot: false }, geometry: f.geometry }))
    this.stopShading = keepShaded(map, () => this.features)
    for (const { m, at } of found) {
      const el = document.createElement('button')
      el.type = 'button'
      el.title = `Open ${m.name} district`
      el.setAttribute('data-district-mark', m.name)
      el.className = 'flex items-center gap-1 whitespace-nowrap rounded-full border border-white bg-accent-700 py-0.5 pl-0.5 pr-2 text-[11px] font-semibold text-white shadow-lg'
      if (m.rank != null) {
        const n = document.createElement('span')
        n.className = 'flex h-4 w-4 items-center justify-center rounded-full bg-white text-[10px] font-bold text-accent-700'
        n.textContent = String(m.rank)
        el.append(n)
      } else el.classList.add('pl-2')
      el.append(m.name)
      el.addEventListener('click', (e) => {
        e.stopPropagation()
        this.onPick(m.name)
      })
      this.markers.set(m.name, new maplibregl.Marker({ element: el }).setLngLat(at).addTo(map))
    }
    this.stopSpacing = this.keepApart(found.map(({ m, at }) => ({ name: m.name, at })))
    // if a name would be off the screen or under the layers card, fit the whole state into the free part of the map
    const box = map.getContainer()
    const card = box.querySelector('details[data-layers]')?.closest('.maplibregl-ctrl')
    const covered = card && box.clientWidth >= 768 ? card.getBoundingClientRect().right - box.getBoundingClientRect().left : 0
    const hidden = found.some(({ at }) => {
      const p = map.project(at)
      return p.x < covered + 60 || p.x > box.clientWidth - sheetCoverSide() - 60 || p.y < 20 || p.y > box.clientHeight - sheetCover() - 40
    })
    if (hidden) {
      const [w, s, e, n] = this.regionBounds
      // a phone: into the part of the map its panel leaves free
      const padding = framePadding(box.clientHeight) ?? { left: Math.min(covered, box.clientWidth / 2) + 30, right: 30, top: 30, bottom: 50 }
      map.fitBounds([[w, s], [e, n]], { padding, duration: 900 })
    }
  }

  /** Make one marked district stand out (while its row in the answer is pointed at). */
  emphasise(name: string | null): void {
    if (!alive(this.map)) return
    const src = this.map.getSource(SRC) as maplibregl.GeoJSONSource | undefined
    if (!src) return
    this.features = this.features.map((f) => ({ ...f, properties: { ...f.properties, hot: f.properties?.name === name } }))
    src.setData({ type: 'FeatureCollection', features: this.features })
  }

  /** Keep the districts' names off one another as the map moves: the first of the answer stays put, later ones step aside. */
  private keepApart(named: { name: string; at: [number, number] }[]): () => void {
    const map = this.map
    const apart = () => {
      if (!alive(map)) return
      const shown = named.flatMap(({ name, at }) => {
        const marker = this.markers.get(name)
        const el = marker?.getElement()
        if (!marker || !el?.offsetWidth) return []
        const p = map.project(at)
        return [{ marker, box: { x: p.x, y: p.y, w: el.offsetWidth, h: el.offsetHeight } }]
      })
      const view = map.getContainer()
      const free = { left: 0, top: 0, right: view.clientWidth - sheetCoverSide(), bottom: view.clientHeight - sheetCover() }
      spreadLabels(shown.map((s) => s.box), free).forEach((move, i) => shown[i].marker.setOffset(move))
    }
    apart()
    map.on('move', apart)
    return () => { map.off('move', apart) }
  }

  clear(): void {
    this.stopSpacing?.()
    this.stopSpacing = null
    this.stopShading?.()
    this.stopShading = null
    for (const m of this.markers.values()) m.remove()
    this.markers.clear()
    this.features = []
    if (!alive(this.map)) return
    try {
      for (const id of [LINE, FILL]) if (this.map.getLayer(id)) this.map.removeLayer(id)
      if (this.map.getSource(SRC)) this.map.removeSource(SRC)
    } catch {
      // a style that has not loaded holds nothing of ours
    }
  }
}

/** The district's name beside the pointer, on the state view of a computer. `blocked` says when to stay out of the way. */
export function attachDistrictNameTip(map: maplibregl.Map, districts: () => FeatureCollection | undefined, blocked: () => boolean, extra: (name: string) => string | null = () => null): () => void {
  if (typeof window === 'undefined' || !window.matchMedia?.('(hover: hover)').matches) return () => {}
  const tip = document.createElement('div')
  tip.setAttribute('data-district-tip', '1')
  tip.className = 'pointer-events-none absolute z-20 whitespace-nowrap rounded-md bg-slate-900/90 px-2 py-1 text-[11px] font-semibold text-white shadow-lg'
  tip.style.display = 'none'
  map.getContainer().appendChild(tip)
  const hide = () => {
    tip.style.display = 'none'
  }
  const move = (e: maplibregl.MapMouseEvent) => {
    const name = blocked() || map.getZoom() > 9.5 ? null : districtAt(districts(), e.lngLat.lng, e.lngLat.lat)
    if (!name) return hide()
    const more = extra(name)
    tip.textContent = more ? `${name} district · ${more}` : `${name} district`
    tip.style.display = ''
    tip.style.left = `${e.point.x + 14}px`
    tip.style.top = `${e.point.y + 12}px`
  }
  map.on('mousemove', move)
  map.on('mouseout', hide)
  map.on('movestart', hide)
  return () => {
    map.off('mousemove', move)
    map.off('mouseout', hide)
    map.off('movestart', hide)
    tip.remove()
  }
}
