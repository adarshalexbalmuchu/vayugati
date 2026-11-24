import { describe, expect, it } from 'vitest'
import { assembleGround, circleBox, tilesNeeded, type TileIndex } from './airSceneTiles'

// a small made-up grid: tiles of 4 x 4 cells, 0.4 degree each (so a cell is 0.1 degree), origin 80 E 30 N
const ix: TileIndex = { originLon: 80, originLat: 30, stepDeg: 0.4, cells: 4, tiles: [] }
const px = 0.1
/** every cell's height in decimetres is its global column + 100 * its global row, so any cell can be recognised */
function tile(r: number, c: number): Int16Array {
  const t = new Int16Array(16)
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) t[y * 4 + x] = c * 4 + x + 100 * (r * 4 + y)
  return t
}
const all = (): Map<string, Int16Array> => new Map([...Array(4).keys()].flatMap((r) => [...Array(4).keys()].map((c) => [`${r}_${c}`, tile(r, c)] as const)))

describe('ground from tiles', () => {
  it('names the tiles a box touches, row 0 at the north', () => {
    // 80.05-80.55 E is cells 0..4 (centres 80.05..80.45): tile columns 0 and 1; 29.65-29.95 N is rows 0..2: tile row 0
    const names = tilesNeeded(ix, { west: 80.04, east: 80.46, south: 29.64, north: 29.96 })
    expect(names.sort()).toEqual(['0_0', '0_1'])
  })

  it('joins cells exactly as they are when nothing is averaged', () => {
    const { meta, bin } = assembleGround(ix, all(), { west: 80.04, east: 80.46, south: 29.64, north: 29.96 })
    const h = new Int16Array(bin)
    expect(meta.cols * meta.rows).toBe(h.length)
    // first cell is global column 0, row 0 (centre 80.05 E, 29.95 N)
    expect(meta.west).toBeCloseTo(80.05, 6)
    expect(meta.north).toBeCloseTo(29.95, 6)
    expect(h[0]).toBe(0)
    // the cell to its right is global column 1; the one below is global row 1
    expect(h[1]).toBe(1)
    expect(h[meta.cols]).toBe(100)
    // the box ends on the last cell centre
    expect(meta.east).toBeCloseTo(80.05 + (meta.cols - 1) * px, 6)
    expect(meta.south).toBeCloseTo(29.95 - (meta.rows - 1) * px, 6)
  })

  it('averages blocks when the box has more cells than allowed, keeping the centre convention', () => {
    const box = { west: 80.04, east: 80.76, south: 29.24, north: 29.96 } // 8 x 8 cells
    const full = assembleGround(ix, all(), box)
    expect(full.meta.cols).toBe(8)
    const small = assembleGround(ix, all(), box, 16) // at most 16 cells: blocks of 2
    expect(small.meta.cols).toBe(4)
    expect(small.meta.rows).toBe(4)
    const h = new Int16Array(small.bin)
    // first block = global cells (0,0),(1,0),(0,1),(1,1): (0 + 1 + 100 + 101) / 4 = 50.5 -> 51 (rounded)
    expect(h[0]).toBe(51)
    // its centre is between cell 0 and cell 1 (80.10 E) and between row 0 and row 1 (29.90 N)
    expect(small.meta.west).toBeCloseTo(80.1, 6)
    expect(small.meta.north).toBeCloseTo(29.9, 6)
    expect(small.meta.cellM).toBeGreaterThan(full.meta.cellM ?? 0)
  })

  it('says so when a tile is missing', () => {
    const some = all()
    some.delete('0_1')
    expect(() => assembleGround(ix, some, { west: 80.04, east: 80.46, south: 29.64, north: 29.96 })).toThrow(/missing/)
  })

  it('makes the box around a circle a little bigger than the circle', () => {
    const b = circleBox(23.8, 86.4, 10)
    expect(b.north - 23.8).toBeCloseTo(10 / 110.574 + 0.004, 6)
    expect(86.4 - b.west).toBeGreaterThan(10 / 111.32 / Math.cos((23.8 * Math.PI) / 180))
  })
})
