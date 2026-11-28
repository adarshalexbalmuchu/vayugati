import { describe, expect, it } from 'vitest'
import { CROWNS, crownGeometry, farCrownGeometry, seeded, treeShape } from './airSceneTrees'

describe('tree shapes', () => {
  it('repeats the same numbers for the same seed', () => {
    const a = seeded(5)
    const b = seeded(5)
    const first = [a(), a(), a()]
    expect([b(), b(), b()]).toEqual(first)
    expect(first.every((v) => v >= 0 && v < 1)).toBe(true)
  })

  it('builds each crown within its size, solid, with far crowns much lighter than near ones', () => {
    const far = farCrownGeometry().getAttribute('position').count / 3
    for (const c of CROWNS) {
      const geo = crownGeometry(c.seed, c.wide, c.tall)
      geo.computeBoundingSphere()
      expect(geo.boundingSphere!.radius).toBeLessThan(2)
      expect(geo.getAttribute('position').count / 3).toBe(far * 5)
    }
    expect(far).toBe(20)
  })

  it('keeps a tree about as tall as its canopy, with the crown reaching the top', () => {
    for (const h of [3, 6, 12, 22]) {
      const s = treeShape(h)
      expect(s.crownY + s.crownHalf).toBeCloseTo(h, 0)
      expect(s.trunkHeight).toBeLessThan(s.crownY)
    }
  })
})
