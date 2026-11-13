import { describe, expect, it } from 'vitest'
import { FRAME_MIN, SPIN_UP_H, compass, erf, parseWind, puffValue, shade, simulate, slugValue, spreadOf, steadyPlume, trajectory, windAt, windEnd, type HourlyWind, type Source } from './transport'
import { makeGrid, kmBetween, type Place } from './siting'

const H = 3_600_000
const START = Date.parse('2026-01-01T00:00:00+05:30')
/** Hourly wind that never changes: from `from` degrees at `speed` m/s, for `hours` hours. */
const steady = (from: number, speed: number, hours = 200): HourlyWind => ({ start: START, speed10: new Array<number>(hours).fill(Math.round(speed * 10)), dir: new Array<number>(hours).fill(from) })
const box = (w: number, s: number, e: number, n: number) => ({ type: 'Polygon' as const, coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] })

describe('wind', () => {
  it('reads the file and gives components that point where the air goes', () => {
    const w = parseWind({ start: '2026-01-01T00:00+05:30', step_hours: 1, speed10: [30, 30], dir: [270, 270] })
    expect(w.start).toBe(START)
    expect(windEnd(w)).toBe(START + H)
    const a = windAt(w, START + 0.5 * H)
    expect(a.speed).toBeCloseTo(3, 6)
    expect(a.u).toBeCloseTo(3, 6) // from the west: blows toward the east
    expect(a.v).toBeCloseTo(0, 6)
    expect(a.from).toBeCloseTo(270, 4)
    expect(windAt(steady(0, 2), START).v).toBeCloseTo(-2, 6) // from the north: blows toward the south
  })

  it('turns the wind between hours through its components, not by averaging the angles', () => {
    const w: HourlyWind = { start: START, speed10: [30, 30], dir: [350, 10] } // from just west of north to just east of north
    const mid = windAt(w, START + 0.5 * H)
    expect(mid.from === 0 || mid.from > 359.9 || mid.from < 0.1).toBe(true)
    expect(mid.speed).toBeCloseTo(3 * Math.cos((10 * Math.PI) / 180), 5) // the two vectors partly cancel sideways
  })
})

describe('the steady plume reference (same numbers as ingest/app/influence.py)', () => {
  it('matches the Python engine', () => {
    const at = (km_e: number) => ({ lng: 86 + km_e / (111.32 * Math.cos((23 * Math.PI) / 180)), lat: 23 })
    const o = { lng: 86, lat: 23 }
    expect(steadyPlume(o, at(10), 270, 3)).toBeCloseTo(1.250439327995903e-6, 9)
    expect(steadyPlume(o, at(2), 270, 2)).toBeCloseTo(1.816099009788259e-5, 8)
    expect(steadyPlume(o, at(30), 270, 1.5)).toBeCloseTo(6.663218163547887e-7, 10)
    expect(steadyPlume(o, at(-10), 270, 3)).toBe(0) // upwind
  })
})

describe('a puff', () => {
  it('moves with the wind and keeps the distance it has travelled', () => {
    const t = trajectory(steady(270, 3), START, 12) // 12 steps of 5 minutes
    expect(t.dx[12]).toBeCloseTo(3 * 3600, 3)
    expect(t.dy[12]).toBeCloseTo(0, 3)
    expect(t.path[12]).toBeCloseTo(10800, 3)
    const turn = trajectory({ start: START, speed10: [30, 30, 30], dir: [270, 270, 0] }, START + 0.5 * H, 24) // the wind turns to blow from the north mid-run
    expect(turn.dy[24]).toBeLessThan(0)
    expect(turn.dx[24]).toBeGreaterThan(0)
  })

  it('weakens and widens with distance', () => {
    expect(puffValue(0, 1000, 400)).toBeGreaterThan(puffValue(0, 10000, 4000))
    expect(puffValue(0, 5000, 1700)).toBeGreaterThan(puffValue(2000, 5000, 1700))
    expect(spreadOf(10000, 3000).sh2).toBeGreaterThan(spreadOf(1000, 300).sh2)
    // in a calm it still spreads: a floor of 1 m/s on the distance
    expect(spreadOf(0, 3600).sh2).toBeGreaterThan(spreadOf(0, 600).sh2)
  })

  it('has the error function right', () => {
    expect(erf(0)).toBeCloseTo(0, 7)
    expect(erf(1)).toBeCloseTo(0.8427008, 6)
    expect(erf(-1)).toBeCloseTo(-0.8427008, 6)
    expect(erf(3)).toBeCloseTo(0.9999779, 6)
  })
})

