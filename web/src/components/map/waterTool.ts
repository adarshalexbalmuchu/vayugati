import type * as maplibregl from 'maplibre-gl'
import { cellOf, followDownstream, isFlat, loadHydro, lngLatOf, snapToStream, upstreamOf } from '../../lib/hydro'

/**
 * "Follow water": click a point on the Jharkhand map; the map shows the area whose water reaches it (upstream catchment) and
 * the path the water takes from it until it leaves Jharkhand. A terrain-based estimate from the flow grid in
 * lib/hydro.ts. River names and basins come from India-WRIS (the authority); the computation only supplies the geometry.
 */

export interface WaterResult {
  lng: number
  lat: number
  /** The click was moved onto the stream next to it. */
  snapped: boolean
  /** Area upstream of the point, km2, inside the mapped box. */
  areaKm2: number
  /** The catchment reaches the edge of the grid: the real area is larger. */
  areaIsLowerBound: boolean
  /** Length of the drawn downstream path, km. */
  pathKm: number
  /** How the path ends: leaves Jharkhand, reaches a low point with no outflow, or runs out of the data. */
  end: 'leaves-state' | 'sink' | 'edge' | 'limit'
  /** India-WRIS major rivers the path runs along, in order. */
  rivers: string[]
  /** The India-WRIS major river nearest the point (within 400 m), if any. */
  nearRiver: string | null
  basin: string | null
  district: string | null
  /** Length of the path on very flat ground, km (null if the flat grid is not available) and what "very flat" means. */
  flatKm: number | null
  flatDropM: number | null
  flatSpanKm: number | null
  /** The drawn downstream path, start to end (cut where it leaves Jharkhand). */
  path: [number, number][]
  /** Is this place on land whose water reaches the point (inside the blue area)? */
  inCatchment: (lng: number, lat: number) => boolean
}

export interface WaterLookups {
  inState: (lng: number, lat: number) => boolean
  district: (lng: number, lat: number) => string | null
  basin: (lng: number, lat: number) => string | null
}

const CATCH = 'ctx-water-catch'
const PATH = 'ctx-water-path'
const POINT = 'ctx-water-point'
const FLAT = 'ctx-water-flat'
export const WATER_LAYER_IDS = [POINT, `${PATH}-flow`, FLAT, `${PATH}-line`, `${PATH}-casing`, CATCH]
export const WATER_SOURCE_IDS = [POINT, PATH, FLAT, CATCH]

// ---- India-WRIS river names ------------------------------------------------------------------------------------------

export interface Seg { x0: number; y0: number; x1: number; y1: number; name: string }
const riverCache = new Map<string, Promise<Seg[]>>()

export function loadRivers(base: string): Promise<Seg[]> {
  let p = riverCache.get(base)
  if (!p) {
    p = fetch(`${base}/majorrivers.geojson`).then(async (r) => {
      if (!r.ok) return []
      const fc = (await r.json()) as { features: { properties: { name?: string }; geometry: { type: string; coordinates: number[][] | number[][][] } }[] }
      const segs: Seg[] = []
      for (const f of fc.features) {
        const name = String(f.properties?.name ?? '')
        const parts = (f.geometry.type === 'MultiLineString' ? f.geometry.coordinates : [f.geometry.coordinates]) as number[][][]
        for (const part of parts) for (let i = 0; i + 1 < part.length; i++) segs.push({ x0: part[i][0], y0: part[i][1], x1: part[i + 1][0], y1: part[i + 1][1], name })
      }
      return segs
    }).catch(() => [])
    riverCache.set(base, p)
  }
  return p
}

/** The nearest river within `maxM` metres, by planar distance to its segments (fine at this scale). */
export function nearestRiver(segs: Seg[], lng: number, lat: number, maxM: number): string | null {
  const kx = 111320 * Math.cos((lat * Math.PI) / 180)
  const ky = 110540
  let best = maxM
  let name: string | null = null
  for (const s of segs) {
    const ax = (s.x0 - lng) * kx, ay = (s.y0 - lat) * ky
    const bx = (s.x1 - lng) * kx, by = (s.y1 - lat) * ky
    const dx = bx - ax, dy = by - ay
    const len2 = dx * dx + dy * dy
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2))
    const d = Math.hypot(ax + t * dx, ay + t * dy)
    if (d < best) {
      best = d
      name = s.name
    }
  }
  return name
}

// ---- drawing ---------------------------------------------------------------------------------------------------------

