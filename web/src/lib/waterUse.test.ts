import { describe, expect, it } from 'vitest'
import type { Feature, FeatureCollection } from 'geojson'
import type { NearData } from './nearSite'
import { analyseDownstream, analyseUpstream, CORRIDOR_KM } from './waterUse'

const pt = (lng: number, lat: number, props: Record<string, unknown>): Feature => ({ type: 'Feature', properties: props, geometry: { type: 'Point', coordinates: [lng, lat] } })
const poly = (ring: [number, number][], props: Record<string, unknown>): Feature => ({ type: 'Feature', properties: props, geometry: { type: 'Polygon', coordinates: [ring] } })
const fc = (features: Feature[]): FeatureCollection => ({ type: 'FeatureCollection', features })

// a path running due north from 23.00 to 23.20 N along 86.00 E (about 22 km, a point every 0.001 degrees)
const path: [number, number][] = Array.from({ length: 201 }, (_, i) => [86.0, 23.0 + i * 0.001])

const data: NearData = {
  places: fc([
    pt(86.002, 23.05, { name: 'Near village', kind: 'village', pop: 1200 }), // about 0.2 km off, 5.5 km along
    pt(86.05, 23.05, { name: 'Far village', kind: 'village', pop: 900 }), // about 5 km off: not listed
    pt(86.0, 23.15, { name: 'Path town', kind: 'town', pop: 20000 }), // on the path, 16.6 km along
    pt(86.001, 23.02, { name: 'Early village', kind: 'village', pop: 300 }), // reached first
  ]),
  rivers: [fc([])],
  lakes: fc([poly([[85.99, 23.095], [86.01, 23.095], [86.01, 23.105], [85.99, 23.105], [85.99, 23.095]], { name: 'Mid lake' })]),
  dams: fc([pt(86.0, 23.18, { name: 'Low dam', river: 'Some river' })]),
  protectedAreas: fc([poly([[86.1, 23.0], [86.2, 23.0], [86.2, 23.1], [86.1, 23.1], [86.1, 23.0]], { name: 'Away sanctuary' })]),
  blocks: fc([]),
  sites: [{ key: 'coalmines', label: 'Coal mines', partial: true, fc: fc([pt(86.004, 23.12, { name: 'Side mine' }), pt(86.0, 23.05, { name: null })]) }],
}

describe('what the water passes, downstream of a point', () => {
  const r = analyseDownstream(path, data)
  it('lists what is within the corridor in the order the water reaches it', () => {
    expect(r.corridorKm).toBe(CORRIDOR_KM)
    expect(r.villages.map((v) => v.name)).toEqual(['Early village', 'Near village'])
    expect(r.villages[0].alongKm).toBeLessThan(r.villages[1].alongKm)
    expect(r.towns.map((t) => t.name)).toEqual(['Path town'])
  })
  it('leaves out what is further than the corridor', () => {
    expect(r.villages.some((v) => v.name === 'Far village')).toBe(false)
    expect(r.protectedAreas).toEqual([])
    expect(r.sites[0].items.map((s) => s.name)).toEqual([null, 'Side mine']) // the unnamed one on the path, then the mine 0.4 km east of it further on
  })
  it('says how far along and how far off', () => {
    const near = r.villages.find((v) => v.name === 'Near village')!
    expect(near.alongKm).toBeCloseTo(5.5, 0)
    expect(near.offKm).toBeLessThan(0.4)
    expect(r.pathKm).toBeCloseTo(22.2, 0)
  })
  it('catches a lake the path runs through, even when no outline point is near it', () => {
    const wide = { ...data, lakes: fc([poly([[85.9, 23.05], [86.1, 23.05], [86.1, 23.15], [85.9, 23.15], [85.9, 23.05]], { name: 'Wide lake' })]) }
    const h = analyseDownstream(path, wide).lakes
    expect(h.map((l) => l.name)).toEqual(['Wide lake'])
    expect(h[0].offKm).toBe(0)
    expect(h[0].alongKm).toBeCloseTo(5.6, 0)
  })
  it('lists dams and lakes by name', () => {
    expect(r.dams.map((d) => d.name)).toEqual(['Low dam'])
    expect(r.lakes.map((l) => l.name)).toEqual(['Mid lake'])
  })
  it('keeps to the open district when told to', () => {
    const only = analyseDownstream(path, data, (p) => p.lat < 23.1)
    expect(only.towns).toEqual([])
    expect(only.dams).toEqual([])
    expect(only.villages.length).toBe(2)
  })
})

describe('what drains into a point, upstream', () => {
  const inside = (lng: number, lat: number) => lng > 85.9 && lng < 86.06 && lat > 23.0 && lat < 23.2
  const r = analyseUpstream(inside, data, { areaKm2: 120, lowerBound: true })
  it('counts villages and names the towns', () => {
    expect(r.villageCount).toBe(3) // Near, Early and Far village (86.05 E) are all inside this box
    expect(r.towns.map((t) => t.name)).toEqual(['Path town'])
    expect(r.villagesLargest[0].name).toBe('Near village')
  })
  it('lists the mines and dams inside', () => {
    expect(r.sites[0].items.length).toBe(2)
    expect(r.dams.map((d) => d.name)).toEqual(['Low dam'])
    expect(r.lowerBound).toBe(true)
    expect(r.areaKm2).toBe(120)
  })
  it('keeps to the open district when told to', () => {
    const only = analyseUpstream(inside, data, { areaKm2: 1, lowerBound: false }, (p) => p.lat < 23.1)
    expect(only.towns).toEqual([])
  })
})
