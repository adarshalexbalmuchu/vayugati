import { describe, expect, it } from 'vitest'
import type { Feature, FeatureCollection } from 'geojson'
import type { NearData } from './nearSite'
import { analyseDownstream, analyseUpstream, checkBoundary, CORRIDOR_KM, corridorOf, ringProblem, townHit } from './waterUse'
import type { Geometry } from 'geojson'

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

// ---- towns tested by their boundary --------------------------------------------------------------------------------------------
const box = (w: number, s: number, e: number, n: number): [number, number][] => [[w, s], [e, s], [e, n], [w, n], [w, s]]
const town = (name: string, district: string, lng: number, lat: number) => pt(lng, lat, { name, district, kind: 'town', pop: 5000 })
const area = (name: string, district: string, ring: [number, number][]) => poly(ring, { name, district })
// at 23 N one degree of longitude is about 102.4 km, so 0.0045 degrees is about 0.46 km
const withTowns = (places: Feature[], areas: Feature[] | undefined): NearData => ({ ...data, places: fc(places), townAreas: areas ? fc(areas) : undefined })

describe('towns are tested by their boundary where they have one', () => {
  const places = [
    town('Crossed', 'D1', 86.03, 23.05), // centre 3 km east of the path, but the boundary runs across it
    town('Beside', 'D1', 86.012, 23.10), // centre 1.2 km east: outside the 1 km test by centre; the boundary is 0.46 km off
    town('Away', 'D1', 86.04, 23.12), // boundary 2.0 km off: not listed
    town('Unmapped', 'D1', 86.003, 23.14), // no boundary mapped: centre point 0.3 km off
    town('Unmapped far', 'D1', 86.02, 23.14), // no boundary mapped: centre point 2 km off
  ]
  const areas = [
    area('Crossed', 'D1', box(85.995, 23.04, 86.035, 23.06)),
    area('Beside', 'D1', box(86.0045, 23.095, 86.02, 23.105)),
    area('Away', 'D1', box(86.02, 23.115, 86.05, 23.125)),
  ]
  const r = analyseDownstream(path, withTowns(places, areas))
  const by = (n: string) => r.towns.find((t) => t.name === n)
  it('lists a town the path runs through, with a gap of 0, even when its centre is far from the path', () => {
    expect(by('Crossed')).toMatchObject({ how: 'through', offKm: 0 })
    expect(by('Crossed')!.alongKm).toBeCloseTo(4.4, 0) // the path meets the boundary at 23.04 N, 4.4 km along
  })
  it('lists a town whose boundary is within the corridor even when its centre is not, and gives the boundary gap', () => {
    expect(by('Beside')).toMatchObject({ how: 'near' })
    expect(by('Beside')!.offKm).toBe(0.5) // shown to 0.1 km
    // unrounded, against the spherical figure (111.195 km a degree, scaled by the cosine of the latitude)
    const exact = townHit(corridorOf(path), { type: 'Polygon', coordinates: [box(86.0045, 23.095, 86.02, 23.105)] })
    expect(exact!.km).toBeCloseTo(0.0045 * 111.195 * Math.cos((23.1 * Math.PI) / 180), 2)
  })
  it('leaves out a town whose boundary is further than the corridor', () => {
    expect(by('Away')).toBeUndefined()
  })
  it('keeps the centre point for a town with no boundary, and says so', () => {
    expect(by('Unmapped')).toMatchObject({ how: 'centre' })
    expect(by('Unmapped far')).toBeUndefined()
  })
  it('lists them in the order the water reaches them, each once', () => {
    expect(r.towns.map((t) => t.name)).toEqual(['Crossed', 'Beside', 'Unmapped'])
  })
  it('falls back to the centre point for every town when no boundaries are loaded', () => {
    const none = analyseDownstream(path, withTowns(places, undefined))
    expect(none.towns.map((t) => `${t.name}:${t.how}`)).toEqual(['Unmapped:centre'])
  })
  it('falls back to the centre point when a boundary is damaged', () => {
    const bad = withTowns(places, [area('Unmapped', 'D1', [[86, 23], [86.1, 23]] as [number, number][]), area('Beside', 'D1', [[Number.NaN, 23.1], [86, 23.1], [86, 23.2], [86, 23.1]] as [number, number][])])
    const out = analyseDownstream(path, bad)
    expect(out.towns.find((t) => t.name === 'Unmapped')?.how).toBe('centre')
    expect(out.towns.find((t) => t.name === 'Beside')).toBeUndefined() // centre 1.2 km away and its boundary cannot be used
  })
  it('keeps two towns of the same name in different districts apart', () => {
    const two = analyseDownstream(path, withTowns(
      [town('Twin', 'D1', 86.001, 23.03), town('Twin', 'D2', 86.4, 23.03)],
      [area('Twin', 'D1', box(85.999, 23.029, 86.003, 23.031)), area('Twin', 'D2', box(86.399, 23.029, 86.401, 23.031))],
    ))
    expect(two.towns).toHaveLength(1)
    expect(two.towns[0].how).toBe('through')
  })
  it('counts a path that starts inside a town as running through it', () => {
    const inside = analyseDownstream(path, withTowns([town('Start', 'D1', 86.0, 23.0)], [area('Start', 'D1', box(85.99, 22.99, 86.01, 23.01))]))
    expect(inside.towns[0]).toMatchObject({ how: 'through', offKm: 0, alongKm: 0 })
  })
  it('measures the gap on both sides of the 1 km line', () => {
    const c = corridorOf(path)
    expect(townHit(c, box(86.0095, 23.1, 86.02, 23.11).length ? { type: 'Polygon', coordinates: [box(86.0095, 23.1, 86.02, 23.11)] } : null)).not.toBeNull() // 0.97 km
    expect(townHit(c, { type: 'Polygon', coordinates: [box(86.0105, 23.1, 86.02, 23.11)] })).toBeNull() // 1.07 km
  })
})

