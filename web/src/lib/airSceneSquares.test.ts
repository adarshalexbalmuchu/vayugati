import { describe, expect, it } from 'vitest'
import { decodeSquare, squareBox, squaresNear, treesFromCells, unpack } from './airSceneSquares'

const shape = { squaresPerDeg: 100, treeCols: 4, treeRows: 2 }

/** A square file with one building (three corners) and the given tree cells. */
function file(cells: number[]): ArrayBuffer {
  const out = new ArrayBuffer(8 + 2 + 1 + 12 + cells.length)
  const v = new DataView(out)
  new Uint8Array(out).set([...'SQ01'].map((c) => c.charCodeAt(0)))
  v.setUint32(4, 1, true)
  v.setUint16(8, 32, true)
  v.setUint8(10, 3)
  ;[100, 200, 200, 0, 0, 200].forEach((step, i) => v.setInt16(11 + 2 * i, step, true))
  new Uint8Array(out, 23).set(cells)
  return out
}

describe('squares of buildings and trees', () => {
  it('reads heights, outlines and tree cells from a file', () => {
    const s = decodeSquare(file([0, 7, 0, 0, 0, 0, 0, 9]), '8643_2379', shape)
    expect(s.buildings).toEqual([[3.2, [86.4301, 23.7902, 86.4303, 23.7902, 86.4303, 23.7904]]])
    expect([...s.cells]).toEqual([0, 7, 0, 0, 0, 0, 0, 9])
  })

  it('refuses a file that is cut short or of another kind', () => {
    expect(() => decodeSquare(file([0, 0, 0, 0, 0, 0, 0, 0]).slice(0, 20), '8643_2379', shape)).toThrow()
    expect(() => decodeSquare(new TextEncoder().encode('<!doctype html>').buffer as ArrayBuffer, '8643_2379', shape)).toThrow()
  })

  it('unpacks a gzipped file and passes an unpacked one through', async () => {
    const plain = file([1, 2, 3, 4, 5, 6, 7, 8])
    const packed = await new Response(new Blob([plain]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()
    expect(new Uint8Array(await unpack(packed))).toEqual(new Uint8Array(plain))
    expect(await unpack(plain)).toBe(plain)
  })

  it('gives one wider tree where all four cells of a group have canopy, and one a cell elsewhere', () => {
    // south row 4 4 5 0, north row 6 8 0 0
    const trees = treesFromCells(Uint8Array.from([4, 4, 5, 0, 6, 8, 0, 0]), '8643_2379', shape)
    expect(trees.map((t) => [t[2], t[3]])).toEqual([[5, 1.7], [5, 1]])
    const [w, s, e, n] = squareBox('8643_2379', 100)
    expect(trees[0][0]).toBeCloseTo(w + (e - w) / 4, 9)
    expect(trees[0][1]).toBeCloseTo((s + n) / 2, 9)
  })

  it('asks for the listed squares near the point, the one under it first', () => {
    const listed = new Set(['8643_2379', '8644_2379', '8643_2380', '8660_2379'])
    expect(squaresNear(listed, 100, 86.4395, 23.795, 900)).toEqual(['8643_2379', '8644_2379', '8643_2380'])
    expect(squaresNear(listed, 100, 86.4305, 23.795, 100)).toEqual(['8643_2379'])
  })
})
