/**
 * What the water flow tells you in practice: two questions asked of the traced point.
 *
 *  - Downstream: if something were spilled or let out at this point, what does the surface water pass on its way? Villages and towns,
 *    lakes, dams, protected areas, mines, plants and yards that lie within CORRIDOR_KM of the traced path, in the order the water reaches them.
 *  - Upstream: what lies on the land whose water reaches this point? The same layers, counted inside the catchment.
 *
 * Pure: no React, no MapLibre, no DOM. It reads only the layers the platform already holds (NearData). It is a screening list of MAPPED features
 * along a terrain-based path (90 m), not a pollution, flood or health assessment, and the card says so. The distances are straight-line on a
 * flat plane, good to well under 1 % over the lengths involved.
 */
import type { Feature, FeatureCollection, Geometry, Position } from 'geojson'
import { siteCenter, type LngLat, type NearData } from './nearSite'

/** How close to the path a feature must be to be listed. A display choice, stated on the card. */
export const CORRIDOR_KM = 1

const R_LAT = 110.574
const R_LNG_EQ = 111.32
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const round1 = (km: number) => Math.round(km * 10) / 10

export interface PathHit {
  name: string | null
  /** km along the path from the start to the closest point of the path to the feature */
  alongKm: number
  /** km from the path (0 when the path runs through it) */
  offKm: number
  pop?: number | null
  extra?: string
  /**
   * Towns only: how the town met the corridor.
   *  - 'through': the path crosses the town's boundary (or starts inside it); offKm is 0
   *  - 'near': the boundary lies within CORRIDOR_KM of the path; offKm is the gap between the boundary and the path
   *  - 'centre': the town has no mapped boundary, so its centre point was tested; offKm is the distance of that point
   */
  how?: 'through' | 'near' | 'centre'
}

export interface DownstreamResult {
  corridorKm: number
  pathKm: number
  towns: PathHit[]
  villages: PathHit[]
  lakes: PathHit[]
  dams: PathHit[]
  protectedAreas: PathHit[]
  sites: { key: string; label: string; partial: boolean; items: PathHit[] }[]
}

export interface UpstreamResult {
  areaKm2: number
  /** the catchment runs off the edge of the mapped box: there is more upstream than counted */
  lowerBound: boolean
  towns: { name: string; pop: number | null }[]
  /** villages are counted, not listed (there can be thousands); the largest few by their own Census figure are named */
  villageCount: number
  villagesLargest: { name: string; pop: number | null }[]
  dams: { name: string; river?: string }[]
  sites: { key: string; label: string; partial: boolean; items: (string | null)[] }[]
}

/** Path points thinned to about `stepKm` apart, with the distance along the path of each. */
function thin(path: [number, number][], stepKm: number): { p: [number, number]; at: number }[] {
  const out: { p: [number, number]; at: number }[] = []
  let at = 0
  let last = -Infinity
  for (let i = 0; i < path.length; i++) {
    if (i > 0) {
      const k = Math.cos(((path[i][1] + path[i - 1][1]) / 2 * Math.PI) / 180) * R_LNG_EQ
      at += Math.hypot((path[i][0] - path[i - 1][0]) * k, (path[i][1] - path[i - 1][1]) * R_LAT)
    }
    if (at - last >= stepKm || i === 0 || i === path.length - 1) {
      out.push({ p: path[i], at })
      last = at
    }
  }
  return out
}

const BUCKET_DEG = 0.01 // about 1.1 km: a feature within CORRIDOR_KM of a path segment is in a cell the segment touches or a neighbouring cell

interface PathPt { p: [number, number]; at: number }
/** One piece of the path between two consecutive vertices, with the distance along the path at its start and its length. */
interface Seg { a: [number, number]; b: [number, number]; at: number; km: number }
export interface Corridor {
  pts: PathPt[]
  /** every vertex of the path (not thinned), with the distance along it: the town boundaries are tested against these */
  raw: PathPt[]
  box: [number, number, number, number]
  lengthKm: number
  /** the continuous path: every piece between two vertices, in the grid cells its bounding box covers (points are measured to these pieces, not to sampled points) */
  buckets: Map<string, Seg[]>
}

