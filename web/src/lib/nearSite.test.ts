import { describe, expect, it } from 'vitest'
import type { Feature, FeatureCollection } from 'geojson'
import { analyse, nearestPoint, siteCenter, type NearData } from './nearSite'

const C = { lng: 86, lat: 23.5 }
const KM_E = Math.cos((23.5 * Math.PI) / 180) * 111.32 // km per degree east at the site
const east = (km: number) => C.lng + km / KM_E
const north = (km: number) => C.lat + km / 110.574
const pt = (lngKm: number, latKm: number, props: Record<string, unknown>): Feature => ({ type: 'Feature', properties: props, geometry: { type: 'Point', coordinates: [east(lngKm), north(latKm)] } })
const fc = (features: Feature[]): FeatureCollection => ({ type: 'FeatureCollection', features })
const empty = fc([])
const DATA: NearData = { places: empty, rivers: [], lakes: empty, dams: empty, protectedAreas: empty, blocks: empty, sites: [] }

describe('distance to a feature', () => {
  it('measures a point', () => {
    expect(nearestPoint(C, { type: 'Point', coordinates: [east(3), north(4)] })?.km).toBeCloseTo(5, 1)
  })
  it('measures a line by its nearest point, not its ends', () => {
    const g = { type: 'LineString' as const, coordinates: [[east(-10), north(2)], [east(10), north(2)]] }
    expect(nearestPoint(C, g)?.km).toBeCloseTo(2, 1)
  })
  it('is zero inside a polygon and the edge distance outside', () => {
    const sq = (a: number, b: number) => ({ type: 'Polygon' as const, coordinates: [[[east(a), north(a)], [east(b), north(a)], [east(b), north(b)], [east(a), north(b)], [east(a), north(a)]]] })
    expect(nearestPoint(C, sq(-1, 1))?.km).toBe(0)
    expect(nearestPoint(C, sq(2, 4))?.km).toBeCloseTo(Math.hypot(2, 2), 1)
  })
  it('treats a hole as outside', () => {
    const outer = [[east(-5), north(-5)], [east(5), north(-5)], [east(5), north(5)], [east(-5), north(5)], [east(-5), north(-5)]]
    const hole = [[east(-1), north(-1)], [east(-1), north(1)], [east(1), north(1)], [east(1), north(-1)], [east(-1), north(-1)]]
    expect(nearestPoint(C, { type: 'Polygon', coordinates: [outer, hole] })?.km).toBeCloseTo(1, 1)
  })
})

describe('the analysis of a site', () => {
  it('lists towns and villages whose centres lie in the circle with their own Census figures, and makes no total', () => {
    const data: NearData = { ...DATA, places: fc([
      pt(1, 0, { kind: 'village', name: 'A', pop: 100 }), pt(0, 3, { kind: 'village', name: 'B', pop: 250 }),
      pt(4, 0, { kind: 'town', name: 'T', pop: 10000 }), pt(8, 0, { kind: 'village', name: 'Far', pop: 999 }),
    ]) }
    const r = analyse(data, { center: C, radiusKm: 5 })
    expect(r.people.villages.map((v) => [v.name, v.pop])).toEqual([['A', 100], ['B', 250]])
    expect(r.people.towns.map((t) => [t.name, t.pop])).toEqual([['T', 10000]])
    expect('pop2011' in r.people).toBe(false)
    expect(r.people.nearest).toMatchObject({ name: 'A', km: 1 })
  })

  it('still names the nearest settlement when none is in the circle', () => {
    const r = analyse({ ...DATA, places: fc([pt(12, 0, { kind: 'village', name: 'Lone', pop: 50 })]) }, { center: C, radiusKm: 5 })
    expect(r.people.villages).toEqual([])
    expect(r.people.nearest).toMatchObject({ name: 'Lone', km: 12 })
  })

  it('lists rivers once by name, nearest first, and ignores those beyond the radius', () => {
    const line = (name: string, km: number): Feature => ({ type: 'Feature', properties: { name }, geometry: { type: 'LineString', coordinates: [[east(-9), north(km)], [east(9), north(km)]] } })
    const r = analyse({ ...DATA, rivers: [fc([line('Damodar', 3), line('Damodar', 4)]), fc([line('Bokaro', 1), line('Far', 8)])] }, { center: C, radiusKm: 5 })
    expect(r.rivers).toEqual([{ name: 'Bokaro', km: 1 }, { name: 'Damodar', km: 3 }])
  })

  it('leaves the clicked site out of its own layer and keeps the others', () => {
    const sites = [{ key: 'coalmines', label: 'Coal mines', partial: false, fc: fc([pt(0, 0.1, { name: 'Me' }), pt(2, 0, { name: 'Next door' })]) }]
    const r = analyse({ ...DATA, sites }, { center: C, radiusKm: 5, self: { key: 'coalmines', name: 'Me' } })
    expect(r.sites[0].items.map((i) => i.name)).toEqual(['Next door'])
  })

  it('respects the open district: features whose nearest point is outside it are not used', () => {
    const data: NearData = { ...DATA, places: fc([pt(1, 0, { kind: 'village', name: 'In', pop: 10 }), pt(-1, 0, { kind: 'village', name: 'Out', pop: 90 })]) }
    const r = analyse(data, { center: C, radiusKm: 5, inScope: (p) => p.lng >= C.lng })
    expect(r.people.villages.map((v) => v.name)).toEqual(['In'])
  })

  it('finds the ground water block the site lies in', () => {
    const block: Feature = { type: 'Feature', properties: { name: 'Kanke', district: 'Ranchi', gw_class: 'Safe', gw_stage_pct: 31.5 },
      geometry: { type: 'Polygon', coordinates: [[[east(-9), north(-9)], [east(9), north(-9)], [east(9), north(9)], [east(-9), north(9)], [east(-9), north(-9)]]] } }
    expect(analyse({ ...DATA, blocks: fc([block]) }, { center: C, radiusKm: 5 }).block).toEqual({ name: 'Kanke', district: 'Ranchi', gwClass: 'Safe', gwStagePct: 31.5 })
  })

  it('gives empty lists, not errors, on bare ground', () => {
    const r = analyse(DATA, { center: C, radiusKm: 5 })
    expect(r.people).toMatchObject({ villages: [], towns: [], nearest: null })
    expect(r.rivers).toEqual([])
    expect(r.block).toBeNull()
  })
})

describe('helpers', () => {
  it('takes the middle of an outline as its site', () => {
    const c = siteCenter({ type: 'Polygon', coordinates: [[[85, 23], [87, 23], [87, 25], [85, 25], [85, 23]]] })
    expect(c).toEqual({ lng: 86, lat: 24 })
  })
})