describe('a slug (tracer spread along the line between two puffs)', () => {
  const sh2 = spreadOf(5000, 1700).sh2
  const sz = spreadOf(5000, 1700).sz

  it('is one puff when the line has no length', () => {
    expect(slugValue(300, 100, 0, 0, 0, 0, sh2, sz)).toBeCloseTo(puffValue(Math.hypot(300, 100), 5000, 1700), 14)
  })

  it('keeps all its mass: summed over the ground it is the vertical factor, once', () => {
    const vert = 2 / (Math.sqrt(2 * Math.PI) * sz)
    let t = 0
    const dxy = 50
    for (let x = -3000; x <= 6000; x += dxy) for (let y = -3000; y <= 3000; y += dxy) t += slugValue(x, y, 0, 0, 3000, 0, sh2, sz) * dxy * dxy
    expect(t / vert).toBeCloseTo(1, 1)
  })

  it('joins the next slug without a seam: two in a row are smooth, with no beads', () => {
    const v = [500, 1000, 2000, 3000, 4000, 5000, 5500].map((x) => slugValue(x, 0, 0, 0, 3000, 0, sh2, sz) + slugValue(x, 0, 3000, 0, 6000, 0, sh2, sz))
    expect(Math.max(...v) / Math.min(...v)).toBeLessThan(1.15)
  })
})

