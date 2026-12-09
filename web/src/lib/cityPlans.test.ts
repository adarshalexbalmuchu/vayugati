import { describe, expect, it } from 'vitest'
import plansRaw from '../../public/city-packs/jharkhand/city_plans.json?raw'
import outlinesRaw from '../../public/city-packs/jharkhand/planunitoutlines.geojson?raw'
import { liveFeedClause, monitorRows, pm10Heading, SECTOR_ORDER, unitCount, unitsBySector, type CityPlansDoc } from './cityPlans'

const doc = JSON.parse(plansRaw) as CityPlansDoc
const outlines = JSON.parse(outlinesRaw) as { features: { geometry: { type: string }; properties: { district: string; name: string; units: { n: number }[] } }[] }

describe('pm10Heading', () => {
  const years = ['2017-18', '2018-19', '2019-20']
  it('counts the years above the limit and says all when every year is', () => {
    expect(pm10Heading('Ranchi', [141, 116, 108], years, 60)).toBe('Ranchi’s yearly PM10 was above the national limit in all 3 years, 2017-18 to 2019-20')
    expect(pm10Heading('X', [141, 50, 108], years, 60)).toBe('X’s yearly PM10 was above the national limit in 2 of 3 years, 2017-18 to 2019-20')
    expect(pm10Heading('X', [41, 50, 58], years, 60)).toContain('within the national limit in all 3 years')
  })
})

describe('liveFeedClause', () => {
  it('says none, a count, or nothing when the count is unknown', () => {
    expect(liveFeedClause(0)).toBe('The national live feed lists none in the district now.')
    expect(liveFeedClause(2)).toBe('The national live feed lists 2 in the district now.')
    expect(liveFeedClause(0, 1)).toContain('named in 2021 is not in the feed today')
    expect(liveFeedClause(0, 0)).toBe('The national live feed lists none in the district now.')
    expect(liveFeedClause(null)).toBe('')
  })
})

describe('unitsBySector', () => {
  it('keeps the shown order and puts an unknown group last', () => {
    const u = (n: number, sector: string) => ({ n, name: `u${n}`, address: '', product: '', sector })
    const g = unitsBySector([u(1, 'Food and mills'), u(2, 'Power'), u(3, 'Newly added'), u(4, 'Power')])
    expect(g.map((x) => x.sector)).toEqual(['Power', 'Food and mills', 'Newly added'])
    expect(g[0].units.map((x) => x.n)).toEqual([2, 4])
  })
  it('counts', () => { expect(unitCount(1)).toBe('1 unit'); expect(unitCount(85)).toBe('85 units') })
})

describe('city_plans.json', () => {
  it('holds the three districts that have a plan, with nine yearly values each', () => {
    expect(Object.keys(doc.districts).sort()).toEqual(['Dhanbad', 'Purbi Singhbhum', 'Ranchi'])
    for (const d of Object.values(doc.districts)) expect(d.pm10).toHaveLength(doc.pm10.years.length)
    expect(doc.pm10.limit).toBe(60)
  })
  it('has every unit of the two plan tables, with a name, an address and a known group, and none of the plan’s coordinates', () => {
    expect(doc.districts.Ranchi.units).toHaveLength(85)
    expect(doc.districts['Purbi Singhbhum'].units).toHaveLength(88)
    for (const d of [doc.districts.Ranchi, doc.districts['Purbi Singhbhum']]) {
      const ns = d.units!.map((u) => u.n)
      expect(new Set(ns).size).toBe(ns.length)
      for (const u of d.units!) {
        expect(u.name.length).toBeGreaterThan(2)
        expect(u.name.length).toBeLessThan(90)
        expect(u.address.length + u.product.length).toBeGreaterThan(0)
        expect(`${u.name} ${u.address}`).not.toMatch(/\bLat\.?\s*-|\bLong\.?\s*-|°|\d{2}\.\d{4,}/)
        expect(SECTOR_ORDER).toContain(u.sector)
      }
    }
  })
  it('names the big works the plans list', () => {
    const names = (k: string) => doc.districts[k].units!.map((u) => u.name).join('|')
    expect(names('Ranchi')).toMatch(/Heavy Machine Building Plant, HEC/)
    expect(names('Ranchi')).toMatch(/Usha Martin/)
    expect(names('Purbi Singhbhum')).toMatch(/Tata Steel Ltd\./)
    expect(names('Purbi Singhbhum')).toMatch(/Nuvoco Vistas/)
  })
  it('marks a unit as mapped exactly when a works outline lists it, one outline per works', () => {
    const marked = Object.values(doc.districts).flatMap((d) => (d.units ?? []).filter((u) => u.outline).map((u) => `${d.district}|${u.n}`)).sort()
    const drawn = outlines.features.flatMap((f) => f.properties.units.map((u) => `${f.properties.district}|${u.n}`)).sort()
    expect(marked).toEqual(drawn)
    expect(drawn).toHaveLength(11)
    expect(outlines.features).toHaveLength(7)
    for (const f of outlines.features) { expect(['Polygon', 'MultiPolygon']).toContain(f.geometry.type); expect(f.properties.name.length).toBeGreaterThan(5) }
  })
})

describe('monitorRows', () => {
  it('puts what the plan says beside what the live feed and the station list hold', () => {
    const r = monitorRows(doc.districts.Ranchi, 0, 1)
    expect(r.live.map((x) => [x.style, x.n])).toEqual([['needed', 5], ['listed', 1], ['feed', 0]])
    expect(r.manual.map((x) => [x.style, x.n])).toEqual([['needed', 3], ['listed', 2], ['records', 1]])
  })
  it('leaves a count out when the profile does not have it, and Dhanbad has no number of its own for what is needed', () => {
    expect(monitorRows(doc.districts.Dhanbad, null, null).live.map((x) => x.style)).toEqual(['listed', 'needed'])
    expect(monitorRows(doc.districts.Dhanbad, 2, 5).live.slice(-1)[0]).toMatchObject({ style: 'feed', n: 2 })
  })
})