const bucketKey = (bx: number, by: number) => `${bx},${by}`

export function corridorOf(path: [number, number][]): Corridor {
  const pts = thin(path, 0.25)
  const raw = thin(path, 0)
  // the box is taken from every vertex: one taken from the thinned points can fall up to a quarter of a kilometre short of the path
  const xs = raw.map((q) => q.p[0])
  const ys = raw.map((q) => q.p[1])
  const padLat = CORRIDOR_KM / R_LAT
  const padLng = CORRIDOR_KM / (Math.cos((Math.min(...ys) * Math.PI) / 180) * R_LNG_EQ)
  const buckets = new Map<string, Seg[]>()
  const add = (cx: number, cy: number, sg: Seg) => {
    const key = bucketKey(cx, cy)
    const list = buckets.get(key)
    if (list) list.push(sg)
    else buckets.set(key, [sg])
  }
  for (let i = 0; i + 1 < raw.length; i++) {
    const a = raw[i], b = raw[i + 1]
    const sg: Seg = { a: a.p, b: b.p, at: a.at, km: b.at - a.at }
    const x0 = Math.floor(Math.min(a.p[0], b.p[0]) / BUCKET_DEG), x1 = Math.floor(Math.max(a.p[0], b.p[0]) / BUCKET_DEG)
    const y0 = Math.floor(Math.min(a.p[1], b.p[1]) / BUCKET_DEG), y1 = Math.floor(Math.max(a.p[1], b.p[1]) / BUCKET_DEG)
    for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) add(cx, cy, sg)
  }
  return {
    pts, raw, buckets,
    box: [Math.min(...xs) - padLng, Math.min(...ys) - padLat, Math.max(...xs) + padLng, Math.max(...ys) + padLat],
    lengthKm: pts.length ? pts[pts.length - 1].at : 0,
  }
}

/**
 * The closest the path comes to (lng, lat), measured to the path as a continuous line (to the nearest point on any piece between two vertices, not to the
 * nearest vertex or sampled point), when that is within about CORRIDOR_KM: its distance (km) and how far along the path that nearest point is.
 */
function closest(c: Corridor, lng: number, lat: number): { km: number; at: number } | null {
  if (lng < c.box[0] || lng > c.box[2] || lat < c.box[1] || lat > c.box[3]) return null
  const k = Math.cos((lat * Math.PI) / 180) * R_LNG_EQ
  const bx = Math.floor(lng / BUCKET_DEG)
  const by = Math.floor(lat / BUCKET_DEG)
  let best = Infinity
  let at = 0
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      const list = c.buckets.get(bucketKey(bx + dx, by + dy))
      if (!list) continue
      for (const sg of list) {
        // flat plane scaled for the latitude, as the town test does
        const ax = (sg.a[0] - lng) * k, ay = (sg.a[1] - lat) * R_LAT
        const ex = (sg.b[0] - sg.a[0]) * k, ey = (sg.b[1] - sg.a[1]) * R_LAT
        const len2 = ex * ex + ey * ey
        const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * ex + ay * ey) / len2))
        const d = Math.hypot(ax + t * ex, ay + t * ey)
        if (d < best) {
          best = d
          at = sg.at + t * sg.km
        }
      }
    }
  }
  return Number.isFinite(best) ? { km: best, at } : null
}

function ringContains(ring: Position[], x: number, y: number): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside // eslint-disable-line no-mixed-operators
  }
  return inside
}

function polygons(g: Geometry): Position[][][] {
  return g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []
}

