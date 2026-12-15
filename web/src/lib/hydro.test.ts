import { describe, expect, it } from 'vitest'
import { accKm2, cellOf, followDownstream, followUpstream, lngLatOf, rasterRegion, regionFlow, snapToStream, upstreamOf, type HydroGrid } from './hydro'

/** A 5 x 5 valley: columns 0-1 flow east, columns 3-4 flow west, column 2 flows south and ends at the bottom. */
function valley(exit: 'sink' | 'edge'): HydroGrid {
  const dir = new Uint8Array(25)
  for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) dir[r * 5 + c] = c < 2 ? 1 : c > 2 ? 5 : 3
  if (exit === 'sink') dir[4 * 5 + 2] = 0
  const acc = new Uint8Array(25)
  acc[2 * 5 + 2] = 40
  acc[3 * 5 + 2] = 60
  return { meta: { west: 85, north: 24, cellDeg: 0.01, ncol: 5, nrow: 5, snapKm2: 1, source: 'test' }, dir, acc }
}

describe('cell lookup', () => {
  it('maps a point to its cell and back', () => {
    const g = valley('sink')
    const cell = cellOf(g, 85.025, 23.975)
    expect(cell).toEqual({ r: 2, c: 2 })
    const [lng, lat] = lngLatOf(g, 2, 2)
    expect(lng).toBeCloseTo(85.025)
    expect(lat).toBeCloseTo(23.975)
    expect(cellOf(g, 84.9, 23.9)).toBeNull()
  })
})

describe('followDownstream', () => {
  it('runs along the valley to its end', () => {
    const d = followDownstream(valley('sink'), 0, 0)
    expect(d.cells.map((x) => [x.r, x.c])).toEqual([[0, 0], [0, 1], [0, 2], [1, 2], [2, 2], [3, 2], [4, 2]])
    expect(d.end).toBe('sink')
    expect(d.lengthKm).toBeGreaterThan(5)
  })

  it('says when the water leaves the grid', () => {
    expect(followDownstream(valley('edge'), 0, 4).end).toBe('edge')
  })
})

describe('followUpstream', () => {
  it('climbs the stream to where it falls under the threshold', () => {
    const u = followUpstream(valley('sink'), 4, 2, 10)
    expect(u.cells.map((x) => [x.r, x.c])).toEqual([[4, 2], [3, 2], [2, 2]])
    expect(u.lengthKm).toBeGreaterThan(1)
  })

  it('stays put when nothing above carries enough water', () => {
    expect(followUpstream(valley('sink'), 4, 2, 500).cells).toHaveLength(1)
  })
})

describe('upstreamOf', () => {
  it('collects every cell that drains through the point', () => {
    const u = upstreamOf(valley('sink'), 4, 2)
    expect(u.cells).toBe(25)
    expect(u.touchesEdge).toBe(true)
    expect(u.areaKm2).toBeGreaterThan(20)
  })

  it('collects only the cells above a point on the stream', () => {
    const u = upstreamOf(valley('sink'), 2, 2)
    expect(u.cells).toBe(15)
    expect(u.bounds.r1).toBe(2)
  })

  it('a hilltop cell has only itself upstream', () => {
    expect(upstreamOf(valley('sink'), 0, 0).cells).toBe(1)
  })
})

describe('snapToStream', () => {
  it('moves a click onto the nearby cell with the largest drainage', () => {
    const s = snapToStream(valley('sink'), 3, 0, 3)
    expect(s).toEqual({ r: 3, c: 2, snapped: true })
  })

  it('never moves a click to a stream it is not allowed to choose, such as one across the state edge', () => {
    const inside = (_r: number, c: number) => c < 2 // the stream in column 2 lies outside
    const s = snapToStream(valley('sink'), 3, 0, 3, inside)
    expect(s.c).toBeLessThan(2)
  })

  it('moves a click whose own cell is just outside to the nearest allowed ground', () => {
    const s = snapToStream(valley('sink'), 3, 0, 3, (_r, c) => c !== 0)
    expect(s.c).not.toBe(0)
  })

  it('leaves a click alone when no stream is near', () => {
    const g = valley('sink')
    g.acc.fill(0)
    expect(snapToStream(g, 3, 0, 3).snapped).toBe(false)
  })
})

describe('accKm2', () => {
  it('decodes the stored byte', () => {
    const g = valley('sink')
    expect(accKm2(g, 0, 0)).toBe(0)
    expect(accKm2(g, 3, 2)).toBeGreaterThan(accKm2(g, 2, 2))
  })
})

