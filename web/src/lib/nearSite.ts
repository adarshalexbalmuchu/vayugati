/**
 * "What is near this site?": what the platform's own layers hold around a clicked mine, plant or yard.
 * Pure: no React, no MapLibre, no DOM. Everything is straight-line distance on the layers' data, for mapped features only:
 * it is not an exposure, health or pollution assessment, and the panel says so.
 *
 * Distances are measured from the site's point (for an outline, the centre of its bounding box) to the nearest point of each
 * feature, on a flat plane around the site (good to well under 1% at 30 km: about 0.2% from latitude drift). A feature inside the circle at any point counts.
 */
import type { Feature, FeatureCollection, Geometry, Position } from 'geojson'
import { bboxOfRing, touches, type Pt } from './drawnShape'

export interface LngLat { lng: number; lat: number }

/** A set of site features from one layer, with what the panel must say about it. */
export interface NearSource {
  key: string
  label: string
  /** Mapped features are a partial list (volunteer maps, approximate-placement rules): the panel says "mapped", never a total. */
  partial: boolean
  fc: FeatureCollection
}

export interface NearData {
  places: FeatureCollection
  /** Rivers and streams by name (several files, each a FeatureCollection of lines). */
  rivers: FeatureCollection[]
  lakes: FeatureCollection
  dams: FeatureCollection
  protectedAreas: FeatureCollection
  blocks: FeatureCollection
  sites: NearSource[]
  /** Boundaries of the 205 towns that have one (townareas.geojson), joined to `places` by town name and district. Optional: without it every town is tested by its centre point. */
  townAreas?: FeatureCollection
}

export interface NearOptions {
  center: LngLat
  radiusKm: number
  /** Leave out the clicked site itself (same layer key and name) from the "other sites" lists. */
  self?: { key: string; name: string | null }
  /** With a district open, only features whose nearest point is inside it are used (the district rule: nothing outside is shown). */
  inScope?: (p: LngLat) => boolean
}

export interface NamedKm { name: string; km: number }
export interface PlaceHit { name: string; kind: string; km: number; pop: number | null }

export interface NearResult {
  radiusKm: number
  /** Towns and villages whose centre points lie in the circle, nearest first, each with its own Census 2011 figure. No total is made: a sum of
   *  whole places would read as the number of people near the site, which it is not. */
  people: {
    towns: PlaceHit[]
    villages: PlaceHit[]
    nearest: { name: string; kind: string; km: number } | null
  }
  rivers: NamedKm[]
  lakes: NamedKm[]
  dams: (NamedKm & { river?: string })[]
  protectedAreas: (NamedKm & { category?: string })[]
  sites: { key: string; label: string; partial: boolean; items: { name: string | null; km: number }[] }[]
  block: { name: string; district: string; gwClass?: string; gwStagePct?: number } | null
}

const R_LAT = 110.574 // km per degree of latitude near 23.5 N
const R_LNG_EQ = 111.32

export const RADII_KM = [2, 5, 10, 30] as const

interface Hit { km: number; at: LngLat }

/** Flat projection around the site: x east, y north, in km. */
function projector(c: LngLat): (p: Position) => [number, number] {
  const k = Math.cos((c.lat * Math.PI) / 180) * R_LNG_EQ
  return (p) => [(p[0] - c.lng) * k, (p[1] - c.lat) * R_LAT]
}

function unproject(c: LngLat, x: number, y: number): LngLat {
  const k = Math.cos((c.lat * Math.PI) / 180) * R_LNG_EQ
  return { lng: c.lng + x / k, lat: c.lat + y / R_LAT }
}

/** Closest point to the origin on the segment a-b (flat km), and its distance. */
function onSegment(a: [number, number], b: [number, number]): { d: number; x: number; y: number } {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const len2 = dx * dx + dy * dy
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(a[0] * dx + a[1] * dy) / len2))
  const x = a[0] + t * dx
  const y = a[1] + t * dy
  return { d: Math.hypot(x, y), x, y }
}

function ringInside(ring: [number, number][]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > 0 !== yj > 0 && 0 < ((xj - xi) * (0 - yi)) / (yj - yi) + xi) inside = !inside // eslint-disable-line no-mixed-operators
  }
  return inside
}

function nearestOnLine(line: [number, number][], best: { d: number; x: number; y: number }): void {
  for (let i = 1; i < line.length; i++) {
    const s = onSegment(line[i - 1], line[i])
    if (s.d < best.d) {
      best.d = s.d
      best.x = s.x
      best.y = s.y
    }
  }
}