// ---- holes, touching rings and damaged rings (the Dhanbad case) ------------------------------------------------------------------
// The first version merged to main rejected any outline whose holes touch the outer ring or whose rings meet at a vertex. Dhanbad's outline (a city of
// 1.16 million) has two such holes, so the city was never listed. Touching is normal in survey boundaries and must be accepted; a real fault must be reported.
type XY2 = [number, number]
const rect = (x1: number, y1: number, x2: number, y2: number): XY2[] => [[x1, y1], [x2, y1], [x2, y2], [x1, y2], [x1, y1]]
const polyOf = (...rings: XY2[][]): Geometry => ({ type: 'Polygon', coordinates: rings })
const c0 = corridorOf(path)

describe('town boundaries with holes, touching and damaged rings', () => {
  // an outline like Dhanbad's: an outer ring with one hole that shares an edge with it and one hole inside it
  const dhanbadLike = polyOf(rect(85.97, 23.04, 86.05, 23.12), rect(85.97, 23.05, 85.985, 23.07), rect(86.02, 23.08, 86.03, 23.09))
  it('accepts holes that share an edge or a corner with the outer ring', () => {
    expect(checkBoundary(dhanbadLike).problems).toEqual([])
    expect(checkBoundary(dhanbadLike).polys[0].holes).toHaveLength(2)
    expect(checkBoundary(polyOf(rect(0, 0, 1, 1), rect(0, 0, 0.5, 0.5))).problems).toEqual([]) // hole sharing a corner and two edges
  })
  it('lists the town the path runs through, as the first version could not', () => {
    expect(townHit(c0, dhanbadLike)).toMatchObject({ through: true, km: 0 })
  })
  it('does not count a path wholly inside a hole as running through the town', () => {
    const withHole = polyOf(rect(85.9, 22.9, 86.1, 23.3), rect(85.9985, 23.09, 86.0015, 23.11)) // a hole 0.33 km wide
    const inHole = corridorOf(path.filter((q) => q[1] >= 23.095 && q[1] <= 23.105)) // a path that starts and stays inside it
    const h = townHit(inHole, withHole)
    expect(h).toMatchObject({ through: false })
    expect(h!.km).toBeLessThan(0.2) // the hole's edge, about 0.17 km from the path
  })
  it('counts a path that touches a boundary along an edge as through', () => {
    expect(townHit(c0, polyOf(rect(86.0, 23.05, 86.02, 23.1)))).toMatchObject({ through: true, km: 0 })
  })
  it('finds the nearest point on a long edge, not only its vertices', () => {
    const h = townHit(c0, polyOf(rect(86.005, 22.9, 86.03, 23.3)))
    expect(h).toMatchObject({ through: false })
    expect(h!.km).toBeCloseTo(0.005 * 111.195 * Math.cos((23.1 * Math.PI) / 180), 2)
  })
  it('names what is wrong with a ring', () => {
    expect(ringProblem(rect(0, 0, 1, 1))).toBeNull()
    expect(ringProblem([[0, 0], [1, 1], [0, 0]])).toBe('short')
    expect(ringProblem(rect(0, 0, 1, 1).slice(0, -1).concat([[0.5, 0.5]]))).toBe('not closed')
    expect(ringProblem([[0, 0], [1, 0], [Number.NaN, 1], [0, 0]])).toBe('not a number')
    expect(ringProblem([[0, 0], [1, 1], [2, 2], [0, 0]])).toBe('no area')
    expect(ringProblem([[0, 0], [1, 1], [0, 1], [1, 0], [0, 0]])).toBe('crosses itself') // a bow tie
  })
  it('leaves out a polygon with a damaged outer ring, and reports it', () => {
    const bow = polyOf([[85.99, 23.08], [86.01, 23.12], [85.99, 23.12], [86.01, 23.08], [85.99, 23.08]])
    expect(checkBoundary(bow).polys).toHaveLength(0)
    expect(checkBoundary(bow).problems).toEqual(['outer ring crosses itself'])
    expect(townHit(c0, bow)).toBeNull() // so the town is tested by its centre point instead
  })
  it('keeps the polygon but leaves out a damaged hole or a hole outside the outer ring, and reports it', () => {
    const g = polyOf(rect(85.97, 23.04, 86.05, 23.12), rect(86.5, 23.5, 86.6, 23.6), [[85.98, 23.05], [85.99, 23.06], [85.98, 23.06]])
    const chk = checkBoundary(g)
    expect(chk.polys).toHaveLength(1)
    expect(chk.polys[0].holes).toHaveLength(0)
    expect(chk.problems).toEqual(['hole outside the outer ring', 'hole short'])
  })
  it('uses the centre point for a town whose boundary cannot be used, and says so', () => {
    const town = pt(86.003, 23.1, { name: 'Damaged', kind: 'town', district: 'D1', pop: 5000 })
    const bow = poly([[85.99, 23.08], [86.01, 23.12], [85.99, 23.12], [86.01, 23.08], [85.99, 23.08]], { name: 'Damaged', district: 'D1' })
    const r = analyseDownstream(path, { ...data, places: fc([town]), townAreas: fc([bow]) })
    expect(r.towns[0]).toMatchObject({ name: 'Damaged', how: 'centre' })
  })
  it('handles a path that crosses a town at a different orientation and place', () => {
    const east: [number, number][] = [[85.25, 23.35], [85.3, 23.35], [85.35, 23.35], [85.45, 23.35]]
    const h = townHit(corridorOf(east), polyOf(rect(85.33, 23.34, 85.37, 23.39)))
    expect(h).toMatchObject({ through: true, km: 0 })
    expect(h!.at).toBeGreaterThan(8) // 85.25 to 85.33 E at 23.35 N is about 8.2 km
    expect(h!.at).toBeLessThan(9)
  })
})

