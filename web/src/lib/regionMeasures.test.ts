import { describe, expect, it } from 'vitest'
import type { FeatureCollection } from 'geojson'
import { measuresIn, type VillageDetails } from './regionMeasures'
import { CPCB_STRETCHES, cpcbRiver, stretchesOn } from './riverQuality'

const pt = (x: number, y: number, properties: Record<string, unknown>) => ({ type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: [x, y] }, properties })
const fc = (features: FeatureCollection['features']): FeatureCollection => ({ type: 'FeatureCollection', features })
const box = (x: number, y: number) => x >= 0 && x <= 1 && y >= 0 && y <= 1

describe('what is measured on a stretch of land', () => {
  const details: VillageDetails = { fields: ['a', 'water_sources_mask'], water_sources: ['Tap', 'Hand pump', 'Spring'], villages: { '1': ['A', 3], '2': ['B', 2], '3': ['C', -1], '4': ['D', 7] } }
  const m = measuresIn(box, {
    monitors: fc([pt(0.5, 0.5, { kind: 'rainfall', name: 'R1' }), pt(0.2, 0.2, { kind: 'water_quality', name: 'Q1' }), pt(5, 5, { kind: 'rainfall', name: 'out' }), pt(0.3, 0.3, { kind: 'reservoir', name: 'Dam' })]),
    wells: fc([pt(0.1, 0.1, { pre_f: 2, post_f: 1, pre_no3: 10, post_no3: 12 }), pt(0.2, 0.1, { pre_f: 0.5, post_f: null, pre_no3: 60, post_no3: null }), pt(0.3, 0.1, { pre_f: null, post_f: null, pre_no3: null, post_no3: null }), pt(9, 9, { pre_f: 3 })]),
    places: fc([pt(0.1, 0.9, { kind: 'village', code: 1 }), pt(0.2, 0.9, { kind: 'village', code: 2 }), pt(0.3, 0.9, { kind: 'village', code: 3 }), pt(0.4, 0.9, { kind: 'village', code: 4 }), pt(8, 8, { kind: 'village', code: 1 }), pt(0.5, 0.5, { kind: 'town', name: 'T' })]),
    details,
  })
  it('counts stations inside only, naming the few', () => {
    expect(m.stations).toEqual({ groundwater_level: 0, water_quality: 1, rainfall: 1, reservoir: 1 })
    expect(m.stationNames.sort()).toEqual(['Dam', 'Q1'])
  })
  it('counts tested wells and those over a limit in any test', () => {
    expect(m.wells).toEqual({ tested: 2, overFluoride: 1, overNitrate: 1 })
  })
  it('counts villages by the sources they list, leaving out those not recorded', () => {
    expect(m.villages.total).toBe(4)
    expect(m.villages.recorded).toBe(3)
    expect(m.villages.counts).toEqual([2, 3, 1]) // masks 3 = tap+pump, 2 = pump, 7 = all three
  })
})

describe('CPCB polluted stretches', () => {
  it('has the ten rivers of Table 3.13 and annexure', () => {
    expect(CPCB_STRETCHES.map((s) => s.river).sort()).toEqual(['Damodar', 'Galudih', 'Garga', 'Harmu', 'Jumar', 'Kharkai', 'Koel', 'Koina', 'Nalkari', 'Subarnarekha'])
  })
  it('matches map names, not look-alikes', () => {
    expect(cpcbRiver('Subarnarekha River')).toBe('Subarnarekha')
    expect(cpcbRiver('South Koel River')).toBe('Koel')
    expect(cpcbRiver('Koina Nadī')).toBe('Koina')
    expect(cpcbRiver('North Koel River')).toBeNull()
    expect(cpcbRiver('Subarnarekha Main Canal')).toBeNull()
    expect(cpcbRiver('Bandi Koel Nadi')).toBeNull()
  })
  it('lists a river only when a vertex of it is on the land', () => {
    const rivers = [fc([
      { type: 'Feature', geometry: { type: 'LineString', coordinates: [[0.5, 0.5], [3, 3]] }, properties: { name: 'Harmu' } },
      { type: 'Feature', geometry: { type: 'LineString', coordinates: [[4, 4], [5, 5]] }, properties: { name: 'Damodar' } },
    ])]
    expect(stretchesOn(rivers, box).map((s) => s.river)).toEqual(['Harmu'])
  })
})
