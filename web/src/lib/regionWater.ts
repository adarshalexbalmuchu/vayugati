/**
 * What the water of a region is made of, in practice: where streams bring water in and where they leave, what lies on the land that sends
 * its water in, which large dams stand in the region, on that land and along the way out, and which canals run in or into it. Read from the
 * flow grid (lib/hydro.ts `regionFlow`) and the layers the platform already holds. Pure: no React, no MapLibre, no DOM.
 *
 * A terrain-based estimate. It does not know how dams are run, where canals take water off or put it back, pumping or drains: it says
 * where the land slopes, and lists what is MAPPED on it. It is not a measure of how much water arrives or of pollution or flooding.
 */
import type { Feature, FeatureCollection, Geometry } from 'geojson'
import { accKm2, cellOf, lngLatOf, snapToStream, upstreamOf, type Crossing, type HydroGrid } from './hydro'
import { siteCenter } from './nearSite'

export interface NamedCrossing extends Crossing {
  /** the India-WRIS major river at the crossing (within 400 m), or null for a stream that is not one of them */
  river: string | null
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/** Names for crossings from a function that finds the river at a point. Several crossings of one river are kept, largest first. */
export function nameCrossings(list: Crossing[], riverAt: (lng: number, lat: number) => string | null): NamedCrossing[] {
  return list.map((x) => ({ ...x, river: riverAt(x.lng, x.lat) }))
}

export interface CrossingGroup {
  /** the river's name, or null for the streams that are not one of the major rivers (all together) */
  river: string | null
  /** how many times it crosses the border (a river can wind in and out), or how many streams for the null group */
  count: number
  /** the largest land area drained at any one crossing, km2 */
  maxKm2: number
}

/** Crossings one row per major river (a river that winds across the border is one row, with the number of crossings), then the rest as one row. Largest first. */
export function groupCrossings(list: NamedCrossing[]): CrossingGroup[] {
  const by = new Map<string, CrossingGroup>()
  const rest: CrossingGroup = { river: null, count: 0, maxKm2: 0 }
  for (const x of list) {
    if (x.river == null) { rest.count += 1; rest.maxKm2 = Math.max(rest.maxKm2, x.areaKm2); continue }
    const g = by.get(x.river) ?? { river: x.river, count: 0, maxKm2: 0 }
    g.count += 1
    g.maxKm2 = Math.max(g.maxKm2, x.areaKm2)
    by.set(x.river, g)
  }
  const out = [...by.values()].sort((a, b) => b.maxKm2 - a.maxKm2)
  if (rest.count) out.push(rest)
  return out
}

/** The largest crossing of each major river, largest first, and then the largest streams that are not named rivers: at most `n` in all. */
export function distinctRivers(list: NamedCrossing[], n: number): NamedCrossing[] {
  const seen = new Set<string>()
  const out: NamedCrossing[] = []
  for (const x of [...list].sort((a, b) => b.areaKm2 - a.areaKm2)) {
    if (x.river != null) { if (seen.has(x.river)) continue; seen.add(x.river) }
    out.push(x)
    if (out.length >= n) break
  }
  return out
}

export type Where = 'inside' | 'upstream'

export interface DamHit {
  lng: number
  lat: number
  name: string
  river: string | null
  where: Where
  year: number | null
  storageMcm: number | null
  heightM: number | null
  purpose: string | null
  owner: string | null
}

const pointOf = (g: Geometry | null | undefined): { lng: number; lat: number } | null =>
  !g ? null : g.type === 'Point' ? { lng: g.coordinates[0], lat: g.coordinates[1] } : siteCenter(g)

/** Large dams (National Register of Large Dams) standing in the region or on the land that sends its water in. Figures as published. */
export function damsFor(dams: FeatureCollection, inRegion: (lng: number, lat: number) => boolean, inInflow: (lng: number, lat: number) => boolean): DamHit[] {
  const out: DamHit[] = []
  for (const f of dams.features) {
    const p = pointOf(f.geometry)
    if (!p) continue
    const where: Where | null = inRegion(p.lng, p.lat) ? 'inside' : inInflow(p.lng, p.lat) ? 'upstream' : null
    if (!where) continue
    const props = f.properties ?? {}
    out.push({ lng: p.lng, lat: p.lat, name: str(props.name) ?? 'Dam', river: str(props.river), where, year: num(props.year), storageMcm: num(props.storage_mcm), heightM: num(props.height_m), purpose: str(props.purpose), owner: str(props.owner) })
  }
  return out.sort((a, b) => (a.where === b.where ? (b.storageMcm ?? -1) - (a.storageMcm ?? -1) : a.where === 'inside' ? -1 : 1))
}

/** The large dam nearest a point within `maxKm`, or null: used to say a followed stream ends at a reservoir (the model does not route water through a dam). */
export function nearestDam(dams: FeatureCollection, lng: number, lat: number, maxKm: number): string | null {
  let best: { name: string; km: number } | null = null
  for (const f of dams.features) {
    const p = pointOf(f.geometry)
    if (!p) continue
    const dy = (p.lat - lat) * 110.57
    const dx = (p.lng - lng) * 111.32 * Math.cos((lat * Math.PI) / 180)
    const km = Math.hypot(dx, dy)
    if (km <= maxKm && (!best || km < best.km)) best = { name: str(f.properties?.name) ?? 'a dam', km }
  }
  return best?.name ?? null
}

export interface CanalHit {
  name: string
  kind: string
  project: string
  where: Where
}

/** Canals (India-WRIS) with a vertex in the region or on the land that sends its water in, once each by name, project and kind. */
export function canalsFor(canals: FeatureCollection, inRegion: (lng: number, lat: number) => boolean, inInflow: (lng: number, lat: number) => boolean): CanalHit[] {
  const seen = new Map<string, CanalHit>()
  const KIND_ORDER = ['Main canal', 'Branch canal', 'Distributary', 'Minor', 'Sub-minor', 'Sub-sub-minor', 'Power channel', 'Feeder', 'Approach channel', 'Pipe', 'Other', '']
  for (const f of canals.features) {
    const g = f.geometry as Geometry | null
    if (!g) continue
    const lines: number[][][] = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []
    let where: Where | null = null
    for (const line of lines) {
      for (const [x, y] of line) {
        if (inRegion(x, y)) { where = 'inside'; break }
        if (!where && inInflow(x, y)) where = 'upstream'
      }
      if (where === 'inside') break
    }
    if (!where) continue
    const props = f.properties ?? {}
    const hit: CanalHit = { name: str(props.name) ?? 'Unnamed canal', kind: str(props.kind) ?? '', project: str(props.project) ?? '', where }
    const key = `${hit.name}|${hit.project}|${hit.kind}`
    const old = seen.get(key)
    if (!old || (old.where === 'upstream' && where === 'inside')) seen.set(key, hit)
  }
  return [...seen.values()].sort((a, b) => (a.where === b.where ? KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.name.localeCompare(b.name) : a.where === 'inside' ? -1 : 1))
}

export type { Feature }


// ---- what the area touches: river basins and ground water blocks ----------------------------------------------------------

type Ring = number[][]
interface Prepared { f: Feature; polys: { ring: Ring; holes: Ring[]; box: [number, number, number, number] }[] }

function prepare(fc: FeatureCollection): Prepared[] {
  return fc.features.map((f) => {
    const g = f.geometry
    const polys = !g ? [] : g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []
    return {
      f,
      polys: polys.map((p) => {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
        for (const [x, y] of p[0]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
        return { ring: p[0], holes: p.slice(1), box: [x0, y0, x1, y1] as [number, number, number, number] }
      }),
    }
  })
}

const inRing = (ring: Ring, lng: number, lat: number) => {
  let inside = false
  for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) {
    const [xi, yi] = ring[a]
    const [xj, yj] = ring[b]
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** For each polygon of a collection, how many of the sample points it contains (only those with at least one). */
export function featureHits(samples: [number, number][], fc: FeatureCollection): { f: Feature; hits: number }[] {
  const out: { f: Feature; hits: number }[] = []
  for (const { f, polys } of prepare(fc)) {
    let hits = 0
    for (const [x, y] of samples) {
      for (const p of polys) {
        if (x < p.box[0] || x > p.box[2] || y < p.box[1] || y > p.box[3]) continue
        if (inRing(p.ring, x, y) && !p.holes.some((h) => inRing(h, x, y))) { hits++; break }
      }
    }
    if (hits > 0) out.push({ f, hits })
  }
  return out
}

/** Area of a polygon feature in km2 (flat approximation, fine at this scale), holes taken off. */
export function polygonKm2(f: Feature): number {
  const g = f.geometry
  const polys = !g ? [] : g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []
  const ring = (r: Ring) => {
    const lat0 = r.length ? r[0][1] : 0
    const kx = 111.32 * Math.cos((lat0 * Math.PI) / 180)
    const ky = 110.57
    let sum = 0
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) sum += (r[j][0] * kx) * (r[i][1] * ky) - (r[i][0] * kx) * (r[j][1] * ky)
    return Math.abs(sum) / 2
  }
  return polys.reduce((t, p) => t + ring(p[0]) - p.slice(1).reduce((u, h) => u + ring(h), 0), 0)
}

/** Area one sample point stands for, km2 (the samples are every 8th cell in each direction of a 90 m grid). */
export const SAMPLE_KM2 = 0.53

/**
 * The polygons a sampled area really lies in: those with at least `minShare` of the area's samples, or whose own area has at least `minInside` of
 * it inside the sampled area. A sliver where two outlines from different sources disagree by a kilometre does not count as lying in a block.
 */
export function featuresIn(samples: [number, number][], fc: FeatureCollection, o: { minShare: number; minInside: number }): Feature[] {
  const total = samples.length
  return featureHits(samples, fc).filter(({ f, hits }) => hits / total >= o.minShare || (hits * SAMPLE_KM2) / Math.max(polygonKm2(f), 1) >= o.minInside).map((x) => x.f)
}

export interface BlockStatus { name: string; district: string; gwClass: string; stagePct: number | null }

/** The ground water blocks (CGWB 2025 ratings as published) that the sampled land touches, ratings and all. */
export function blockStatuses(samples: [number, number][], blocks: FeatureCollection): BlockStatus[] {
  return featuresIn(samples, blocks, { minShare: 0.15, minInside: 0.15 }).map((f) => {
    const p = f.properties ?? {}
    const stage = p.gw_stage_pct === '' || p.gw_stage_pct == null ? NaN : Number(p.gw_stage_pct)
    return { name: str(p.name) ?? 'Block', district: str(p.district) ?? '', gwClass: (str(p.gw_class) ?? 'Not assessed').replace('Over Exploited', 'Over-exploited'), stagePct: Number.isFinite(stage) ? stage : null }
  })
}

/** Sub-basin (and its basin) names that the sampled land touches, as the India-WRIS map names them. */
export function basinNames(samples: [number, number][], basins: FeatureCollection): string[] {
  const seen = new Set<string>()
  for (const f of featuresIn(samples, basins, { minShare: 0.02, minInside: 1 })) {
    const p = f.properties ?? {}
    const sub = str(p.sub_basin)
    const b = str(p.basin)
    seen.add(sub && b ? `${sub} sub-basin, ${b} basin` : sub ? `${sub} sub-basin` : b ? `${b} basin` : '')
  }
  seen.delete('')
  return [...seen]
}


// ---- each dam's own catchment ------------------------------------------------------------------------------------------------

/** A big stream (at least `minKm2`) that ends in a hole with no outlet within `radiusCells` of a cell: a reservoir the model could not route through. */
function bigSinkNear(g: HydroGrid, r: number, c: number, radiusCells: number, minKm2: number): boolean {
  const { nrow, ncol } = g.meta
  for (let y = Math.max(0, r - radiusCells); y <= Math.min(nrow - 1, r + radiusCells); y++) {
    for (let x = Math.max(0, c - radiusCells); x <= Math.min(ncol - 1, c + radiusCells); x++) {
      if (g.dir[y * ncol + x] === 0 && accKm2(g, y, x) >= minKm2) return true
    }
  }
  return false
}

const plain = (t: string) => t.toLowerCase().replace(/[^a-z]/g, '')

/**
 * The land that drains to a dam, from the flow grid: the dam's point is moved to the stream beside it (up to about 1 km), and kept only when
 * that stream is the major river the dam is registered on (or, for a dam with no river named, any major river). A dam point that fell on a
 * tributary would otherwise get a wrong, much smaller catchment. Null when it cannot be placed that way. The model does not know how the dam is run.
 */
export function damCatchment(g: HydroGrid, dam: { lng: number; lat: number; river: string | null }, riverAt: (lng: number, lat: number) => string | null): { areaKm2: number; lowerBound: boolean } | null {
  const c = cellOf(g, dam.lng, dam.lat)
  if (!c) return null
  const s = snapToStream(g, c.r, c.c, 12)
  if (accKm2(g, s.r, s.c) < 10) return null
  // next to a reservoir the model cannot cross, the grid around the dam is not reliable (the Panchet reservoir on the Damodar)
  if (bigSinkNear(g, s.r, s.c, 240, 1000)) return null
  const p = lngLatOf(g, s.r, s.c)
  const near = riverAt(p[0], p[1])
  if (!near) return null
  if (dam.river && !plain(dam.river).includes(plain(near)) && !plain(near).includes(plain(dam.river))) return null
  const up = upstreamOf(g, s.r, s.c)
  return { areaKm2: up.areaKm2, lowerBound: up.touchesEdge || up.truncated }
}


// ---- words shared by the card and the report -----------------------------------------------------------------------------------

export const fmtKm2 = (n: number) => (n >= 100 ? Math.round(n).toLocaleString('en-IN') : n >= 10 ? n.toFixed(0) : n.toFixed(1))

/** "4 major rivers (A, B, C, D) and 47 smaller streams" */
export function crossingSentence(g: CrossingGroup[]): string {
  const n = g.filter((x) => x.river != null).map((x) => x.river as string)
  const small = g.find((x) => x.river == null)?.count ?? 0
  return [
    n.length ? `${n.length === 1 ? 'the' : n.length} major ${n.length === 1 ? 'river' : 'rivers'} (${n.slice(0, 4).join(', ')}${n.length > 4 ? ` and ${n.length - 4} more` : ''})` : null,
    small ? `${small} smaller ${small === 1 ? 'stream' : 'streams'}` : null,
  ].filter(Boolean).join(' and ')
}

/** The sentence at the top of the card and the report: what brings water in, how much land that is, and what takes it out. */
export function regionGist(name: string, inflowKm2: number, lowerBound: boolean, entries: NamedCrossing[], exits: NamedCrossing[]): string {
  const inG = groupCrossings(entries)
  const outG = groupCrossings(exits)
  return (inG.length
    ? `${name} gets surface water from ${lowerBound ? 'at least ' : 'about '}${fmtKm2(inflowKm2)} km² of land outside it, brought in by ${crossingSentence(inG)}.`
    : `In the model no stream of any size enters ${name} from outside: the water that reaches it falls on it.`)
    + (outG.length ? ` Water leaves it by ${crossingSentence(outG)}.` : '')
}

/** What the ratings of the blocks an area touches add up to, as counts of blocks (the ratings are CGWB's). */
export function blockCounts(list: BlockStatus[]): { cls: string; n: number }[] {
  const order = ['Over-exploited', 'Critical', 'Semi-critical', 'Safe', 'Saline', 'Not assessed']
  const by = new Map<string, number>()
  for (const b of list) by.set(b.gwClass, (by.get(b.gwClass) ?? 0) + 1)
  return [...by.entries()].map(([cls, n]) => ({ cls, n })).sort((a, b) => (order.indexOf(a.cls) < 0 ? 99 : order.indexOf(a.cls)) - (order.indexOf(b.cls) < 0 ? 99 : order.indexOf(b.cls)))
}
