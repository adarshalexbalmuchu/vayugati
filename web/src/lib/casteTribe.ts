/**
 * Scheduled Tribe and Scheduled Caste population of villages and towns, from the Census of India 2011 (caste_tribe.json, built by
 * ingest/scripts/jharkhand/caste_tribe.py). Counts as published: no shares are worked out. Pure apart from the one fetch.
 */

export interface CasteTribeDoc {
  source: string
  /** [people, Scheduled Caste, Scheduled Tribe], by village census code */
  villages: Record<string, [number, number, number]>
  /** the same, by "town name|district" as the map has them */
  towns: Record<string, [number, number, number]>
}

export type CasteTribeKey = { village: string } | { town: string }

/** The slot's data attribute and back: a village by its code, a town by name and district. */
export const casteTribeSlot = (layerId: string, props: Record<string, unknown>): string | null => {
  if (layerId === 'ctx-places-village') return props.code == null || props.code === '' ? null : `village:${String(props.code)}`
  if (layerId === 'ctx-places-town') return `town:${String(props.name ?? '')}|${String(props.district ?? '')}`
  return null
}

export function parseCasteTribeSlot(slot: string): CasteTribeKey | null {
  const [kind, ...rest] = slot.split(':')
  const id = rest.join(':')
  if (!id) return null
  return kind === 'village' ? { village: id } : kind === 'town' ? { town: id } : null
}

const n = (v: number) => v.toLocaleString('en-IN')

/** The popup rows; none for a place the tables could not be matched to. `shownPopulation` is the figure already on the popup:
 *  where the table counted a different total, that total is shown too, so the counts are never read against the wrong one. */
export function casteTribeRows(doc: CasteTribeDoc, key: CasteTribeKey, shownPopulation: number | null): [string, string][] {
  const row = 'village' in key ? doc.villages[key.village] : doc.towns[key.town]
  if (!row) return []
  const [people, caste, tribe] = row
  const rows: [string, string][] = [['Scheduled Tribe (2011)', n(tribe)], ['Scheduled Caste (2011)', n(caste)]]
  if (shownPopulation != null && shownPopulation !== people) rows.push(['People in that count', n(people)])
  return rows
}

const cache = new Map<string, Promise<CasteTribeDoc | null>>()

/** Fetched once, the first time a village or town is clicked. A failed fetch is tried again on the next click. */
export function loadCasteTribe(base: string): Promise<CasteTribeDoc | null> {
  let p = cache.get(base)
  if (!p) {
    p = fetch(`${base}/caste_tribe.json`)
      .then((r) => (r.ok && (r.headers.get('content-type') ?? '').includes('json') ? (r.json() as Promise<CasteTribeDoc>) : null))
      .catch(() => null)
    cache.set(base, p)
    void p.then((doc) => { if (!doc) cache.delete(base) })
  }
  return p
}
