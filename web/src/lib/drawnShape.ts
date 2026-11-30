/**
 * A box or free shape drawn on the map: its outline as lon/lat points, its size limits, how it travels in the 3D view's address, and
 * what of a layer lies inside it. Pure. Flat geometry on lon/lat, which is good to well under 1% over the sizes allowed.
 */
import type { Geometry, Position } from 'geojson'

export type Pt = [number, number]
export type Shape = 'circle' | 'box' | 'free'

/** Each side of the shape's box must be within these, in km (the largest circle is 60 km across). */
export const SHAPE_MIN_KM = 0.5
export const SHAPE_MAX_KM = 60
/** Corners kept of a free shape: enough to follow a finger, few enough to put in an address. */
export const SHAPE_MAX_POINTS = 60

const KM_LAT = 110.574
const kmLon = (lat: number) => 111.32 * Math.cos((lat * Math.PI) / 180)

export function bboxOfRing(ring: Position[]): [number, number, number, number] {
  let w = Infinity
  let s = Infinity
  let e = -Infinity
  let n = -Infinity
  for (const [x, y] of ring) {
    if (x < w) w = x
    if (x > e) e = x
    if (y < s) s = y
    if (y > n) n = y
  }
  return [w, s, e, n]
}

export function sizeKm(ring: Pt[]): { width: number; height: number } {
  const [w, s, e, n] = bboxOfRing(ring)
  return { width: (e - w) * kmLon((s + n) / 2), height: (n - s) * KM_LAT }
}

export function centreOf(ring: Pt[]): { lat: number; lon: number } {
  const [w, s, e, n] = bboxOfRing(ring)
  return { lat: (s + n) / 2, lon: (w + e) / 2 }
}

/** Why a shape cannot be opened, in words for the person; null when it can. */
export function refusal(ring: Pt[] | null): string | null {
  if (!ring || ring.length < 3) return 'That was not an area. Press and drag to draw one.'
  const { width, height } = sizeKm(ring)
  if (width > SHAPE_MAX_KM || height > SHAPE_MAX_KM) return `That is too large: keep it within ${SHAPE_MAX_KM} km across.`
  if (width < SHAPE_MIN_KM || height < SHAPE_MIN_KM) return 'That is too small: drag further.'
  return null
}

export function boxRing(a: Pt, b: Pt): Pt[] {
  const [w, e] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])]
  const [s, n] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])]
  return [[w, s], [e, s], [e, n], [w, n]]
}

// ---- tidying a free outline ------------------------------------------------------------------------------------------------------

function offLine(p: Pt, a: Pt, b: Pt): number {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const len2 = dx * dx + dy * dy
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2))
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)
}

function peuker(line: Pt[], tolerance: number): Pt[] {
  if (line.length < 3) return line
  let far = 0
  let at = 0
  for (let i = 1; i < line.length - 1; i++) {
    const d = offLine(line[i], line[0], line[line.length - 1])
    if (d > far) {
      far = d
      at = i
    }
  }
  if (far <= tolerance) return [line[0], line[line.length - 1]]
  return [...peuker(line.slice(0, at + 1), tolerance).slice(0, -1), ...peuker(line.slice(at), tolerance)]
}

/** Where two segments cross, not counting a shared end. */
export function crossing(a: Pt, b: Pt, c: Pt, d: Pt): Pt | null {
  const rx = b[0] - a[0]
  const ry = b[1] - a[1]
  const sx = d[0] - c[0]
  const sy = d[1] - c[1]
  const den = rx * sy - ry * sx
  if (den === 0) return null
  const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den
  const u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den
  return t > 0 && t < 1 && u > 0 && u < 1 ? [a[0] + t * rx, a[1] + t * ry] : null
}

const area2 = (ring: Pt[]) => Math.abs(ring.reduce((sum, p, i) => sum + p[0] * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * p[1], 0))

