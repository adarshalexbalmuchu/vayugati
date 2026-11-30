/**
 * The geography pages' data (city-packs/jharkhand/geography.json, built by ingest/scripts/jharkhand/geography.py) and the small amount of
 * logic over it. Pure: no React.
 */
import type { LearnSubject } from './learnBus'

export interface River {
  slug: string
  name: string
  label: string
  basin: string | null
  sub_basin: string | null
  /** districts the mapped line runs in or along */
  districts: string[]
  note?: string
  /** slugs of large dams the register places on this river */
  dams: string[]
  quotes: number[]
}
export interface Dam {
  slug: string
  name: string
  district: string | null
  lon: number
  lat: number
  basin: string | null
  /** the register's own river name, which most records leave out */
  river: string | null
  river_slug: string | null
  year: number | null
  height_m: number | null
  storage_mcm: number | null
  purpose: string | null
  owner: string | null
  register_no: string | null
  quotes: number[]
}
export interface BlockWater {
  block: string
  category: string | null
  stage_pct: number | null
}
export interface Protected {
  name: string
  category: string | null
  year: number | null
  notified_km2: number | null
  tiger_reserve: boolean | null
}
export interface District {
  slug: string
  name: string
  rivers: string[]
  dams: string[]
  canals: { project: string; kinds: string[] }[]
  ground_water: BlockWater[]
  protected: Protected[]
  quotes: number[]
}
export interface Basin {
  slug: string
  name: string
  sub_basins: string[]
  rivers: string[]
  dams: string[]
}
export interface Quote {
  id: number
  /** the Jharkhand district whose website says it; absent for other sources */
  district?: string
  /** who says it, when it is not a Jharkhand district website */
  source?: string
  quote: string
  url: string
  /** the page's own "last updated" date, as it prints it */
  updated: string | null
  /** the date printed on a document */
  dated?: string
  note?: string
}
export interface Geography {
  built: string
  sources: Record<'rivers' | 'dams' | 'canals' | 'ground_water' | 'protected' | 'quotes', string>
  rivers: River[]
  dams: Dam[]
  districts: District[]
  basins: Basin[]
  quotes: Quote[]
}

/** CGWB's categories, best to worst, with the colours the map layer uses. */
export const GROUND_WATER = [
  { category: 'Safe', color: '#7CC576' },
  { category: 'Semi-Critical', color: '#F2D45C' },
  { category: 'Critical', color: '#F29B4B' },
  { category: 'Over Exploited', color: '#D9534F' },
] as const

export const groundWaterColor = (category: string | null) =>
  GROUND_WATER.find((g) => g.category.toLowerCase() === (category ?? '').toLowerCase())?.color ?? '#BDBDBD' // not assessed, as on the map

/** Blocks ordered worst category first, then by name: the ones to look at come first. */
export function byConcern(blocks: BlockWater[]): BlockWater[] {
  const rank = (b: BlockWater) => GROUND_WATER.findIndex((g) => g.category.toLowerCase() === (b.category ?? '').toLowerCase())
  return [...blocks].sort((a, b) => rank(b) - rank(a) || a.block.localeCompare(b.block))
}

export const quotesFor = (g: Geography, ids: number[]): Quote[] => ids.map((id) => g.quotes.find((q) => q.id === id)).filter((q): q is Quote => q != null)

export interface Found { kind: 'district' | 'river' | 'dam' | 'basin'; slug: string; label: string }