/** Where a feature meets the corridor: the closest the path comes to it, and how far along that is. */
function hitOf(c: Corridor, g: Geometry | null | undefined): { km: number; at: number } | null {
  if (!g) return null
  if (g.type === 'Point') return closest(c, g.coordinates[0], g.coordinates[1])
  if (g.type === 'MultiPoint') {
    let best: { km: number; at: number } | null = null
    for (const p of g.coordinates) {
      const h = closest(c, p[0], p[1])
      if (h && (!best || h.km < best.km)) best = h
    }
    return best
  }
  const polys = polygons(g)
  if (!polys.length) return null
  let best: { km: number; at: number } | null = null
  const ring0 = polys.map((poly) => poly[0])
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const ring of ring0) for (const p of ring) { if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0]; if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1] }
  if (maxX < c.box[0] || minX > c.box[2] || maxY < c.box[1] || minY > c.box[3]) return null // nowhere near the path
  // the path runs through it: the first path point inside an outline is where the water meets it (holes ignored: a pond island is not a gap in the lake)
  for (const q of c.pts) {
    if (q.p[0] < minX || q.p[0] > maxX || q.p[1] < minY || q.p[1] > maxY) continue
    if (ring0.some((ring) => ringContains(ring, q.p[0], q.p[1]))) return { km: 0, at: q.at }
  }
  // otherwise the closest of the outline's own points (outlines are dense enough for a 1 km corridor)
  for (const ring of ring0) {
    for (const p of ring) {
      const h = closest(c, p[0], p[1])
      if (h && (!best || h.km < best.km)) best = h
    }
  }
  return best
}

// ---- towns: the path against the town's boundary -------------------------------------------------------------------------------
// A town is an area, not a point: its centre can be a kilometre from a river that runs along its edge. Where the town has a mapped boundary the path
// is tested against the boundary itself (exact segment against segment, on a flat plane scaled for the latitude); the centre point is the fallback.

interface XY { x: number; y: number }

function ringContainsXY(ring: XY[], p: XY): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    if (ring[i].y > p.y !== ring[j].y > p.y && p.x < ((ring[j].x - ring[i].x) * (p.y - ring[i].y)) / (ring[j].y - ring[i].y) + ring[i].x) inside = !inside // eslint-disable-line no-mixed-operators
  }
  return inside
}

/** Where segment a-b meets segment c-d: the position along a-b (0 to 1) of the crossing, or null if they do not cross. Parallel segments are left to the distance test. */
function crossAt(a: XY, b: XY, c: XY, d: XY): number | null {
  const rx = b.x - a.x, ry = b.y - a.y, sx = d.x - c.x, sy = d.y - c.y
  const den = rx * sy - ry * sx
  if (den === 0) return null
  const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / den
  const u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / den
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null
}

/** Distance from p to segment a-b, and where along a-b the nearest point is (0 to 1). */
function pointToSegment(p: XY, a: XY, b: XY): { d: number; t: number } {
  const dx = b.x - a.x, dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2))
  return { d: Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy)), t }
}

/** Why a ring cannot be used, or null if it can. Touching (a shared vertex, an enclave sharing an edge) is normal in survey boundaries and accepted; a proper self-crossing, an open ring, no area or a non-number is not. */
export function ringProblem(ring: Position[] | undefined): 'short' | 'not a number' | 'not closed' | 'no area' | 'crosses itself' | null {
  if (!Array.isArray(ring) || ring.length < 4) return 'short'
  if (!ring.every((q) => Array.isArray(q) && Number.isFinite(q[0]) && Number.isFinite(q[1]))) return 'not a number'
  const f = ring[0], l = ring[ring.length - 1]
  if (f[0] !== l[0] || f[1] !== l[1]) return 'not closed'
  let area2 = 0
  for (let i = 1; i < ring.length; i++) area2 += ring[i - 1][0] * ring[i][1] - ring[i][0] * ring[i - 1][1]
  const orient = (a: Position, b: Position, c: Position) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))
  const n = ring.length - 1
  for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[i + 1]
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue // the first and last edges meet at the closing vertex
      const c = ring[j], d = ring[j + 1]
      if (orient(a, b, c) * orient(a, b, d) < 0 && orient(c, d, a) * orient(c, d, b) < 0) return 'crosses itself'
    }
  }
  if (area2 === 0) return 'no area'
  return null
}

