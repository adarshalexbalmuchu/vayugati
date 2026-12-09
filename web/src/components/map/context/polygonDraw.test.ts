import { describe, expect, it } from 'vitest'
import { crossesAfter, crossesWhenClosed } from './polygonDraw'
import type { Pt } from '../../../lib/drawnShape'

describe('drawing a polygon corner by corner', () => {
  const square: Pt[] = [[0, 0], [1, 0], [1, 1]]

  it('lets the next corner go anywhere that does not cross an earlier line', () => {
    expect(crossesAfter(square, [0, 1])).toBe(false)
    expect(crossesAfter([], [5, 5])).toBe(false)
    expect(crossesAfter([[0, 0]], [1, 1])).toBe(false)
  })

  it('refuses a corner whose line would cross an earlier one', () => {
    // from (1,1) to (0.5,-1) cuts through the first side (0,0)-(1,0)
    expect(crossesAfter(square, [0.5, -1])).toBe(true)
  })

  it('does not count the line it starts from as a crossing', () => {
    expect(crossesAfter(square, [1, 2])).toBe(false)
  })

  it('closes a plain shape, and refuses to close one whose last line would cross', () => {
    expect(crossesWhenClosed([[0, 0], [1, 0], [1, 1], [0, 1]])).toBe(false)
    // a bow tie: closing (0,1)->(0,0) is fine, but (1,1)->(0,0) from this order crosses (1,0)-(0,1)
    expect(crossesWhenClosed([[0, 0], [1, 0], [0, 1], [1, 1]])).toBe(true)
  })
})
