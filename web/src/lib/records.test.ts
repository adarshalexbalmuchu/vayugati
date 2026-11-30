import { describe, expect, it } from 'vitest'
import { RECORD_KINDS, recordItems, recordSlug, recordSubject, type RecordKind } from './records'
import type { FeatureCollection } from 'geojson'

const files = import.meta.glob('../../public/city-packs/jharkhand/{protected,canals,coalmines,ironmines,coalplants,steelplants,cementplants,renewables,geography}*.{geojson,json}', { query: '?raw', eager: true, import: 'default' }) as Record<string, string>
const read = (name: string) => JSON.parse(files[`../../public/city-packs/jharkhand/${name}`]) as FeatureCollection

describe('pages made from layer records', () => {
  it('gives every record of every kind its own page', () => {
    for (const kind of Object.keys(RECORD_KINDS) as RecordKind[]) {
      const info = RECORD_KINDS[kind]
      const fc = read(`${info.file}.geojson`)
      const items = recordItems(kind, fc, () => null)
      const named = fc.features.filter((f) => recordSlug(f.properties?.[info.id]))
      expect(items.length, kind).toBeGreaterThan(0)
      expect(items.reduce((a, x) => a + x.features.length, 0), kind).toBe(named.length)
      if (kind !== 'canal') expect(items.length, `${kind}: two records share a page`).toBe(named.length)
      // what is picked on the map leads to a page that exists
      for (const f of named) expect(items.some((x) => x.slug === recordSubject(info.layerId, f.properties ?? {})!.slug)).toBe(true)
    }
  })

  it('finds a page for every protected area and canal project the district pages name', () => {
    const g = JSON.parse(files['../../public/city-packs/jharkhand/geography.json']) as { districts: { protected: { name: string }[]; canals: { project: string }[] }[] }
    const slugs = (kind: RecordKind) => new Set(recordItems(kind, read(`${RECORD_KINDS[kind].file}.geojson`), () => null).map((x) => x.slug))
    const protectedSlugs = slugs('protected')
    const canalSlugs = slugs('canal')
    for (const d of g.districts) {
      for (const p of d.protected) expect(protectedSlugs.has(recordSlug(p.name)), p.name).toBe(true)
      for (const c of d.canals) expect(canalSlugs.has(recordSlug(c.project)), c.project).toBe(true)
    }
  })

  it('has no page for things without records', () => {
    expect(recordSubject('ctx-roads', { name: 'NH19' })).toBeNull()
    expect(recordSubject('ctx-canals-line', {})).toBeNull()
  })
})