/** A 6 x 10 plain where every cell flows east; a stream (large drainage) runs along row 2. */
function plain(): HydroGrid {
  const dir = new Uint8Array(60).fill(1)
  const acc = new Uint8Array(60)
  for (let c = 0; c < 10; c++) acc[2 * 10 + c] = 120 // about 2^12 cells
  return { meta: { west: 85, north: 24, cellDeg: 0.01, ncol: 10, nrow: 6, snapKm2: 1, source: 'test' }, dir, acc }
}

describe('rasterRegion', () => {
  it('marks the cells whose centres are inside a ring', () => {
    const g = plain()
    // columns 4-6 (x 85.04 to 85.07), all rows
    const r = rasterRegion(g, [[[85.04, 24.0], [85.07, 24.0], [85.07, 23.94], [85.04, 23.94], [85.04, 24.0]]])
    expect(r).not.toBeNull()
    const w = r!.bounds.c1 - r!.bounds.c0 + 1
    expect(r!.bounds.c0).toBe(4)
    expect(r!.bounds.c1).toBe(6)
    expect(w).toBe(3)
    expect(r!.mask.every((v) => v === 1)).toBe(true)
  })

  it('returns null for an empty or off-grid ring', () => {
    expect(rasterRegion(plain(), [])).toBeNull()
    expect(rasterRegion(plain(), [[[80, 20], [81, 20], [81, 21], [80, 20]]])).toBeNull()
  })
})

describe('regionFlow', () => {
  const region = (g: HydroGrid) => rasterRegion(g, [[[85.04, 24.0], [85.07, 24.0], [85.07, 23.94], [85.04, 23.94], [85.04, 24.0]]])!

  it('finds the land to the west that sends its water in, and the stream that carries it', () => {
    const g = plain()
    const f = regionFlow(g, region(g), { minKm2: 1 })
    // columns 0-3 of every row flow east into the region: 4 x 6 cells
    expect(f.mask.reduce((a, v) => a + v, 0)).toBe(24)
    expect(f.bounds).toEqual({ r0: 0, r1: 5, c0: 0, c1: 3 })
    expect(f.inflowAreaKm2).toBeGreaterThan(20)
    expect(f.touchesEdge).toBe(true)
    // only the row-2 stream is big enough to count as a crossing
    expect(f.entries).toHaveLength(1)
    expect(f.entries[0]).toMatchObject({ r: 2, c: 3 })
    expect(f.exits).toHaveLength(1)
    expect(f.exits[0]).toMatchObject({ r: 2, c: 6 })
  })

  it('does not count land the water leaves for, or land beside the region that drains away', () => {
    const g = plain()
    const f = regionFlow(g, region(g), { minKm2: 1 })
    // nothing to the east of the region flows back in
    for (let r = 0; r < 6; r++) for (let c = 7; c < 10; c++) {
      const w = f.bounds.c1 - f.bounds.c0 + 1
      const k = c - f.bounds.c0
      expect(k >= w || f.mask[(r - f.bounds.r0) * w + k] !== 1).toBe(true)
    }
  })

  it('says nothing flows in when the region is at the top of the slope', () => {
    const g = plain()
    const top = rasterRegion(g, [[[85.0, 24.0], [85.02, 24.0], [85.02, 23.94], [85.0, 23.94], [85.0, 24.0]]])!
    const f = regionFlow(g, top, { minKm2: 1 })
    expect(f.inflowAreaKm2).toBe(0)
    expect(f.entries).toEqual([])
    expect(f.exits).toHaveLength(1)
  })

  it('counts water that leaves the region and comes back once, as inside', () => {
    // a U: row 0 flows east into column 4, which flows south to row 2, then west... build 3 x 5 grid by hand
    const dir = new Uint8Array(15)
    // row 0: E E S . .   row 1: . . S . .   row 2: W W W . .   (cells not mentioned stay 0)
    dir[0] = 1; dir[1] = 1; dir[2] = 3; dir[7] = 3; dir[12] = 5; dir[11] = 5
    const g: HydroGrid = { meta: { west: 85, north: 24, cellDeg: 0.01, ncol: 5, nrow: 3, snapKm2: 1, source: 'test' }, dir, acc: new Uint8Array(15) }
    // region: just cell (0,2) and (2,2)'s neighbours do not matter; take column 2 rows 0 and 2 as the region
    const mask = new Uint8Array(3 * 1)
    mask[0] = 1
    mask[2] = 1
    const f = regionFlow(g, { mask, bounds: { r0: 0, r1: 2, c0: 2, c1: 2 } }, { minKm2: 0 })
    const cells = f.mask.reduce((a, v) => a + v, 0)
    // (0,0) and (0,1) flow in on row 0; (1,2) is outside and flows to (2,2): 3 cells outside
    expect(cells).toBe(3)
  })
})
