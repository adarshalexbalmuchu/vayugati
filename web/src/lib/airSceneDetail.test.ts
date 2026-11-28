import { describe, expect, it } from 'vitest'
import { surfaceAt } from './airScene'
import { cellBox, cellsAround, groundPatch, LEVELS } from './airSceneDetail'
import { tileAt } from './airSceneAerial'
import { NEAR_IN_M, NEAR_OUT_M, nearNow } from './airSceneObjects'

describe('finer ground squares', () => {
  it('has squares that meet edge to edge and are a few hundred metres across', () => {
    const c = tileAt(86.43, 23.796, 16)
    const x = Math.floor(c.x)
    const y = Math.floor(c.y)
    const [w, s, e, n] = cellBox(x, y)
    expect(w).toBeLessThanOrEqual(86.43)
    expect(e).toBeGreaterThan(86.43)
    expect(s).toBeLessThanOrEqual(23.796)
    expect(n).toBeGreaterThan(23.796)
    expect((n - s) * 110574).toBeGreaterThan(450)
    expect((n - s) * 110574).toBeLessThan(650)
    expect(cellBox(x + 1, y)[0]).toBeCloseTo(e, 10)
    expect(cellBox(x, y + 1)[3]).toBeCloseTo(s, 10)
  })

  it('fetches the square being looked at first, then the eight round it', () => {
    const around = cellsAround(86.43, 23.796)
    const c = tileAt(86.43, 23.796, 16)
    expect(around).toHaveLength(9)
    expect(around[0]).toEqual({ x: Math.floor(c.x), y: Math.floor(c.y) })
  })
})

describe('levels of sharpness', () => {
  it('go from coarse and far to fine and near, each four times the one before', () => {
    for (let i = 1; i < LEVELS.length; i++) {
      const width = (n: number) => { const [w, , e] = cellBox(0, 0, LEVELS[n].zoom); return e - w }
      expect(width(i - 1) / width(i)).toBeCloseTo(4, 9)
      expect(LEVELS[i].within).toBeLessThan(LEVELS[i - 1].within)
      expect(LEVELS[i].keep).toBeGreaterThanOrEqual(9)
    }
  })
})

describe('a piece cut out of the ground', () => {
  const g = { meta: { cols: 4, rows: 4 } as never, h: Float32Array.from([0, 9, 2, 5, 3, 1, 8, 0, 6, 4, 0, 7, 2, 5, 3, 1]), widthM: 300, depthM: 300 }
  const corners = groundPatch(g, -70, -40, 90, 60)

  it('lies exactly on the ground as drawn, everywhere on it', () => {
    for (let i = 0; i < corners.length; i += 3) {
      const mid = [0, 1, 2].map((k) => (corners[i][k] + corners[i + 1][k] + corners[i + 2][k]) / 3)
      expect(mid[1]).toBeCloseTo(surfaceAt(g, mid[0], mid[2]), 4)
    }
  })

  it('covers the rectangle asked for, no more and no less', () => {
    let area = 0
    for (let i = 0; i < corners.length; i += 3) {
      const [a, b, c] = [corners[i], corners[i + 1], corners[i + 2]]
      area += Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])) / 2
    }
    expect(area).toBeCloseTo(160 * 100, 4)
  })
})

describe('near and far trees', () => {
  it('depends on distance, with a margin so that a block does not flicker between the two', () => {
    const between = (NEAR_IN_M + NEAR_OUT_M) / 2
    expect(nearNow(false, NEAR_IN_M - 1)).toBe(true)
    expect(nearNow(false, between)).toBe(false)
    expect(nearNow(true, between)).toBe(true)
    expect(nearNow(true, NEAR_OUT_M + 1)).toBe(false)
  })
})
