import { describe, expect, it } from 'vitest'
import { ELEVATION_COLORS, elevationRangeOf, elevationStops } from './elevationScale'

describe('elevationRangeOf', () => {
  it('uses the 2nd to 98th percentile, rounded outwards to 10 m', () => {
    expect(elevationRangeOf({ min: 111, p2: 162, p98: 619, max: 964 })).toEqual([160, 620])
  })

  it('never starts below sea level, and is at least 50 m wide', () => {
    expect(elevationRangeOf({ min: -14, p2: -5, p98: 370, max: 567 })).toEqual([0, 370])
    expect(elevationRangeOf({ min: 100, p2: 100, p98: 110, max: 120 })).toEqual([100, 150])
  })
})

describe('elevationStops', () => {
  it('spreads the colours evenly from the low to the high height', () => {
    const s = elevationStops(100, 800)
    expect(s).toHaveLength(ELEVATION_COLORS.length)
    expect(s[0]).toEqual([100, ELEVATION_COLORS[0]])
    expect(s[s.length - 1]).toEqual([800, ELEVATION_COLORS[ELEVATION_COLORS.length - 1]])
    expect(s[1][0] - s[0][0]).toBeCloseTo(100)
  })
})