interface Poly { shell: Position[]; holes: Position[][] }
export interface BoundaryCheck { polys: Poly[]; problems: string[] }
const checked = new WeakMap<object, BoundaryCheck>()

/**
 * The usable polygons of a town boundary, with what was left out and why. A polygon whose outer ring is unusable is left out altogether (the town then
 * falls back to its centre point). A hole that is unusable or lies outside its outer ring is left out and the polygon kept (so an enclave is then counted
 * as part of the town, the cautious side for a screening list). Checked once per boundary.
 */
export function checkBoundary(g: Geometry | null | undefined): BoundaryCheck {
  if (!g) return { polys: [], problems: ['no geometry'] }
  const hit = checked.get(g)
  if (hit) return hit
  const polys: Poly[] = [], problems: string[] = []
  for (const rings of polygons(g)) {
    const bad = ringProblem(rings[0])
    if (bad) { problems.push(`outer ring ${bad}`); continue }
    const shell = rings[0], holes: Position[][] = []
    const sxy = shell.map((q) => ({ x: q[0], y: q[1] }))
    for (const h of rings.slice(1)) {
      const hb = ringProblem(h)
      // a hole sits inside its outer ring; vertices lying on the outer ring (a shared edge) are tested by a point just inside the hole's first edge
      const inside = !hb && h.some((q) => ringContainsXY(sxy, { x: q[0], y: q[1] })) && h.filter((q) => !ringContainsXY(sxy, { x: q[0], y: q[1] })).length <= h.length / 2
      if (hb || !inside) problems.push(`hole ${hb ?? 'outside the outer ring'}`)
      else holes.push(h)
    }
    polys.push({ shell, holes })
  }
  const out = { polys, problems }
  checked.set(g, out)
  return out
}

/** The outer rings of a town boundary that can be used (see checkBoundary). */
export function usableRings(g: Geometry | null | undefined): Position[][] {
  return checkBoundary(g).polys.map((p) => p.shell)
}

/**
 * The path against a town boundary: whether the path runs through it (touches or crosses it, or starts inside it and not in one of its holes), and
 * otherwise how far the boundary is from the path and how far along the path the two come closest. Null when the boundary is not within CORRIDOR_KM,
 * or the geometry has no usable polygon. Holes (enclaves that are not part of the town) count as edges of the town; a path wholly inside a hole is not through.
 */
