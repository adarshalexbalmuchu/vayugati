import { describe, expect, it } from 'vitest'
import { landcoverAround } from './landcoverCount'

const classes = [{ value: 10, label: 'Tree cover', color: '#006400' }, { value: 40, label: 'Cropland', color: '#F096FF' }]
/** 10 x 10 pixels of 0.01 degree: the left half tree cover, the right half cropland, the bottom row no data. */
function picture() {
  const data = new Uint8ClampedArray(10 * 10 * 4)
  for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) {
    const i = (y * 10 + x) * 4
    const c = x < 5 ? [0, 100, 0] : [240, 150, 255]
    data.set([...c, y === 9 ? 0 : 255], i)
  }
  return { data, width: 10, height: 10 }
}
const box = { west: 85, east: 85.1, north: 24.1, south: 24 }

describe('landcoverAround', () => {
  it('counts the classes of the pixels inside the circle, as shares of those pixels', () => {
    const r = landcoverAround(picture(), box, classes, { lng: 85.05, lat: 24.06 }, 3)
    expect(r?.map((c) => c.label).sort()).toEqual(['Cropland', 'Tree cover'])
    const trees = r?.find((c) => c.label === 'Tree cover')?.pct ?? 0
    expect(trees).toBeGreaterThan(40)
    expect(trees).toBeLessThan(60)
    expect((r ?? []).reduce((a, c) => a + c.pct, 0)).toBeGreaterThan(99)
  })

  it('gives only the class there is when the circle sits inside one', () => {
    const r = landcoverAround(picture(), box, classes, { lng: 85.025, lat: 24.055 }, 0.5)
    expect(r).toEqual([{ label: 'Tree cover', color: '#006400', pct: 100 }])
  })

  it('returns null outside the picture or where there is no data', () => {
    expect(landcoverAround(picture(), box, classes, { lng: 86, lat: 20 }, 2)).toBeNull()
    expect(landcoverAround(picture(), box, classes, { lng: 85.05, lat: 24.005 }, 0.3)).toBeNull()
  })
})