/** Cut off the loops where an outline crosses itself (a finger overshooting its start), keeping the larger part each time. */
export function removeLoops(ring: Pt[]): Pt[] {
  let out = ring
  for (let guard = 0; guard < ring.length; guard++) {
    let cut: Pt[] | null = null
    const n = out.length
    for (let i = 0; i < n && !cut; i++) {
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue // neighbours
        const x = crossing(out[i], out[(i + 1) % n], out[j], out[(j + 1) % n])
        if (!x) continue
        const inner = [x, ...out.slice(i + 1, j + 1)]
        const outer = [...out.slice(0, i + 1), x, ...out.slice(j + 1)]
        cut = area2(inner) > area2(outer) ? inner : outer
        break
      }
    }
    if (!cut) return out
    out = cut
  }
  return out
}

/** A freely drawn trail made into an outline: fewer corners, no loops. */
export function tidy(trail: Pt[]): Pt[] {
  if (trail.length < 3) return trail
  const [w, s, e, n] = bboxOfRing(trail)
  let tolerance = Math.max(e - w, n - s) / 200
  // a closing shape begins and ends in the same place, so it is thinned in two halves
  const half = Math.floor(trail.length / 2)
  const thin = () => [...peuker(trail.slice(0, half + 1), tolerance).slice(0, -1), ...peuker(trail.slice(half), tolerance)]
  let out = thin()
  while (out.length > SHAPE_MAX_POINTS && tolerance > 0) {
    tolerance *= 1.5
    out = thin()
  }
  return removeLoops(out)
}

// ---- the address -----------------------------------------------------------------------------------------------------------------

export const shapeText = (ring: Pt[]): string => ring.map(([x, y]) => `${x.toFixed(4)},${y.toFixed(4)}`).join(';')

/** The outline from the address (?shape=lon,lat;lon,lat;…), or null if it is not a sensible one. */
export function parseShape(text: string | null): Pt[] | null {
  if (!text) return null
  const ring = text.split(';').map((pair) => pair.split(',').map(Number) as Pt)
  if (ring.length > SHAPE_MAX_POINTS * 2) return null
  if (!ring.every((p) => p.length === 2 && p.every(Number.isFinite) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 85)) return null
  return refusal(ring) ? null : ring
}

// ---- what is inside --------------------------------------------------------------------------------------------------------------

export function inRing(p: Position, ring: Position[]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside // eslint-disable-line no-mixed-operators
  }
  return inside
}

function lineTouches(line: Position[], ring: Pt[]): boolean {
  if (line.some((p) => inRing(p, ring))) return true
  for (let i = 1; i < line.length; i++) {
    for (let j = 0, k = ring.length - 1; j < ring.length; k = j++) if (crossing(line[i - 1] as Pt, line[i] as Pt, ring[k], ring[j])) return true
  }
  return false
}

/** Whether any part of a feature lies inside the shape. */
export function touches(ring: Pt[], g: Geometry | null | undefined, box = bboxOfRing(ring)): boolean {
  if (!g || !('coordinates' in g)) return false
  if (g.type === 'Point') return inRing(g.coordinates, ring)
  // a quick look at the boxes first
  const all: Position[] = []
  const walk = (a: unknown): void => {
    if (typeof (a as Position)[0] === 'number') all.push(a as Position)
    else for (const x of a as unknown[]) walk(x)
  }
  walk(g.coordinates)
  const [w, s, e, n] = bboxOfRing(all)
  if (w > box[2] || e < box[0] || s > box[3] || n < box[1]) return false
  const polygon = (rings: Position[][]) =>
    lineTouches(rings[0], ring) || (inRing(ring[0], rings[0]) && !rings.slice(1).some((hole) => inRing(ring[0], hole)))
  switch (g.type) {
    case 'MultiPoint': return g.coordinates.some((p) => inRing(p, ring))
    case 'LineString': return lineTouches(g.coordinates, ring)
    case 'MultiLineString': return g.coordinates.some((l) => lineTouches(l, ring))
    case 'Polygon': return polygon(g.coordinates)
    case 'MultiPolygon': return g.coordinates.some(polygon)
  }
}