/** Distance in km from `c` to the nearest point of a feature's geometry (0 when `c` is inside a polygon), and where that point is. */
export function nearestPoint(c: LngLat, g: Geometry | null | undefined): Hit | null {
  if (!g) return null
  const pr = projector(c)
  const best = { d: Infinity, x: 0, y: 0 }
  const polygon = (rings: Position[][]): boolean => {
    const flat = rings.map((r) => r.map(pr))
    if (flat.length && ringInside(flat[0]) && !flat.slice(1).some(ringInside)) {
      best.d = 0
      best.x = 0
      best.y = 0
      return true
    }
    for (const r of flat) nearestOnLine(r, best)
    return false
  }
  switch (g.type) {
    case 'Point': {
      const [x, y] = pr(g.coordinates)
      best.d = Math.hypot(x, y)
      best.x = x
      best.y = y
      break
    }
    case 'MultiPoint':
      for (const p of g.coordinates) {
        const [x, y] = pr(p)
        const d = Math.hypot(x, y)
        if (d < best.d) Object.assign(best, { d, x, y })
      }
      break
    case 'LineString':
      nearestOnLine(g.coordinates.map(pr), best)
      break
    case 'MultiLineString':
      for (const l of g.coordinates) nearestOnLine(l.map(pr), best)
      break
    case 'Polygon':
      polygon(g.coordinates)
      break
    case 'MultiPolygon':
      for (const p of g.coordinates) if (polygon(p)) break
      break
    default:
      return null
  }
  return Number.isFinite(best.d) ? { km: best.d, at: unproject(c, best.x, best.y) } : null
}

/** A cheap box test before the exact distance: skip a feature whose box is farther than `r` km from the site. */
function farByBox(c: LngLat, g: Geometry, r: number): boolean {
  if (g.type === 'Point') return false
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  const walk = (a: unknown): void => {
    if (typeof (a as Position)[0] === 'number') {
      const p = a as Position
      if (p[0] < minX) minX = p[0]
      if (p[0] > maxX) maxX = p[0]
      if (p[1] < minY) minY = p[1]
      if (p[1] > maxY) maxY = p[1]
    } else for (const x of a as unknown[]) walk(x)
  }
  walk((g as { coordinates: unknown }).coordinates)
  const k = Math.cos((c.lat * Math.PI) / 180) * R_LNG_EQ
  const dx = Math.max(minX - c.lng, 0, c.lng - maxX) * k
  const dy = Math.max(minY - c.lat, 0, c.lat - maxY) * R_LAT
  return Math.hypot(dx, dy) > r
}

/** Every feature of `fc` within `r` km, nearest first, with its distance. `inScope` is tested on the nearest point. */
function within(fc: FeatureCollection, o: NearOptions, r = o.radiusKm): { f: Feature; km: number }[] {
  const out: { f: Feature; km: number }[] = []
  for (const f of fc.features) {
    if (!f.geometry || farByBox(o.center, f.geometry, r)) continue
    const h = nearestPoint(o.center, f.geometry)
    if (!h || h.km > r) continue
    if (o.inScope && !o.inScope(h.at)) continue
    out.push({ f, km: h.km })
  }
  return out.sort((a, b) => a.km - b.km)
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)
const round1 = (km: number) => Math.round(km * 10) / 10

/** One entry per name (the nearest part of each river), nearest first. */
function byName(hits: { f: Feature; km: number }[]): NamedKm[] {
  const seen = new Map<string, number>()
  for (const { f, km } of hits) {
    const n = str(f.properties?.name)
    if (n && (!seen.has(n) || km < (seen.get(n) as number))) seen.set(n, km)
  }
  return [...seen].map(([name, km]) => ({ name, km: round1(km) })).sort((a, b) => a.km - b.km)
}

