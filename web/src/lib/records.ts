/**
 * "Learn more" for the things that are records in a layer file: protected areas, canal projects, mines and plants. A page about one is
 * built only from the records: what is published about it, where it is, and the others of its kind. Nothing is written or worked out.
 */
import type { Feature, FeatureCollection, Geometry, Position } from 'geojson'
import type { Geography } from './geography'
import type { LearnSubject } from './learnBus'

export const RECORD_KINDS = {
  protected: { layerId: 'ctx-protected-fill', file: 'protected', layer: 'protected', one: 'Protected area', many: 'Protected areas', id: 'name' },
  canal: { layerId: 'ctx-canals-line', file: 'canals', layer: 'canals', one: 'Canal project', many: 'Canal projects', id: 'project' },
  coalmine: { layerId: 'ctx-coalmines', file: 'coalmines', layer: 'coalmines', one: 'Coal mine', many: 'Coal mines', id: 'id' },
  ironmine: { layerId: 'ctx-ironmines', file: 'ironmines', layer: 'ironmines', one: 'Iron ore mine', many: 'Iron ore mines', id: 'id' },
  coalplant: { layerId: 'ctx-coalplants', file: 'coalplants', layer: 'coalplants', one: 'Coal power plant', many: 'Coal power plants', id: 'name' }, // by name: the district figures carry names, not ids
  steelplant: { layerId: 'ctx-steelplants', file: 'steelplants', layer: 'steelplants', one: 'Steel plant', many: 'Steel plants', id: 'id' },
  cementplant: { layerId: 'ctx-cementplants', file: 'cementplants', layer: 'cementplants', one: 'Cement plant', many: 'Cement plants', id: 'id' },
  renewable: { layerId: 'ctx-renewables', file: 'renewables', layer: 'renewables', one: 'Solar or hydro plant', many: 'Solar and hydro plants', id: 'id' },
} as const

export type RecordKind = keyof typeof RECORD_KINDS

export const isRecordKind = (kind: string): kind is RecordKind => Object.prototype.hasOwnProperty.call(RECORD_KINDS, kind)

export const recordSlug = (value: unknown): string => (typeof value === 'string' ? value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') : '')

/** What a thing picked on the map is, if it has a page of this sort. */
export function recordSubject(layerId: string, props: Record<string, unknown>): LearnSubject | null {
  const kind = (Object.keys(RECORD_KINDS) as RecordKind[]).find((k) => RECORD_KINDS[k].layerId === layerId)
  if (!kind) return null
  const slug = recordSlug(props[RECORD_KINDS[kind].id])
  return slug ? { kind, slug } : null
}

export interface RecordItem {
  slug: string
  name: string
  /** the districts it lies in or runs through, by its own position */
  districts: string[]
  features: Feature[]
}

function positions(g: Geometry): Position[] {
  const out: Position[] = []
  const walk = (a: unknown): void => {
    if (typeof (a as Position)[0] === 'number') out.push(a as Position)
    else for (const x of a as unknown[]) walk(x)
  }
  if ('coordinates' in g) walk(g.coordinates)
  return out
}

/** The records of a kind, each with its districts. `districtAt` says which district a point is in. */
export function recordItems(kind: RecordKind, fc: FeatureCollection, districtAt: (lng: number, lat: number) => string | null): RecordItem[] {
  const { id } = RECORD_KINDS[kind]
  const by = new Map<string, RecordItem>()
  for (const f of fc.features) {
    const slug = recordSlug(f.properties?.[id])
    if (!slug || !f.geometry) continue
    let item = by.get(slug)
    if (!item) {
      item = { slug, name: String((kind === 'canal' ? f.properties?.project : f.properties?.name) ?? RECORD_KINDS[kind].one), districts: [], features: [] }
      by.set(slug, item)
    }
    item.features.push(f)
    // a point has one district; a line or an area is looked at along its corners
    const all = positions(f.geometry)
    const step = Math.max(1, Math.floor(all.length / 40))
    for (let i = 0; i < all.length; i += step) {
      const d = districtAt(all[i][0], all[i][1])
      if (d && !item.districts.includes(d)) item.districts.push(d)
    }
  }
  for (const item of by.values()) item.districts.sort()
  return [...by.values()].sort((a, b) => a.name.localeCompare(b.name))
}

/** Protected areas and canal projects: the districts are the district pages' own (they leave out slivers along a boundary), so the
 *  two never disagree. Mines and plants are points: their position says it. */
export function withListedDistricts(kind: RecordKind, items: RecordItem[], g: Pick<Geography, 'districts'> | null): RecordItem[] {
  if (!g || (kind !== 'protected' && kind !== 'canal')) return items
  return items.map((item) => ({
    ...item,
    districts: g.districts.filter((d) => (kind === 'protected' ? d.protected.some((p) => recordSlug(p.name) === item.slug) : d.canals.some((c) => recordSlug(c.project) === item.slug))).map((d) => d.name).sort(),
  }))
}

/** The box around a record, for framing it. */
export function recordBounds(item: RecordItem): [[number, number], [number, number]] | null {
  const all = item.features.flatMap((f) => positions(f.geometry))
  if (!all.length) return null
  const xs = all.map((p) => p[0])
  const ys = all.map((p) => p[1])
  return [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]]
}

const cache = new Map<string, Promise<FeatureCollection>>()
function get(url: string): Promise<FeatureCollection> {
  let p = cache.get(url)
  if (!p) {
    p = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`)
      return r.json() as Promise<FeatureCollection>
    })
    p.catch(() => cache.delete(url))
    cache.set(url, p)
  }
  return p
}

export async function loadRecords(base: string, kind: RecordKind): Promise<{ file: FeatureCollection; districts: FeatureCollection }> {
  const [file, districts] = await Promise.all([get(`${base}/${RECORD_KINDS[kind].file}.geojson`), get(`${base}/districts.geojson`)])
  return { file, districts }
}
