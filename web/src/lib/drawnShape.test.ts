import { describe, expect, it } from 'vitest'
import { boxRing, parseShape, refusal, removeLoops, shapeText, tidy, touches, SHAPE_MAX_POINTS, type Pt } from './drawnShape'

const box = boxRing([86.5, 23.8], [86.4, 23.7])

describe('a drawn box or free shape', () => {
  it('makes a box from either pair of opposite corners', () => {
    expect(box).toEqual([[86.4, 23.7], [86.5, 23.7], [86.5, 23.8], [86.4, 23.8]])
  })

  it('refuses what is too small or too large, in plain words', () => {
    expect(refusal(box)).toBeNull()
    expect(refusal(boxRing([86.4, 23.7], [86.401, 23.8]))).toMatch(/too small/)
    expect(refusal(boxRing([85, 23], [86, 24]))).toMatch(/too large/)
    expect(refusal([[86, 23]])).toMatch(/not an area/)
  })

  it('travels in the address and back', () => {
    expect(parseShape(shapeText(box))).toEqual(box)
    expect(parseShape('86.4,23.7;x,1;2,3')).toBeNull()
    expect(parseShape(null)).toBeNull()
  })

  it('cuts off the loop a finger makes when it overshoots its start', () => {
    const overshoot: Pt[] = [[0, 0], [4, 0], [4, 4], [0, 4], [0, -0.5], [0.5, 0.5]]
    const out = removeLoops(overshoot)
    expect(out.some((p) => p[0] === 4 && p[1] === 4)).toBe(true)
    expect(out.some((p) => p[0] === 0.5 && p[1] === 0.5)).toBe(false) // the little loop is gone
    expect(removeLoops(out)).toEqual(out) // nothing crosses any more
  })

  it('thins a long trail to a manageable outline', () => {
    const trail: Pt[] = Array.from({ length: 500 }, (_, i) => {
      const a = (i / 500) * 2 * Math.PI
      return [86.4 + 0.05 * Math.cos(a), 23.7 + 0.05 * Math.sin(a)]
    })
    const out = tidy(trail)
    expect(out.length).toBeGreaterThan(8)
    expect(out.length).toBeLessThanOrEqual(SHAPE_MAX_POINTS)
    expect(refusal(out)).toBeNull()
  })

  it('knows what lies in it: a point, a line that crosses without a corner inside, a polygon that holds the whole shape', () => {
    expect(touches(box, { type: 'Point', coordinates: [86.45, 23.75] })).toBe(true)
    expect(touches(box, { type: 'Point', coordinates: [86.6, 23.75] })).toBe(false)
    expect(touches(box, { type: 'LineString', coordinates: [[86.3, 23.75], [86.6, 23.75]] })).toBe(true)
    expect(touches(box, { type: 'LineString', coordinates: [[86.3, 23.9], [86.6, 23.9]] })).toBe(false)
    expect(touches(box, { type: 'Polygon', coordinates: [[[86, 23], [87, 23], [87, 24], [86, 24], [86, 23]]] })).toBe(true)
  })
})