export function analyse(data: NearData, o: NearOptions): NearResult {
  const places = within(data.places, o)
  const villages = places.filter((p) => p.f.properties?.kind === 'village')
  const towns = places.filter((p) => p.f.properties?.kind !== 'village')
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
  // the nearest settlement, even beyond the circle (so a lonely site still gets one), within 30 km
  const nearAny = places[0] ?? within(data.places, o, 30)[0]
  const rivers = byName(data.rivers.flatMap((fc) => within(fc, o)))
  const lakes = byName(within(data.lakes, o))
  const dams = within(data.dams, o).map(({ f, km }) => ({ name: str(f.properties?.name) ?? 'Dam', km: round1(km), river: str(f.properties?.river) ?? undefined }))
  const protectedAreas = within(data.protectedAreas, o).map(({ f, km }) => ({ name: str(f.properties?.name) ?? 'Protected area', km: round1(km), category: str(f.properties?.category) ?? undefined }))
  const sites = data.sites.map((s) => {
    const isSelf = (f: Feature) => o.self != null && o.self.key === s.key && o.self.name != null && str(f.properties?.name) === o.self.name
    const hits = within(s.fc, o).filter(({ f }) => !isSelf(f))
    return { key: s.key, label: s.label, partial: s.partial, items: hits.map(({ f, km }) => ({ name: str(f.properties?.name), km: round1(km) })) }
  })
  const blockHit = data.blocks.features.find((b) => b.geometry && !farByBox(o.center, b.geometry, 0) && nearestPoint(o.center, b.geometry)?.km === 0)
  const bp = blockHit?.properties ?? null
  return {
    radiusKm: o.radiusKm,
    people: {
      towns: towns.map((t) => ({ name: str(t.f.properties?.name) ?? 'Town', kind: String(t.f.properties?.kind ?? 'town'), km: round1(t.km), pop: num(t.f.properties?.pop) })),
      villages: villages.map((v) => ({ name: str(v.f.properties?.name) ?? 'Village', kind: 'village', km: round1(v.km), pop: num(v.f.properties?.pop) })),
      nearest: nearAny ? { name: str(nearAny.f.properties?.name) ?? 'Settlement', kind: String(nearAny.f.properties?.kind ?? ''), km: round1(nearAny.km) } : null,
    },
    rivers,
    lakes,
    dams,
    protectedAreas,
    sites,
    block: bp ? { name: String(bp.name), district: String(bp.district ?? ''), gwClass: str(bp.gw_class) ?? undefined, gwStagePct: num(bp.gw_stage_pct) ?? undefined } : null,
  }
}

/** What lies in a drawn box or free shape. No distances: the question is only what is inside. */
export interface ShapeResult {
  /** largest first by their own Census 2011 count */
  towns: { name: string; pop: number | null }[]
  villages: { name: string; pop: number | null }[]
  rivers: string[]
  lakes: string[]
  dams: { name: string; river?: string }[]
  protectedAreas: { name: string; category?: string }[]
  sites: { key: string; label: string; names: (string | null)[] }[]
  /** every block with some ground inside the shape */
  blocks: { name: string; district: string; gwClass?: string }[]
}

export function inShape(data: NearData, ring: Pt[]): ShapeResult {
  const box = bboxOfRing(ring)
  const inside = (fc: FeatureCollection) => fc.features.filter((f) => touches(ring, f.geometry, box))
  const names = (fcs: FeatureCollection[]) => [...new Set(fcs.flatMap(inside).map((f) => str(f.properties?.name)).filter((n): n is string => n != null))].sort()
  const pop = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
  const settlements = inside(data.places)
  const list = (village: boolean) => settlements
    .filter((f) => (f.properties?.kind === 'village') === village)
    .map((f) => ({ name: str(f.properties?.name) ?? (village ? 'Village' : 'Town'), pop: pop(f.properties?.pop) }))
    .sort((a, b) => (b.pop ?? -1) - (a.pop ?? -1))
  return {
    towns: list(false),
    villages: list(true),
    rivers: names(data.rivers),
    lakes: names([data.lakes]),
    dams: inside(data.dams).map((f) => ({ name: str(f.properties?.name) ?? 'Dam', river: str(f.properties?.river) ?? undefined })),
    protectedAreas: inside(data.protectedAreas).map((f) => ({ name: str(f.properties?.name) ?? 'Protected area', category: str(f.properties?.category) ?? undefined })),
    sites: data.sites.map((s) => ({ key: s.key, label: s.label, names: inside(s.fc).map((f) => str(f.properties?.name)) })),
    blocks: inside(data.blocks).map((f) => ({ name: String(f.properties?.name), district: String(f.properties?.district ?? ''), gwClass: str(f.properties?.gw_class) ?? undefined })),
  }
}

/** The centre of a feature for the analysis: the point itself, or the middle of an outline's bounding box. */
export function siteCenter(g: Geometry): LngLat | null {
  if (g.type === 'Point') return { lng: g.coordinates[0], lat: g.coordinates[1] }
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  const walk = (a: unknown): void => {
    if (typeof (a as Position)[0] === 'number') {
      const p = a as Position
      minX = Math.min(minX, p[0])
      maxX = Math.max(maxX, p[0])
      minY = Math.min(minY, p[1])
      maxY = Math.max(maxY, p[1])
    } else for (const x of a as unknown[]) walk(x)
  }
  if (!('coordinates' in g)) return null
  walk(g.coordinates)
  return Number.isFinite(minX) ? { lng: (minX + maxX) / 2, lat: (minY + maxY) / 2 } : null
}