// White dashes that run along the path, downstream, over the dark line: the classic dash-array animation. The dashes
// move in the direction the line is drawn, and the path is drawn from the point downstream.
const DASH_STEPS: number[][] = [
  [0, 4, 3], [0.5, 4, 2.5], [1, 4, 2], [1.5, 4, 1.5], [2, 4, 1], [2.5, 4, 0.5], [3, 4, 0],
  [0, 0.5, 3, 3.5], [0, 1, 3, 3], [0, 1.5, 3, 2.5], [0, 2, 3, 2], [0, 2.5, 3, 1.5], [0, 3, 3, 1], [0, 3.5, 3, 0.5],
]
let flowTimer = 0

function stopFlowAnimation(): void {
  if (flowTimer) cancelAnimationFrame(flowTimer)
  flowTimer = 0
}

function startFlowAnimation(map: maplibregl.Map): void {
  stopFlowAnimation()
  const id = `${PATH}-flow`
  // People who ask their system for less motion get still dashes.
  if (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches) return
  let step = -1
  const tick = (t: number) => {
    if (!map.getLayer(id)) {
      flowTimer = 0
      return
    }
    const next = Math.floor(t / 70) % DASH_STEPS.length
    if (next !== step) {
      step = next
      try { map.setPaintProperty(id, 'line-dasharray', DASH_STEPS[step]) } catch { /* the map is going away */ }
    }
    flowTimer = requestAnimationFrame(tick)
  }
  flowTimer = requestAnimationFrame(tick)
}

export function clearWaterOverlay(map: maplibregl.Map): void {
  stopFlowAnimation()
  for (const id of WATER_LAYER_IDS) if (map.getLayer(id)) map.removeLayer(id)
  for (const id of WATER_SOURCE_IDS) if (map.getSource(id)) map.removeSource(id)
}

function drawCatchment(map: maplibregl.Map, up: ReturnType<typeof upstreamOf>, west: number, north: number, cellDeg: number): void {
  const w = up.bounds.c1 - up.bounds.c0 + 1
  const h = up.bounds.r1 - up.bounds.r0 + 1
  // A very large catchment is drawn from every k-th cell, so the picture stays a few megapixels.
  const k = Math.max(1, Math.ceil(Math.sqrt((w * h) / 4_000_000)))
  const cw = Math.ceil(w / k), ch = Math.ceil(h / k)
  const canvas = document.createElement('canvas')
  canvas.width = cw
  canvas.height = ch
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const img = ctx.createImageData(cw, ch)
  const at = (r: number, c: number) => (r < 0 || c < 0 || r >= ch || c >= cw ? 0 : up.mask[Math.min(h - 1, r * k) * w + Math.min(w - 1, c * k)])
  for (let r = 0; r < ch; r++) {
    for (let c = 0; c < cw; c++) {
      if (!at(r, c)) continue
      const edge = !at(r - 1, c) || !at(r + 1, c) || !at(r, c - 1) || !at(r, c + 1)
      const i = (r * cw + c) * 4
      img.data[i] = 37
      img.data[i + 1] = 99
      img.data[i + 2] = 235
      img.data[i + 3] = edge ? 220 : 90
    }
  }
  ctx.putImageData(img, 0, 0)
  const wLng = west + up.bounds.c0 * cellDeg
  const eLng = wLng + w * cellDeg
  const nLat = north - up.bounds.r0 * cellDeg
  const sLat = nLat - h * cellDeg
  map.addSource(CATCH, { type: 'image', url: canvas.toDataURL('image/png'), coordinates: [[wLng, nLat], [eLng, nLat], [eLng, sLat], [wLng, sLat]] })
  map.addLayer({ id: CATCH, type: 'raster', source: CATCH, paint: { 'raster-opacity': 1, 'raster-resampling': 'nearest' } },
    map.getLayer('ctx-protected-fill') ? 'ctx-protected-fill' : undefined)
}

// ---- the tool --------------------------------------------------------------------------------------------------------

function kmBetween(a: [number, number], b: [number, number]): number {
  const kx = 111.32 * Math.cos(((a[1] + b[1]) / 2 * Math.PI) / 180)
  return Math.hypot((b[0] - a[0]) * kx, (b[1] - a[1]) * 110.54)
}