const slugOf = (name: unknown) => (typeof name === 'string' ? name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') : '')

/**
 * What a thing picked on the map is, for "Learn more": a dam, a river, or (for a block's ground water) its district. Two rivers are named
 * Karo, so that name alone cannot pick between them.
 */
export function subjectFor(layerId: string, name: unknown, district?: string | null): LearnSubject | null {
  if (layerId === 'ctx-blocks-fill' || layerId === 'ctx-groundwater-fill') return slugOf(district) ? { kind: 'district', slug: slugOf(district) } : null
  const slug = slugOf(name)
  if (!slug) return null
  if (layerId === 'ctx-dams') return { kind: 'dam', slug }
  if (layerId === 'ctx-majorrivers-line' && slug !== 'karo') return { kind: 'river', slug }
  if (layerId === 'ctx-districts-fill') return { kind: 'district', slug }
  return null
}

export interface Shapes { districts: GeoJSON.FeatureCollection; rivers: GeoJSON.FeatureCollection; basins: GeoJSON.FeatureCollection }
export type Bounds = [[number, number], [number, number]]

function points(coords: unknown): [number, number][] {
  const c = coords as unknown[]
  if (typeof c?.[0] === 'number') return [c as [number, number]]
  return (c ?? []).flatMap(points)
}
const geometryPoints = (f: GeoJSON.Feature) => points((f.geometry as { coordinates?: unknown }).coordinates)

function boundsOf(all: [number, number][]): Bounds | null {
  if (all.length === 0) return null
  const lons = all.map((p) => p[0])
  const lats = all.map((p) => p[1])
  return [[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]]
}

/** The line or lines of one river page. Of two rivers with one name, the line lying most within the page's first district. */
export function riverLines(river: Pick<River, 'name' | 'districts'>, shapes: Shapes): GeoJSON.Feature[] {
  const named = shapes.rivers.features.filter((f) => f.properties?.name === river.name)
  if (named.length < 2) return named
  const home = shapes.districts.features.find((f) => f.properties?.name === river.districts[0])
  const box = home && boundsOf(geometryPoints(home))
  if (!box) return named
  const inside = (f: GeoJSON.Feature) => geometryPoints(f).filter(([x, y]) => x >= box[0][0] && x <= box[1][0] && y >= box[0][1] && y <= box[1][1]).length
  return [named.reduce((best, f) => (inside(f) > inside(best) ? f : best))]
}

/** What to draw on the map for a subject, and the box to show: the thing itself, with the large dams that belong to it. */
export function highlightFor(subject: LearnSubject, g: Geography, shapes: Shapes): { data: GeoJSON.FeatureCollection; bounds: Bounds | null } {
  const part = (f: GeoJSON.Feature, name: 'area' | 'line'): GeoJSON.Feature => ({ type: 'Feature', geometry: f.geometry, properties: { part: name } })
  const dam = (d: Dam): GeoJSON.Feature => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [d.lon, d.lat] }, properties: { part: 'dam', slug: d.slug, name: d.name } })
  const dams = (slugs: string[]) => g.dams.filter((d) => slugs.includes(d.slug)).map(dam)
  let main: GeoJSON.Feature[] = []
  let extra: GeoJSON.Feature[] = []
  if (subject.kind === 'river') {
    const r = g.rivers.find((x) => x.slug === subject.slug)
    if (r) {
      main = riverLines(r, shapes).map((f) => part(f, 'line'))
      extra = dams(r.dams)
    }
  } else if (subject.kind === 'dam') {
    const d = g.dams.find((x) => x.slug === subject.slug)
    if (d) {
      main = [dam(d)]
      const r = g.rivers.find((x) => x.slug === d.river_slug)
      extra = r ? riverLines(r, shapes).map((f) => part(f, 'line')) : []
    }
  } else if (subject.kind === 'district') {
    const d = g.districts.find((x) => x.slug === subject.slug)
    if (d) {
      main = shapes.districts.features.filter((f) => f.properties?.name === d.name).map((f) => part(f, 'area'))
      extra = [...d.rivers.flatMap((s) => g.rivers.filter((r) => r.slug === s).flatMap((r) => riverLines(r, shapes).map((f) => part(f, 'line')))), ...dams(d.dams)]
    }
  } else {
    const b = g.basins.find((x) => x.slug === subject.slug)
    if (b) {
      main = shapes.basins.features.filter((f) => f.properties?.basin === b.name).map((f) => part(f, 'area'))
      extra = dams(b.dams)
    }
  }
  // the view frames the subject itself: a river's whole line, not the dam on it; a district, not the rivers running past it
  return { data: { type: 'FeatureCollection', features: [...main, ...extra] }, bounds: boundsOf(main.flatMap(geometryPoints)) }
}

/** The official bands for a block's stage of extraction (Ground Water Resource Estimation Committee, 2015, used by CGWB). */
export const GROUND_WATER_BANDS = [
  { category: 'Safe', range: 'up to 70%', from: 0, to: 70 },
  { category: 'Semi-Critical', range: 'over 70% up to 90%', from: 70, to: 90 },
  { category: 'Critical', range: 'over 90% up to 100%', from: 90, to: 100 },
  { category: 'Over Exploited', range: 'over 100%', from: 100, to: Infinity },
] as const

/** Names matching what is typed: those that start with it first. */
export function search(g: Geography, text: string, limit = 12): Found[] {
  const t = text.trim().toLowerCase()
  if (!t) return []
  const all: Found[] = [
    ...g.districts.map((d): Found => ({ kind: 'district', slug: d.slug, label: d.name })),
    ...g.rivers.map((r): Found => ({ kind: 'river', slug: r.slug, label: r.label })),
    ...g.dams.map((d): Found => ({ kind: 'dam', slug: d.slug, label: d.name })),
    ...g.basins.filter((b) => b.rivers.length > 0).map((b): Found => ({ kind: 'basin', slug: b.slug, label: b.name })),
  ]
  const starts = (f: Found) => (f.label.toLowerCase().startsWith(t) ? 0 : 1)
  return all.filter((f) => f.label.toLowerCase().includes(t)).sort((a, b) => starts(a) - starts(b) || a.label.localeCompare(b.label)).slice(0, limit)
}

let cache: Promise<Geography> | null = null
export function loadGeography(base = '/city-packs/jharkhand'): Promise<Geography> {
  cache ??= fetch(`${base}/geography.json`).then((r) => {
    if (!r.ok) throw new Error(`geography.json: ${r.status}`)
    return r.json() as Promise<Geography>
  })
  cache.catch(() => { cache = null })
  return cache
}