describe('distance to the continuous path, not to sampled points', () => {
  const empty: NearData = { places: fc([]), rivers: [fc([])], lakes: fc([]), dams: fc([]), protectedAreas: fc([]), blocks: fc([]), sites: [] }
  const withVillages = (vs: Feature[]): NearData => ({ ...empty, places: fc(vs) })
  it('lists a village beside the middle of a long piece between two vertices, with its true gap and place along the path', () => {
    const long: [number, number][] = [[86.0, 23.0], [86.0, 23.027]] // one piece about 3 km long: the old test measured to its two ends only
    const r = analyseDownstream(long, withVillages([pt(86.003, 23.0135, { name: 'Mid village', kind: 'village', pop: 10 })]))
    expect(r.villages).toHaveLength(1)
    expect(r.villages[0].offKm).toBeCloseTo(0.3, 1)
    expect(r.villages[0].alongKm).toBeCloseTo(1.5, 1)
  })
  it('measures beyond the end of the path to the end itself, not to an imagined extension', () => {
    const r = analyseDownstream(path, withVillages([pt(86.0, 23.2045, { name: 'Past the end', kind: 'village', pop: 10 }), pt(86.0, 23.215, { name: 'Too far past the end', kind: 'village', pop: 10 })]))
    expect(r.villages.map((v) => v.name)).toEqual(['Past the end'])
    expect(r.villages[0].alongKm).toBeCloseTo(r.pathKm, 0)
  })
  it('keeps the search box around every vertex: a bend that falls between thinned samples still counts', () => {
    // a path north along 86.00 E with a one-vertex bend 0.4 km east at 23.1 N (vertices every 0.05 km, so the thinned samples every 0.25 km can miss the bend)
    const bent: [number, number][] = []
    for (let i = 0; i <= 400; i++) { const lat = 23.0 + i * 0.00045; bent.push([i === 222 ? 86.004 : 86.0, lat]) }
    const village = pt(86.004 + 0.0088, 23.0 + 222 * 0.00045, { name: 'Beside the bend', kind: 'village', pop: 10 }) // about 0.9 km east of the bend
    const r = analyseDownstream(bent, withVillages([village]))
    expect(r.villages).toHaveLength(1)
    expect(r.villages[0].offKm).toBeLessThanOrEqual(1)
  })
  it('reports the same gap whichever way the vertices are sampled', () => {
    const dense = analyseDownstream(path, withVillages([pt(86.002, 23.0503, { name: 'V', kind: 'village', pop: 1 })]))
    const sparse = analyseDownstream([path[0], path[100], path[200]], withVillages([pt(86.002, 23.0503, { name: 'V', kind: 'village', pop: 1 })]))
    expect(sparse.villages[0].offKm).toBe(dense.villages[0].offKm)
    expect(sparse.villages[0].alongKm).toBeCloseTo(dense.villages[0].alongKm, 1)
  })
  it('keeps the 1 km limit exact: a village just inside the limit is listed (shown as 1.0 km), one just outside is not', () => {
    // the app\u2019s own flat-plane scale at 23.05 N: 1 km east is 1 / (cos(lat) x 111.32) degrees of longitude
    const perKm = 1 / (Math.cos((23.05 * Math.PI) / 180) * 111.32)
    const north: [number, number][] = [[86.0, 23.0], [86.0, 23.1]]
    const r = analyseDownstream(north, withVillages([
      pt(86.0 + 0.999 * perKm, 23.05, { name: 'Just inside', kind: 'village', pop: 1 }),
      pt(86.0 + 1.001 * perKm, 23.05, { name: 'Just outside', kind: 'village', pop: 1 }),
    ]))
    expect(r.villages.map((v) => v.name)).toEqual(['Just inside'])
    expect(r.villages[0].offKm).toBe(1)
  })
})