export async function followWater(
  map: maplibregl.Map, base: string, lng: number, lat: number, look: WaterLookups, snapRadiusCells?: number,
): Promise<WaterResult | { error: string }> {
  const grid = await loadHydro(base)
  const cell = cellOf(grid, lng, lat)
  if (!cell) return { error: 'That point is outside the mapped area.' }
  // Snap to the stream within about 12 screen pixels of the click (so a click that just misses a river still finds it),
  // between 3 and 25 cells (270 m to 2.2 km).
  const metresPerPixel = (78271.5 * Math.cos((lat * Math.PI) / 180)) / 2 ** map.getZoom()
  // The point asked about must be in Jharkhand, and so must the stream it is moved to: a bigger stream just across the edge would
  // otherwise be chosen, and the answer would start outside the state ("0.0 km, then it leaves Jharkhand").
  if (!look.inState(lng, lat)) return { error: 'That point is outside Jharkhand. Choose a point inside the state.' }
  const inside = (r: number, c: number) => { const p = lngLatOf(grid, r, c); return look.inState(p[0], p[1]) }
  const s = snapToStream(grid, cell.r, cell.c, snapRadiusCells ?? Math.max(3, Math.min(25, Math.round((12 * metresPerPixel) / 90))), inside)
  const up = upstreamOf(grid, s.r, s.c)
  const down = followDownstream(grid, s.r, s.c)
  const start = lngLatOf(grid, s.r, s.c)

  // Cut the path where it leaves Jharkhand.
  const coords: [number, number][] = []
  let leaves = false
  for (const c of down.cells) {
    const p = lngLatOf(grid, c.r, c.c)
    if (coords.length > 0 && !look.inState(p[0], p[1])) {
      leaves = true
      break
    }
    coords.push(p)
  }
  let pathKm = 0
  let flatKm = 0
  const flatRuns: [number, number][][] = []
  let run: [number, number][] = []
  for (let i = 1; i < coords.length; i++) {
    const d = kmBetween(coords[i - 1], coords[i])
    pathKm += d
    if (isFlat(grid, down.cells[i - 1].r, down.cells[i - 1].c)) {
      flatKm += d
      if (run.length === 0) run.push(coords[i - 1])
      run.push(coords[i])
    } else if (run.length) {
      flatRuns.push(run)
      run = []
    }
  }
  if (run.length) flatRuns.push(run)

  const segs = await loadRivers(base)
  const rivers: string[] = []
  for (let i = 0; i < coords.length; i += 6) {
    const n = nearestRiver(segs, coords[i][0], coords[i][1], 400)
    if (n && rivers[rivers.length - 1] !== n) rivers.push(n)
  }

  clearWaterOverlay(map)
  drawCatchment(map, up, grid.meta.west, grid.meta.north, grid.meta.cellDeg)
  const before = map.getLayer('ctx-mask-district') ? 'ctx-mask-district' : undefined
  map.addSource(PATH, { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords.length > 1 ? coords : [start, start] } } })
  map.addLayer({ id: `${PATH}-casing`, type: 'line', source: PATH, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#FFFFFF', 'line-width': 6 } }, before)
  map.addLayer({ id: `${PATH}-line`, type: 'line', source: PATH, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#0B3C7D', 'line-width': 3 } }, before)
  // stretches where the land is too flat for the elevation model to give the direction: amber dashes over the dark line
  if (grid.flat) {
    map.addSource(FLAT, { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: flatRuns } } })
    map.addLayer({ id: FLAT, type: 'line', source: FLAT, layout: { 'line-cap': 'butt', 'line-join': 'round' }, paint: { 'line-color': '#F59E0B', 'line-width': 3, 'line-dasharray': [1.2, 1.2] } }, before)
  }
  map.addLayer({ id: `${PATH}-flow`, type: 'line', source: PATH, layout: { 'line-cap': 'butt', 'line-join': 'round' }, paint: { 'line-color': '#FFFFFF', 'line-width': 1.6, 'line-opacity': 0.9, 'line-dasharray': DASH_STEPS[0] } }, before)
  startFlowAnimation(map)
  map.addSource(POINT, { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: start } } })
  map.addLayer({ id: POINT, type: 'circle', source: POINT, paint: { 'circle-radius': 6, 'circle-color': '#FFFFFF', 'circle-stroke-color': '#0B3C7D', 'circle-stroke-width': 3 } }, before)

  return {
    lng: start[0], lat: start[1], snapped: s.snapped,
    areaKm2: up.areaKm2, areaIsLowerBound: up.touchesEdge || up.truncated,
    pathKm, end: leaves ? 'leaves-state' : down.end, rivers,
    flatKm: grid.flat ? flatKm : null, flatDropM: grid.meta.flatDropM ?? null, flatSpanKm: grid.meta.flatKm ?? null,
    nearRiver: nearestRiver(segs, start[0], start[1], 400),
    basin: look.basin(start[0], start[1]), district: look.district(start[0], start[1]),
    path: coords,
    inCatchment: (x, y) => {
      const q = cellOf(grid, x, y)
      if (!q || q.r < up.bounds.r0 || q.r > up.bounds.r1 || q.c < up.bounds.c0 || q.c > up.bounds.c1) return false
      return up.mask[(q.r - up.bounds.r0) * (up.bounds.c1 - up.bounds.c0 + 1) + (q.c - up.bounds.c0)] === 1
    },
  }
}