export function townHit(c: Corridor, g: Geometry | null | undefined): { km: number; at: number; through: boolean } | null {
  const polys = checkBoundary(g).polys
  if (!polys.length) return null
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const p of polys) for (const q of p.shell) { if (q[0] < minX) minX = q[0]; if (q[0] > maxX) maxX = q[0]; if (q[1] < minY) minY = q[1]; if (q[1] > maxY) maxY = q[1] }
  if (maxX < c.box[0] || minX > c.box[2] || maxY < c.box[1] || minY > c.box[3]) return null
  const lat0 = (minY + maxY) / 2
  const kx = Math.cos((lat0 * Math.PI) / 180) * R_LNG_EQ
  const proj = (lng: number, lat: number): XY => ({ x: (lng - minX) * kx, y: (lat - minY) * R_LAT })
  const padX = CORRIDOR_KM / kx, padY = CORRIDOR_KM / R_LAT
  const lo = { x: minX - padX, y: minY - padY }, hi = { x: maxX + padX, y: maxY + padY }
  const xy = polys.map((p) => ({ shell: p.shell.map((q) => proj(q[0], q[1])), holes: p.holes.map((h) => h.map((q) => proj(q[0], q[1]))) }))
  const edgeRings = xy.flatMap((p) => [p.shell, ...p.holes])
  const raw = c.raw
  let best: { km: number; at: number } | null = null
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i], b = raw[Math.min(i + 1, raw.length - 1)]
    // only the stretch of path near the town's box matters
    if (Math.max(a.p[0], b.p[0]) < lo.x || Math.min(a.p[0], b.p[0]) > hi.x || Math.max(a.p[1], b.p[1]) < lo.y || Math.min(a.p[1], b.p[1]) > hi.y) continue
    const pa = proj(a.p[0], a.p[1]), pb = proj(b.p[0], b.p[1])
    const segKm = b.at - a.at
    // the path starts inside the town (only the first vertex can start inside without crossing the boundary on the way in)
    if (i === 0 && xy.some((p) => ringContainsXY(p.shell, pa) && !p.holes.some((h) => ringContainsXY(h, pa)))) return { km: 0, at: 0, through: true }
    let tCross: number | null = null
    for (const ring of edgeRings) {
      for (let k = 1; k < ring.length; k++) {
        const t = crossAt(pa, pb, ring[k - 1], ring[k])
        if (t != null && (tCross == null || t < tCross)) tCross = t
      }
    }
    if (tCross != null) return { km: 0, at: a.at + tCross * segKm, through: true }
    if (i === raw.length - 1) continue
    for (const ring of edgeRings) {
      for (let k = 1; k < ring.length; k++) {
        const cand = [
          { ...pointToSegment(pa, ring[k - 1], ring[k]), t: 0 },
          { ...pointToSegment(pb, ring[k - 1], ring[k]), t: 1 },
          (() => { const r = pointToSegment(ring[k - 1], pa, pb); return { d: r.d, t: r.t } })(),
          (() => { const r = pointToSegment(ring[k], pa, pb); return { d: r.d, t: r.t } })(),
        ]
        for (const cd of cand) if (!best || cd.d < best.km) best = { km: cd.d, at: a.at + cd.t * segKm }
      }
    }
  }
  if (!best || best.km > CORRIDOR_KM) return null
  // a path that only touches the boundary (along an edge, or at a vertex) is through it
  return best.km < 1e-9 ? { km: 0, at: best.at, through: true } : { ...best, through: false }
}

const townKey = (f: Feature): string => `${str(f.properties?.name) ?? ''}|${str(f.properties?.district) ?? ''}`

/** Town boundaries by town name and district (two towns share a name, in different districts). */
function townOutlines(data: NearData): Map<string, Feature> {
  const out = new Map<string, Feature>()
  for (const f of data.townAreas?.features ?? []) if (f.geometry) out.set(townKey(f), f)
  return out
}

function along(c: Corridor, fc: FeatureCollection, inScope?: (p: LngLat) => boolean): { f: Feature; h: { km: number; at: number } }[] {
  const out: { f: Feature; h: { km: number; at: number } }[] = []
  for (const f of fc.features) {
    const h = hitOf(c, f.geometry)
    if (!h || h.km > CORRIDOR_KM) continue
    if (inScope) {
      const p = f.geometry?.type === 'Point' ? { lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] } : f.geometry ? siteCenter(f.geometry) : null
      if (p && !inScope(p)) continue
    }
    out.push({ f, h })
  }
  return out.sort((a, b) => a.h.at - b.h.at)
}

const toHit = ({ f, h }: { f: Feature; h: { km: number; at: number } }, fallback: string | null, extra?: string): PathHit => ({
  name: str(f.properties?.name) ?? fallback, alongKm: round1(h.at), offKm: round1(h.km), pop: num(f.properties?.pop), extra,
})

