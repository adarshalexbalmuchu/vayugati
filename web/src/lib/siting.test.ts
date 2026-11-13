import { describe, expect, it } from 'vitest'
import {
  CELL_KM, GRID_KM, HALF_GRID_KM, bearing, checklist, design, downwindShare, inGeometry, kmBetween, makeGrid, markGrid, squareOf, toCsv,
  type NamedPoint, type Place, type PlanInput, type Sensitive, type WindRose,
} from './siting'

const box = (w: number, s: number, e: number, n: number) => ({ type: 'Polygon' as const, coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] })
const area = box(86.0, 23.0, 86.3, 23.2) // about 30 km x 22 km

/** A wind rose where the wind always blows from one direction (bins of 5 degrees). */
const roseFrom = (deg: number): WindRose => {
  const bins = new Array<number>(72).fill(0)
  bins[Math.round(deg / 5) % 72] = 1
  return { bin_deg: 5, rose: { year: bins, winter: bins, pre_monsoon: bins, monsoon: bins, post_monsoon: bins } }
}

describe('wind direction', () => {
  it('gives compass bearings', () => {
    expect(bearing({ lng: 86, lat: 23 }, { lng: 86, lat: 23.1 })).toBeCloseTo(0, 1)
    expect(bearing({ lng: 86, lat: 23 }, { lng: 86.1, lat: 23 })).toBeCloseTo(90, 0)
    expect(bearing({ lng: 86, lat: 23 }, { lng: 85.9, lat: 23 })).toBeCloseTo(270, 0)
  })

  it('counts only the hours the wind blows from the source toward the target', () => {
    const src = { lng: 86.1, lat: 23.1 }
    const east = { lng: 86.12, lat: 23.1 } // target east of the source: wind must come from the west (270)
    const west = { lng: 86.08, lat: 23.1 }
    expect(downwindShare(roseFrom(270), 'year', src, east)).toBe(1)
    expect(downwindShare(roseFrom(270), 'year', src, west)).toBe(0)
    expect(downwindShare(roseFrom(90), 'year', src, west)).toBe(1)
    expect(downwindShare(roseFrom(285), 'year', src, east)).toBe(0) // 15 degrees off: outside a 22.5-degree compass point
    expect(downwindShare(roseFrom(280), 'year', src, east)).toBe(1) // 10 degrees off: inside it
  })
})

describe('the 1 km grid', () => {
  it('makes squares about 1 km across whose centres lie inside the area', () => {
    const g = makeGrid(area)
    expect(g.cells.length).toBeGreaterThan(600)
    expect(g.cells.length).toBeLessThan(800)
    expect(g.cells.every((c) => inGeometry(c.lng, c.lat, area))).toBe(true)
    const a = g.cells[0]
    const b = g.cells.find((c) => c.j === a.j && c.i === a.i + 1)!
    expect(kmBetween(a, b)).toBeCloseTo(CELL_KM, 2)
  })

  it('leaves out a hole and takes a MultiPolygon', () => {
    const holed = { type: 'Polygon' as const, coordinates: [...area.coordinates, [[86.1, 23.05], [86.2, 23.05], [86.2, 23.15], [86.1, 23.15], [86.1, 23.05]]] }
    expect(makeGrid(holed).cells.length).toBeLessThan(makeGrid(area).cells.length)
    expect(inGeometry(86.15, 23.1, holed)).toBe(false)
    expect(inGeometry(86.05, 23.1, { type: 'MultiPolygon', coordinates: [area.coordinates] })).toBe(true)
  })

  it('marks water, mine outlines and squares a road runs through', () => {
    const g = makeGrid(area)
    markGrid(g, { water: [box(86.0, 23.0, 86.05, 23.2)], mine: [box(86.25, 23.0, 86.3, 23.2)], roads: [[[86.1, 23.1], [86.2, 23.1]]] })
    expect(g.cells.some((c) => c.water)).toBe(true)
    expect(g.cells.filter((c) => c.road).length).toBeGreaterThanOrEqual(10)
    expect(g.cells.filter((c) => c.road).length).toBeLessThanOrEqual(22)
    expect(g.cells.find((c) => c.mine)!.lng).toBeGreaterThan(86.25)
    expect(squareOf(g.cells[0], g)).toHaveLength(5)
  })
})

