import { describe, expect, it } from 'vitest'
import { clampRadius, radiusKm } from './circleDrag'

describe('circle drag radius', () => {
  it('measures the distance from the centre in km', () => {
    // 0.1 degree of latitude is about 11.06 km; 0.1 degree of longitude at 23.8 N is about 10.2 km
    expect(radiusKm(86, 23.8, 86, 23.9)).toBeCloseTo(11.06, 1)
    expect(radiusKm(86, 23.8, 86.1, 23.8)).toBeCloseTo(10.2, 1)
    expect(radiusKm(86, 23.8, 86, 23.8)).toBe(0)
  })
  it('keeps the radius between 2 and 30 km, in half kilometres', () => {
    expect(clampRadius(0.4)).toBe(2)
    expect(clampRadius(7.26)).toBe(7.5)
    expect(clampRadius(7.2)).toBe(7)
    expect(clampRadius(80)).toBe(30)
  })
})
