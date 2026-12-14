import { describe, expect, it } from 'vitest'
import type { FeatureCollection } from 'geojson'
import { canalsFor, damsFor, distinctRivers, groupCrossings, nameCrossings } from './regionWater'

const inRegion = (x: number) => x >= 85 && x < 86
const inInflow = (x: number) => x >= 84 && x < 85
const fc = (features: object[]) => ({ type: 'FeatureCollection', features }) as FeatureCollection
const pt = (x: number, props: object) => ({ type: 'Feature', properties: props, geometry: { type: 'Point', coordinates: [x, 24] } })
const line = (xs: number[], props: object) => ({ type: 'Feature', properties: props, geometry: { type: 'LineString', coordinates: xs.map((x) => [x, 24]) } })

describe('nameCrossings', () => {
  it('puts the river at each crossing, or null', () => {
    const named = nameCrossings([{ r: 1, c: 1, lng: 85, lat: 24, areaKm2: 50 }, { r: 2, c: 2, lng: 86, lat: 24, areaKm2: 20 }], (x) => (x === 85 ? 'Damodar' : null))
    expect(named.map((n) => n.river)).toEqual(['Damodar', null])
  })
})

describe('damsFor', () => {
  it('lists dams inside the region first, then on the inflow land, with the published figures', () => {
    const dams = fc([
      pt(84.5, { name: 'Up', river: 'Barakar', year: 1953, storage_mcm: 376.9, height_m: 30.2, purpose: 'Hydropower', owner: 'DVC' }),
      pt(85.5, { name: 'In', river: 'Damodar', storage_mcm: 100 }),
      pt(86.5, { name: 'Elsewhere' }),
    ])
    const r = damsFor(dams, inRegion, inInflow)
    expect(r.map((d) => [d.name, d.where])).toEqual([['In', 'inside'], ['Up', 'upstream']])
    expect(r[1]).toMatchObject({ river: 'Barakar', year: 1953, storageMcm: 376.9, heightM: 30.2, owner: 'DVC' })
  })
})

describe('canalsFor', () => {
  it('lists each canal once, inside first, by kind, and skips canals that touch neither', () => {
    const canals = fc([
      line([84.2, 84.4], { name: 'Feeder A', kind: 'Branch canal', project: 'P1' }),
      line([84.9, 85.2], { name: 'Main A', kind: 'Main canal', project: 'P1' }), // crosses in: counted inside
      line([85.2, 85.4], { name: 'Main A', kind: 'Main canal', project: 'P1' }), // same canal, again
      line([87, 88], { name: 'Far', kind: 'Minor', project: 'P2' }),
    ])
    const r = canalsFor(canals, inRegion, inInflow)
    expect(r.map((c) => [c.name, c.where])).toEqual([['Main A', 'inside'], ['Feeder A', 'upstream']])
  })
})

describe('grouping crossings', () => {
  const c = (river: string | null, areaKm2: number) => ({ r: 0, c: 0, lng: 0, lat: 0, areaKm2, river })
  const list = [c('Subarnarekha', 3586), c('Subarnarekha', 3345), c(null, 40), c('Damodar', 2526), c(null, 90)]
  it('makes one row per major river and one for all the smaller streams', () => {
    const g = groupCrossings(list)
    expect(g.map((x) => [x.river, x.count, x.maxKm2])).toEqual([['Subarnarekha', 2, 3586], ['Damodar', 1, 2526], [null, 2, 90]])
  })
  it('picks the largest crossing of each river for the downstream paths', () => {
    const d = distinctRivers(list, 3)
    expect(d.map((x) => x.areaKm2)).toEqual([3586, 2526, 90])
  })
})