describe('the plan', () => {
  const grid = makeGrid(area)
  const places: Place[] = [
    { name: 'West big', kind: 'town', pop: 50000, lng: 86.04, lat: 23.1 },
    { name: 'East town', kind: 'town', pop: 20000, lng: 86.27, lat: 23.1 },
    { name: 'Middle', kind: 'village', pop: 8000, lng: 86.15, lat: 23.04 },
    { name: 'Source village', kind: 'village', pop: 3000, lng: 86.152, lat: 23.152 },
    { name: 'Hamlet', kind: 'village', pop: 1500, lng: 86.105, lat: 23.152 },
  ]
  const refs: NamedPoint[] = [{ name: 'Reference A', lng: 86.04, lat: 23.1 }, { name: 'Reference B', lng: 86.27, lat: 23.1 }]
  const mine: NamedPoint = { name: 'Rajpura Coal Mine', lng: 86.13, lat: 23.15 }
  const school: Sensitive = { kind: 'school', name: 'Mine school', lng: 86.155, lat: 23.152 }
  const base: PlanInput = { cells: grid.cells, places, monitors: refs, references: refs, sources: [mine], sensitive: [school], wind: roseFrom(270) }

  it('puts the first nodes beside the reference stations and stops when nodes run out', () => {
    const z = design(base, { n: 2, season: 'year' })
    expect(z.map((q) => q.role)).toEqual(['calibration', 'calibration'])
    expect(z.map((q) => q.station)).toEqual(['Reference A', 'Reference B'])
    expect(kmBetween(z[0].cell, refs[0])).toBeLessThan(0.8)
    expect(design(base, { n: 1, season: 'year' })).toHaveLength(1)
  })

  it('splits the rest between the source side and gaps, 60 to 40, gap first', () => {
    const z = design(base, { n: 6, season: 'year' })
    expect(z[0].role).toBe('calibration')
    const roles = z.slice(2).map((q) => q.role)
    expect(roles.filter((r) => r === 'source').length).toBeLessThanOrEqual(2) // round(4 x 0.6)
    expect(roles[0]).toBe('exposure')
    expect(z.map((q) => q.rank)).toEqual(z.map((_, i) => i + 1))
  })

  it('keeps nodes a grid width apart and half a grid width from a monitor', () => {
    const z = design(base, { n: 12, season: 'year' })
    for (let i = 0; i < z.length; i++) {
      for (let j = i + 1; j < z.length; j++) expect(kmBetween(z[i].cell, z[j].cell)).toBeGreaterThanOrEqual(GRID_KM - 1e-6)
      if (z[i].role !== 'calibration') for (const r of refs) expect(kmBetween(z[i].cell, r)).toBeGreaterThanOrEqual(HALF_GRID_KM - 1e-6)
    }
  })

  it('fills the gap where the most uncovered people are', () => {
    const z = design(base, { n: 4, season: 'year' }).find((q) => q.role === 'exposure')!
    expect(z.covers.map((c) => c.name)).toContain('Middle')
    expect(z.covers.map((c) => c.name)).not.toContain('West big') // already beside a reference station
  })

  it('puts a source-side node downwind of the mine and prefers a square with a school', () => {
    // the wind is from the west, so air moves from the mine to the east of it
    const z = design(base, { n: 12, season: 'year' }).find((q) => q.role === 'source')!
    expect(z.cell.lng).toBeGreaterThan(mine.lng)
    expect(z.upwind[0].name).toBe('Rajpura Coal Mine')
    expect(z.upwind[0].km).toBeGreaterThanOrEqual(0.5)
    expect(z.upwind[0].km).toBeLessThanOrEqual(3)
    expect(z.sensitive.map((s) => s.name)).toContain('Mine school')
    // wind from the east: the downwind side is the west of the mine
    const w = design({ ...base, wind: roseFrom(90) }, { n: 12, season: 'year' }).find((q) => q.role === 'source')!
    expect(w.cell.lng).toBeLessThan(mine.lng)
  })

  it('has no source-side node without a wind rose or a source', () => {
    expect(design({ ...base, wind: null }, { n: 12, season: 'year' }).some((q) => q.role === 'source')).toBe(false)
    expect(design({ ...base, sources: [] }, { n: 12, season: 'year' }).some((q) => q.role === 'source')).toBe(false)
  })

  it('skips squares in a mine outline or water', () => {
    const g = makeGrid(area)
    markGrid(g, { water: [], mine: [box(86.14, 23.03, 86.16, 23.05)], roads: [] })
    const z = design({ ...base, cells: g.cells }, { n: 4, season: 'year' })
    expect(z.every((q) => !q.cell.mine && !q.cell.water)).toBe(true)
  })

  it('is the same on every run, and nearly the same when the grid origin moves', () => {
    const a = design(base, { n: 12, season: 'year' })
    const b = design(base, { n: 12, season: 'year' })
    expect(a.map((z) => z.cell.id)).toEqual(b.map((z) => z.cell.id))
    const s = design({ ...base, cells: makeGrid(area, { x: 0.5, y: 0.5 }).cells }, { n: 12, season: 'year' })
    expect(s.map((z) => z.role)).toEqual(a.map((z) => z.role))
    for (let i = 0; i < a.length; i++) expect(kmBetween(a[i].cell, s[i].cell)).toBeLessThan(GRID_KM) // same area, within a grid width
  })
})

describe('the checklist and file', () => {
  const grid = makeGrid(area)
  const places: Place[] = [{ name: 'Town', kind: 'town', pop: 10000, lng: 86.04, lat: 23.02 }]
  const refs: NamedPoint[] = [{ name: 'Reference A', lng: 86.2, lat: 23.1 }]
  const inp: PlanInput = { cells: grid.cells, places, monitors: refs, references: refs, sources: [{ name: 'Mine', lng: 86.12, lat: 23.12 }], sensitive: [{ kind: 'hospital', name: 'City hospital', lng: 86.135, lat: 23.12 }], wind: roseFrom(270) }
  const zones = design(inp, { n: 3, season: 'winter' })

  it('says why each zone is there and names a source for every line', () => {
    for (const z of zones) for (const g of checklist(z, 'winter')) for (const it of g.items) expect(it.ref.length).toBeGreaterThan(3)
    const cal = checklist(zones[0], 'winter')[0].items.map((i) => i.text).join(' ')
    expect(cal).toContain('Reference A')
    const src = zones.find((z) => z.role === 'source')!
    const why = checklist(src, 'winter')[0].items.map((i) => i.text).join(' | ')
    expect(why).toContain('Mine')
    expect(why).toContain('hospital')
    expect(checklist(src, 'winter').flatMap((g) => g.items.map((i) => i.text)).join(' ')).toContain('upwind side')
  })

  it('writes a file that says what it is', () => {
    const csv = toCsv(zones, 'Dhanbad district', 'winter', 'Made on the map')
    expect(csv).toContain('Breathe London')
    expect(csv).toContain('Direction only')
    expect(csv).toContain('Beijing')
    expect(csv.split('\n').filter((l) => /^\d+,/.test(l))).toHaveLength(zones.length)
  })
})
