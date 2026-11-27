import { describe, expect, it, vi } from 'vitest'

vi.mock('../../../lib/maplibre', () => ({}))

import { labelPoint } from './districtMarks'

describe('where a district name goes', () => {
  it('is the middle of a square', () => {
    expect(labelPoint({ type: 'Polygon', coordinates: [[[0, 0], [2, 0], [2, 2], [0, 2], [0, 0]]] })).toEqual([1, 1])
  })

  it('stays inside a bent shape whose middle falls outside it', () => {
    // a "C" open to the right: the area-weighted middle lies in the gap
    const c = [[0, 0], [10, 0], [10, 2], [2, 2], [2, 8], [10, 8], [10, 10], [0, 10], [0, 0]]
    const p = labelPoint({ type: 'Polygon', coordinates: [c] })!
    expect(p[0]).toBeGreaterThan(0)
    expect(p[0]).toBeLessThan(2) // in the left bar, not in the gap
  })

  it('uses the largest piece of a district in several pieces', () => {
    const small = [[[20, 20], [21, 20], [21, 21], [20, 21], [20, 20]]]
    const big = [[[0, 0], [4, 0], [4, 4], [0, 4], [0, 0]]]
    expect(labelPoint({ type: 'MultiPolygon', coordinates: [small, big] })).toEqual([2, 2])
  })
})