/** The towns met by the path: by their boundary where they have one, by their centre point where they have none. */
function downstreamTowns(c: Corridor, data: NearData, inScope?: (p: LngLat) => boolean): PathHit[] {
  const outlines = townOutlines(data)
  const out: PathHit[] = []
  for (const f of data.places.features) {
    if (f.properties?.kind === 'village' || f.geometry?.type !== 'Point') continue
    const centre = { lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] }
    if (inScope && !inScope(centre)) continue
    const area = outlines.get(townKey(f))
    const useArea = area != null && checkBoundary(area.geometry).polys.length > 0
    let hit: { km: number; at: number; how: 'through' | 'near' | 'centre' } | null = null
    if (useArea) {
      const h = townHit(c, area!.geometry)
      if (h) hit = { km: h.km, at: h.at, how: h.through ? 'through' : 'near' }
    } else {
      const h = closest(c, centre.lng, centre.lat)
      if (h && h.km <= CORRIDOR_KM) hit = { ...h, how: 'centre' }
    }
    if (hit) out.push({ name: str(f.properties?.name) ?? 'Town', alongKm: round1(hit.at), offKm: round1(hit.km), pop: num(f.properties?.pop), how: hit.how })
  }
  return out.sort((a, b) => a.alongKm - b.alongKm)
}

/** What lies within CORRIDOR_KM of the traced path, in the order the water reaches it. `inScope` keeps to the open district. */
export function analyseDownstream(path: [number, number][], data: NearData, inScope?: (p: LngLat) => boolean): DownstreamResult {
  const c = corridorOf(path)
  const villages = along(c, { type: 'FeatureCollection', features: data.places.features.filter((f) => f.properties?.kind === 'village') }, inScope)
  return {
    corridorKm: CORRIDOR_KM,
    pathKm: round1(c.lengthKm),
    towns: downstreamTowns(c, data, inScope),
    villages: villages.map((p) => toHit(p, 'Village')),
    lakes: along(c, data.lakes, inScope).map((p) => toHit(p, null)),
    dams: along(c, data.dams, inScope).map((p) => toHit(p, 'Dam', str(p.f.properties?.river) ?? undefined)),
    protectedAreas: along(c, data.protectedAreas, inScope).map((p) => toHit(p, 'Protected area', str(p.f.properties?.category) ?? undefined)),
    sites: data.sites.map((s) => ({ key: s.key, label: s.label, partial: s.partial, items: along(c, s.fc, inScope).map((p) => toHit(p, null)) })),
  }
}

/** What lies inside the catchment (the land whose water reaches the point). `inCatchment` is the test for one place. */
export function analyseUpstream(
  inCatchment: (lng: number, lat: number) => boolean, data: NearData, area: { areaKm2: number; lowerBound: boolean }, inScope?: (p: LngLat) => boolean,
): UpstreamResult {
  const inside = (f: Feature): boolean => {
    if (!f.geometry) return false
    const p = f.geometry.type === 'Point' ? { lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] } : siteCenter(f.geometry)
    return p != null && inCatchment(p.lng, p.lat) && (!inScope || inScope(p))
  }
  const places = data.places.features.filter(inside)
  const villages = places.filter((f) => f.properties?.kind === 'village')
  const byPop = (a: Feature, b: Feature) => (num(b.properties?.pop) ?? -1) - (num(a.properties?.pop) ?? -1)
  const named = (f: Feature, fallback: string) => ({ name: str(f.properties?.name) ?? fallback, pop: num(f.properties?.pop) })
  return {
    areaKm2: area.areaKm2,
    lowerBound: area.lowerBound,
    towns: places.filter((f) => f.properties?.kind !== 'village').sort(byPop).map((f) => named(f, 'Town')),
    villageCount: villages.length,
    villagesLargest: villages.sort(byPop).slice(0, 5).map((f) => named(f, 'Village')),
    dams: data.dams.features.filter(inside).map((f) => ({ name: str(f.properties?.name) ?? 'Dam', river: str(f.properties?.river) ?? undefined })),
    sites: data.sites.map((s) => ({ key: s.key, label: s.label, partial: s.partial, items: s.fc.features.filter(inside).map((f) => str(f.properties?.name)) })),
  }
}
