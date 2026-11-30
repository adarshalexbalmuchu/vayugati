import { describe, expect, it } from 'vitest'
import geographyRaw from '../../public/city-packs/jharkhand/geography.json?raw'
import quotesRaw from '../../../ingest/scripts/jharkhand/geography_quotes.json?raw'
import districtsRaw from '../../public/city-packs/jharkhand/districts.geojson?raw'
import riversRaw from '../../public/city-packs/jharkhand/majorrivers.geojson?raw'
import basinsRaw from '../../public/city-packs/jharkhand/basins.geojson?raw'
import { GROUND_WATER_BANDS, byConcern, groundWaterColor, highlightFor, quotesFor, search, subjectFor, type Geography, type Shapes } from './geography'

const g = JSON.parse(geographyRaw) as Geography
const curated = JSON.parse(quotesRaw) as { quote: string; url: string }[]

describe('geography data', () => {
  it('carries exactly the hand-picked quotes, each from a government website', () => {
    expect(g.quotes.map((q) => [q.quote, q.url])).toEqual(curated.map((q) => [q.quote, q.url]))
    for (const q of g.quotes) {
      expect(new URL(q.url).hostname).toMatch(/\.(nic|gov)\.in$/)
      // either a district website, or a source named in full
      expect(Boolean(q.district) !== Boolean(q.source)).toBe(true)
    }
  })

  it('links only to pages that exist, both ways', () => {
    const has = { river: new Set(g.rivers.map((r) => r.slug)), dam: new Set(g.dams.map((d) => d.slug)), district: new Set(g.districts.map((d) => d.name)) }
    for (const list of [g.rivers, g.dams, g.districts, g.basins]) expect(new Set(list.map((x) => x.slug)).size).toBe(list.length)
    for (const r of g.rivers) {
      expect(r.districts.every((d) => has.district.has(d))).toBe(true)
      expect(r.dams.every((d) => has.dam.has(d))).toBe(true)
      expect(quotesFor(g, r.quotes)).toHaveLength(r.quotes.length)
    }
    for (const d of g.dams) if (d.river_slug) expect(g.rivers.find((r) => r.slug === d.river_slug)?.dams).toContain(d.slug)
    for (const d of g.districts) {
      expect(d.rivers.every((s) => has.river.has(s))).toBe(true)
      expect(d.dams.every((s) => has.dam.has(s))).toBe(true)
    }
    expect(g.districts).toHaveLength(24)
  })

  it('keeps two rivers of one name apart, each with its own sentences', () => {
    const karo = g.rivers.filter((r) => r.name === 'Karo')
    expect(karo).toHaveLength(2)
    const [north, south] = ['karo-khunti', 'karo-pashchimi-singhbhum'].map((s) => karo.find((r) => r.slug === s)!)
    expect(quotesFor(g, north.quotes).map((q) => q.district)).toEqual(['Khunti'])
    expect(quotesFor(g, south.quotes).every((q) => /Saranda|Kolhan/.test(q.source ?? ''))).toBe(true)
    expect(south.quotes).toHaveLength(2)
  })

  it('has a sentence for every river, and shows only district websites on district pages', () => {
    expect(g.rivers.filter((r) => r.quotes.length === 0)).toEqual([])
    for (const d of g.districts) expect(quotesFor(g, d.quotes).every((q) => q.district === d.name && !q.source)).toBe(true)
  })

  it('lists the Palamau sanctuary under the districts its notification states', () => {
    expect(g.districts.filter((d) => d.protected.some((p) => p.name === 'Palamau')).map((d) => d.name)).toEqual(['Garhwa', 'Latehar'])
  })

  it('stores no lengths or counts of our own on a river', () => {
    for (const r of g.rivers) expect(Object.keys(r).some((k) => /length|km|count|area/i.test(k))).toBe(false)
  })
})

describe('what the map highlights', () => {
  const shapes: Shapes = { districts: JSON.parse(districtsRaw), rivers: JSON.parse(riversRaw), basins: JSON.parse(basinsRaw) }
  const parts = (kind: 'river' | 'dam' | 'district' | 'basin', slug: string) => highlightFor({ kind, slug }, g, shapes)

  it('has something to show and a box to frame for every page', () => {
    const all = [...g.rivers.map((x) => ['river', x.slug] as const), ...g.dams.map((x) => ['dam', x.slug] as const),
      ...g.districts.map((x) => ['district', x.slug] as const), ...g.basins.filter((b) => b.rivers.length).map((x) => ['basin', x.slug] as const)]
    for (const [kind, slug] of all) expect(parts(kind, slug).bounds, `${kind} ${slug}`).not.toBeNull()
  })

  it('draws a river with its dams, and picks one of two same-named rivers', () => {
    const d = parts('river', 'damodar').data.features.map((f) => f.properties!.part)
    expect(d.filter((p) => p === 'dam')).toHaveLength(2)
    const [a, b] = g.rivers.filter((r) => r.name === 'Karo').map((r) => parts('river', r.slug))
    expect(a.data.features).toHaveLength(1)
    expect(a.bounds).not.toEqual(b.bounds)
  })
})

describe('geography helpers', () => {
  it('knows what every dam, unambiguous river and district on the map is', () => {
    for (const d of g.dams) expect(subjectFor('ctx-dams', d.name)).toEqual({ kind: 'dam', slug: d.slug })
    for (const r of g.rivers.filter((x) => x.name !== 'Karo')) expect(subjectFor('ctx-majorrivers-line', r.name)).toEqual({ kind: 'river', slug: r.slug })
    for (const d of g.districts) expect(subjectFor('ctx-groundwater-fill', 'a block', d.name)).toEqual({ kind: 'district', slug: d.slug })
    expect(subjectFor('ctx-majorrivers-line', 'Karo')).toBeNull()
    expect(subjectFor('ctx-coalmines', 'Anything')).toBeNull()
  })

  it('explains ground water with bands that every published block category falls in', () => {
    for (const b of g.districts.flatMap((d) => d.ground_water)) {
      if (b.stage_pct == null) continue
      const band = GROUND_WATER_BANDS.find((x) => b.stage_pct! > x.from && b.stage_pct! <= x.to) ?? GROUND_WATER_BANDS[0]
      expect(b.category, `${b.block} ${b.stage_pct}`).toBe(band.category)
    }
  })

  it('lists the most drawn-down blocks first and colours by the published category', () => {
    const order = byConcern([
      { block: 'B', category: 'Safe', stage_pct: 20 },
      { block: 'C', category: 'Over Exploited', stage_pct: 120 },
      { block: 'A', category: 'Safe', stage_pct: 30 },
      { block: 'D', category: null, stage_pct: null },
    ]).map((b) => b.block)
    expect(order).toEqual(['C', 'A', 'B', 'D'])
    expect(groundWaterColor('Safe')).not.toBe(groundWaterColor('Critical'))
    expect(groundWaterColor(null)).toBe('#BDBDBD')
  })

  it('finds names from what is typed, those starting with it first', () => {
    expect(search(g, 'damo')[0]).toMatchObject({ kind: 'river', slug: 'damodar' })
    expect(search(g, 'dhan')[0]).toMatchObject({ kind: 'district', slug: 'dhanbad' })
    expect(search(g, '  ')).toEqual([])
    expect(search(g, 'zzz')).toEqual([])
  })
})