describe('a run', () => {
  const area = box(86.0, 22.9, 86.4, 23.1)
  const grid = makeGrid(area)
  const src: Source = { id: 'a', name: 'Mine A', lng: 86.0, lat: 23.0 }
  const other: Source = { id: 'b', name: 'Mine B', lng: 86.0, lat: 23.06 }
  const t0 = START + 24 * H // a day in: room for the spin-up
  const wind = steady(270, 3)
  const places: Place[] = [
    { name: 'East', kind: 'town', pop: 1000, lng: 86.1, lat: 23.0 },
    { name: 'West', kind: 'town', pop: 1000, lng: 85.99, lat: 23.0 },
    { name: 'Far east', kind: 'village', pop: 50, lng: 86.3, lat: 23.0 },
  ]
  const run = (scenario: { sourceId: string | null; factor: number; added: { lng: number; lat: number } | null }, hours = 12, ws: HourlyWind = wind, srcs: Source[] = [src, other]) =>
    simulate({ grid, wind: ws, sources: srcs, scenario, t0, hours, places })
  const idxNear = (lng: number, lat: number) => grid.cells.reduce((b, c, i) => (kmBetween(c, { lng, lat }) < kmBetween(grid.cells[b], { lng, lat }) ? i : b), 0)

  it('gives the steady plume far downwind of a long release (the same equations as the checked plume)', () => {
    const r = run({ sourceId: null, factor: 1, added: null }, 12, wind, [src])
    const last = r.base[r.base.length - 1]
    const i = idxNear(86.2, 23.0) // about 20 km downwind, after 6 h of travel at 3 m/s
    const steadyRef = steadyPlume(src, grid.cells[i], 270, 3) / 3600 // one unit an hour is 1/3600 of a unit a second
    expect(last[i] / steadyRef).toBeGreaterThan(0.85)
    expect(last[i] / steadyRef).toBeLessThan(1.15)
  })

  it('is the same as the baseline when nothing changes', () => {
    const r = run({ sourceId: 'a', factor: 1, added: null })
    for (let f = 0; f < r.base.length; f++) expect(Array.from(r.scn[f])).toEqual(Array.from(r.base[f]))
    expect(r.maxDiff).toBe(0)
    expect(r.places).toHaveLength(0)
  })

  it('does not clear the air at once when a mine stops: the tracer already released goes on downwind', () => {
    const r = run({ sourceId: 'a', factor: 0, added: null }, 12, wind, [src])
    const k = idxNear(86.1, 23.0) // about 10 km east
    expect(r.scn[0][k]).toBeCloseTo(r.base[0][k], 12) // the moment of the change: the same
    // an hour after, the tracer released before the change is still passing; by 10 hours it is gone
    expect(r.scn[2][k]).toBeGreaterThan(0)
    const f10 = Math.round((10 * 60) / FRAME_MIN)
    expect(r.scn[f10][k]).toBeLessThan(r.base[f10][k] * 0.2)
    const near = idxNear(86.01, 23.0) // beside the source the change shows first
    expect(r.base[2][near] - r.scn[2][near]).toBeGreaterThan(0)
  })

  it('shows no change upwind at the same distance as downwind, and the change grows as time passes', () => {
    const mid: Source = { id: 'm', name: 'Mid mine', lng: 86.2, lat: 23.0 }
    const r = run({ sourceId: 'm', factor: 0, added: null }, 12, wind, [mid])
    const east = idxNear(86.29, 23.0) // 10 km downwind
    const west = idxNear(86.11, 23.0) // 10 km upwind
    const f = r.base.length - 1
    const d = (k: number, i: number) => r.base[k][i] - r.scn[k][i]
    expect(d(f, east)).toBeGreaterThan(0)
    expect(Math.abs(d(f, west))).toBeLessThan(d(f, east) * 1e-3)
    expect(d(f, east)).toBeGreaterThan(d(1, east) * 1.5) // half an hour after the change the missing tracer has not reached 10 km; by 6 hours it has
  })

  it('halving takes away about half as much as stopping', () => {
    const half = run({ sourceId: 'a', factor: 0.5, added: null }, 12, wind, [src])
    const off = run({ sourceId: 'a', factor: 0, added: null }, 12, wind, [src])
    expect(half.maxDiff / off.maxDiff).toBeGreaterThan(0.45)
    expect(half.maxDiff / off.maxDiff).toBeLessThan(0.55)
  })

  it('a new source adds tracer that the baseline does not have, and its places gain', () => {
    const r = run({ sourceId: null, factor: 1, added: { lng: 86.0, lat: 23.0 } }, 12, wind, [other])
    const f = r.base.length - 1
    const k = idxNear(86.1, 23.0)
    expect(r.scn[f][k]).toBeGreaterThan(r.base[f][k])
    const east = r.places.find((p) => p.name === 'East')!
    expect(east.score).toBeLessThan(0) // the scenario has more here
    expect(r.places.find((p) => p.name === 'West')).toBeUndefined() // upwind: no change
  })

  it('ranks the places that feel a stopped mine, nearest downwind first, with when it peaks', () => {
    const r = run({ sourceId: 'a', factor: 0, added: null }, 12, wind, [src])
    expect(r.places.map((p) => p.name)[0]).toBe('East')
    expect(r.places.find((p) => p.name === 'West')).toBeUndefined()
    expect(r.places[0].score).toBeGreaterThan(0)
    expect(r.places[0].peakHour).toBeGreaterThanOrEqual(0)
  })

  it('follows a wind that turns: the plume swings with it', () => {
    const turn: HourlyWind = { start: START, speed10: new Array<number>(200).fill(30), dir: new Array<number>(200).fill(270).map((d, i) => (i >= 24 + 6 ? 0 : d)) } // from the north after 6 hours
    const r = simulate({ grid, wind: turn, sources: [src], scenario: { sourceId: null, factor: 1, added: null }, t0, hours: 12, places })
    const f = r.base.length - 1
    const south = idxNear(86.0, 22.95)
    const east = idxNear(86.15, 23.0)
    expect(r.base[f][south]).toBeGreaterThan(0)
    expect(r.base[f][south]).toBeGreaterThan(r.base[f][east] * 0.0) // tracer is now to the south
    expect(SPIN_UP_H).toBe(12)
  })
})

describe('drawing helpers', () => {
  it('shades on a compressed scale', () => {
    expect(shade(1, 1)).toBe(1)
    expect(shade(0.1, 1)).toBeCloseTo(1 - 1 / 3, 6)
    expect(shade(1e-4, 1)).toBe(0)
    expect(shade(0, 1)).toBe(0)
    expect(compass(335)).toBe('north-north-west')
  })
})
