import { describe, expect, it } from 'vitest'
import { boxInside, chooseAnchor, labelBox, labelSize } from './edgeLabels'

// a district drawn as a square 200 pixels a side, and one with a bite taken out of its right edge
const square: [number, number][][] = [[[0, 0], [200, 0], [200, 200], [0, 200], [0, 0]]]
const bitten: [number, number][][] = [[[0, 0], [200, 0], [200, 80], [90, 100], [200, 120], [200, 200], [0, 200], [0, 0]]]
const [w, h] = labelSize('Chirkunda', 11)
const place = (x: number, y: number, rings = square) => chooseAnchor([x, y], w, h, 11, rings)
const fits = (x: number, y: number, rings = square) => boxInside(labelBox([x, y], w, h, place(x, y, rings), 11), rings)

describe('where a town’s name goes in an open district', () => {
  it('stays below the dot where there is room', () => {
    expect(place(100, 100)).toBe('top')
  })

  it('moves inward at each edge, with the whole name inside', () => {
    expect(place(100, 195)).toBe('bottom') // near the foot: above the dot
    for (const [x, y] of [[6, 100], [194, 100], [100, 4], [194, 195], [6, 6]] as const) {
      expect(fits(x, y), `${x},${y} as ${place(x, y)}`).toBe(true)
    }
  })

  it('does not run across a piece of the border that pokes in', () => {
    expect(boxInside([60, 90, 130, 110], bitten)).toBe(false)
    expect(fits(60, 95, bitten)).toBe(true)
  })

  it('leaves it below when no side has room', () => {
    expect(chooseAnchor([5, 5], w, h, 11, [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]])).toBe('top')
  })

  it('allows for a long name wrapping', () => {
    expect(labelSize('Bandh Dih', 11)[1]).toBeLessThan(labelSize('Jamshedpur Notified Area Committee', 11)[1])
  })
})
