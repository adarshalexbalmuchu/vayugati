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
import { townBoundaryIndex, townCorridorHit, townKey, type TownRelation } from './townCorridor'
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
  townRelation?: TownRelation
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

const BUCKET_DEG = 0.01 // about 1.1 km: a feature within CORRIDOR_KM of a path point is in the same or a neighbouring bucket

interface PathPt { p: [number, number]; at: number }
interface Corridor {
  pts: PathPt[]
  box: [number, number, number, number]
  lengthKm: number
  buckets: Map<string, PathPt[]>
}

const bucketKey = (bx: number, by: number) => `${bx},${by}`

function corridorOf(path: [number, number][]): Corridor {
  const pts = thin(path, 0.25)
  const xs = pts.map((q) => q.p[0])
  const ys = pts.map((q) => q.p[1])
  const padLat = CORRIDOR_KM / R_LAT
  const padLng = CORRIDOR_KM / (Math.cos((Math.min(...ys) * Math.PI) / 180) * R_LNG_EQ)
  const buckets = new Map<string, PathPt[]>()
  for (const q of pts) {
    const key = bucketKey(Math.floor(q.p[0] / BUCKET_DEG), Math.floor(q.p[1] / BUCKET_DEG))
    const list = buckets.get(key)
    if (list) list.push(q)
    else buckets.set(key, [q])
  }
  return {
    pts, buckets,
    box: [Math.min(...xs) - padLng, Math.min(...ys) - padLat, Math.max(...xs) + padLng, Math.max(...ys) + padLat],
    lengthKm: pts.length ? pts[pts.length - 1].at : 0,
  }
}

/** The closest path point to (lng, lat) when it is within about CORRIDOR_KM: its distance (km) and how far along the path it is. */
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
      for (const q of list) {
        const d = Math.hypot((q.p[0] - lng) * k, (q.p[1] - lat) * R_LAT)
        if (d < best) {
          best = d
          at = q.at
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

/** What lies within CORRIDOR_KM of the traced path, in the order the water reaches it. `inScope` keeps to the open district. */
export function analyseDownstream(path: [number, number][], data: NearData, inScope?: (p: LngLat) => boolean): DownstreamResult {
  const c = corridorOf(path)
  const places = along(c, { ...data.places, features: data.places.features.filter(f => f.properties?.kind === 'village') }, inScope)
  const outlines = townBoundaryIndex(data.townAreas)
  const seen = new Set<string>()
  const towns: PathHit[] = []
  for (const f of data.places.features) {
    if (f.properties?.kind === 'village' || f.geometry?.type !== 'Point') continue
    const p = { lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] }
    if (inScope && !inScope(p)) continue // retain existing district scope rule
    const key = townKey(f)
    if (seen.has(key)) continue
    seen.add(key)
    const h = townCorridorHit(path, f, outlines.get(key) ?? [], CORRIDOR_KM)
    if (h) towns.push({ ...toHit({ f, h }, 'Town'), townRelation: h.relation })
  }
  towns.sort((a,b) => a.alongKm-b.alongKm)
  return {
    corridorKm: CORRIDOR_KM,
    pathKm: round1(c.lengthKm),
    towns,
    villages: places.filter((p) => p.f.properties?.kind === 'village').map((p) => toHit(p, 'Village')),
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
