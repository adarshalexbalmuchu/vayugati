/**
 * What the water of a region is made of, in practice: where streams bring water in and where they leave, what lies on the land that sends
 * its water in, which large dams stand in the region, on that land and along the way out, and which canals run in or into it. Read from the
 * flow grid (lib/hydro.ts `regionFlow`) and the layers the platform already holds. Pure: no React, no MapLibre, no DOM.
 *
 * A terrain-based estimate. It does not know how dams are run, where canals take water off or put it back, pumping or drains: it says
 * where the land slopes, and lists what is MAPPED on it. It is not a measure of how much water arrives or of pollution or flooding.
 */
import type { Feature, FeatureCollection, Geometry } from 'geojson'
import type { Crossing } from './hydro'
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
    out.push({ name: str(props.name) ?? 'Dam', river: str(props.river), where, year: num(props.year), storageMcm: num(props.storage_mcm), heightM: num(props.height_m), purpose: str(props.purpose), owner: str(props.owner) })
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
