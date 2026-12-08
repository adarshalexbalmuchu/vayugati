import { describe, expect, it } from 'vitest'
import raw from '../../public/city-packs/jharkhand/district_profiles.json?raw'
import plantsRaw from '../../public/city-packs/jharkhand/coalplants.geojson?raw'
import blocksRaw from '../../public/city-packs/jharkhand/blocks.geojson?raw'
import { areasDiffer, factsFor, FIELD_DEFS, formatValue, rankDistricts, type ProfilesDoc } from './jhFacts'

const doc = JSON.parse(raw) as ProfilesDoc

describe('Jharkhand assistant facts (read from the checked profiles)', () => {
  it('formats Indian digit grouping and NA', () => {
    expect(formatValue('population', 2914253)).toBe('29,14,253')
    expect(formatValue('forest_pct', 55.54)).toBe('55.54%') // as the forest report prints it
    expect(formatValue('builtup_pct', null)).toBe('NA')
  })

  it('returns a row per field with its source', () => {
    const rows = factsFor(doc, 'Ranchi', ['population', 'builtup_pct'])!
    expect(rows.map((r) => r.label)).toEqual(['Population (2011)', 'Built-up land (estimate)'])
    expect(rows[0].value).toBe('29,14,253')
    expect(rows.every((r) => r.source.length > 5)).toBe(true)
  })

  it('unknown district gives null, never a guess', () => {
    expect(factsFor(doc, 'Gotham', ['area'])).toBeNull()
  })

  it('carries the area note where sources differ (Kodarma, Hazaribagh)', () => {
    expect(factsFor(doc, 'Kodarma', ['area'])![0].note).toMatch(/2,540/)
    expect(factsFor(doc, 'Ranchi', ['area'])![0].note).toBeUndefined()
  })

  it('says beside the forest figures when the report used another area, and names the right source for the area', () => {
    expect(Object.entries(doc.districts).filter(([, p]) => areasDiffer(p)).map(([n]) => n).sort()).toEqual(['Hazaribagh', 'Kodarma'])
    const [area, pct] = factsFor(doc, 'Hazaribagh', ['area', 'forest_pct'])!
    expect(area.source).toContain('District website')
    expect(pct.note).toContain('3,555')
    const [rArea, rPct] = factsFor(doc, 'Ranchi', ['area', 'forest_pct'])!
    expect(rArea.source).not.toContain('Kodarma')
    expect(rPct.note).toBeUndefined()
  })

  it('marks those districts in a ranking of forest share', () => {
    const rows = rankDistricts(doc, 'forest_pct', 'desc', 10)
    expect(rows.some((r) => r.district === 'Hazaribagh' && r.areaDiffers)).toBe(true)
    expect(rows.filter((r) => r.areaDiffers).every((r) => r.district === 'Hazaribagh' || r.district === 'Kodarma')).toBe(true)
  })

  it('ranks districts by the data, largest first', () => {
    const top = rankDistricts(doc, 'forest_km2', 'desc', 3)
    expect(top).toHaveLength(3)
    expect(top[0].district).toBe('Pashchimi Singhbhum') // ISFR 2023: 3,377.69 km2, the most
    expect(top[0].value).toBeGreaterThanOrEqual(top[1].value)
  })

  it('ranks ascending and bounds the limit', () => {
    const low = rankDistricts(doc, 'population', 'asc', 99)
    expect(low).toHaveLength(10)
    expect(low[0].district).toBe('Lohardaga') // Census 2011: 461,790, the fewest
  })

  it('leaves out districts with no value', () => {
    expect(rankDistricts(doc, 'monitors_continuous', 'desc', 10)[0].district).toBe('Dhanbad')
  })

  it('has no field built on volunteer-mapped counts, people-near-sites or the 5-day heat count', async () => {
    const { FIELD_DEFS } = await import('./jhFacts')
    expect(Object.keys(FIELD_DEFS).filter((k) => /^(n_|near_|heat)/.test(k))).toEqual([])
  })
})

describe('state overview', () => {
  it('sums to the official state totals', async () => {
    const { stateOverview } = await import('./jhFacts')
    const rows = Object.fromEntries(stateOverview(doc).map((r) => [r.label, r.value]))
    expect(rows['Districts']).toBe('24')
    expect(rows['Population (2011)']).toBe('3,29,88,134') // Census 2011 state total
    expect(rows['Area']).toBe('79,716 km²') // ISFR 2023 state total
    expect(rows['Forest cover']).toMatch(/^23,766 km² \(29\.8%/) // ISFR 2023: 23,765.78 km2, 29.81%
  })
})

describe('exposure and climate fields', () => {

  it('offers no rain or wind fields: those averages did not hold up against district figures', () => {
    expect(Object.keys(FIELD_DEFS).filter((k) => /rain|wind/.test(k))).toEqual([])
  })
})

describe('figures that must agree across the map\'s own files', () => {
  it('a district page gives each coal plant its operating capacity, as the plant card does', () => {
    const plants = (JSON.parse(plantsRaw) as { features: { properties: { name: string; operating_mw: number } }[] }).features
    const operating = new Map(plants.map((f) => [f.properties.name, f.properties.operating_mw]))
    const listed = Object.values((JSON.parse(raw) as { districts: Record<string, { coal_plants: { name: string; mw: number }[] }> }).districts).flatMap((d) => d.coal_plants)
    expect(listed).toHaveLength(plants.length)
    for (const x of listed) expect([x.name, x.mw]).toEqual([x.name, operating.get(x.name)])
  })

  it('a block the ground water board did not assess has no figures, not zeros', () => {
    const blocks = (JSON.parse(blocksRaw) as { features: { properties: Record<string, unknown> }[] }).features.map((f) => f.properties)
    const unrated = blocks.filter((b) => b.gw_class === 'Not assessed')
    expect(unrated.length).toBeGreaterThan(0)
    for (const b of unrated) expect([b.gw_stage_pct, b.gw_net_ham, b.gw_draft_ham]).toEqual([null, null, null])
  })
})
