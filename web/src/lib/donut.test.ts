import { describe, expect, it } from 'vitest'
import { ringSlice, ringSlices } from './donut'

/** every point a path names */
const points = (d: string) => [...d.matchAll(/[ML] (\S+) (\S+)|A \S+ \S+ 0 \d \d (\S+) (\S+)/g)].map((m) => [Number(m[1] ?? m[3]), Number(m[2] ?? m[4])])

describe('ring chart slices', () => {
  it('keeps every point on the ring’s own edges, however thin the slice', () => {
    for (const d of ringSlices([612, 300, 80, 4, 2, 1, 1]) as string[]) {
      for (const [x, y] of points(d)) {
        const r = Math.hypot(x - 50, y - 50)
        expect(Math.min(Math.abs(r - 46), Math.abs(r - 30))).toBeLessThan(0.01)
      }
    }
  })

  it('joins up: each slice starts where the one before it ended, and the last ends at the top', () => {
    const slices = ringSlices([50, 30, 20]) as string[]
    const start = (d: string) => points(d)[0]
    const end = (d: string) => points(d)[1]
    expect(start(slices[0])).toEqual([50, 4])
    expect(start(slices[1])).toEqual(end(slices[0]))
    expect(start(slices[2])).toEqual(end(slices[1]))
    expect(end(slices[2])).toEqual([50, 4])
  })

  it('draws one value as a whole ring and nothing for nothing', () => {
    expect(ringSlices([5, 0])[1]).toBeNull()
    const whole = ringSlice(0, 1)
    expect(points(whole)[0]).toEqual([50, 4])
    expect(whole).toContain('0 1 1') // the long way round
    expect(ringSlices([])).toEqual([])
  })
})
