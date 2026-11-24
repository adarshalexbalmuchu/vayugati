import { describe, expect, it } from 'vitest'
import {
  advance,
  boxSizeM,
  compassName,
  decodeTerrain,
  heightAt,
  imageUV,
  hourLabel,
  insideBox,
  nowIndex,
  parseHourly,
  toScene,
  windAtHeight,
  windVector,
  type TerrainMeta,
} from './airScene'

const meta: TerrainMeta = { west: 86.18, south: 23.6, east: 86.66, north: 23.92, cols: 3, rows: 2, minM: 100, maxM: 400 }

describe('box geometry', () => {
  it('measures the Dhanbad-Jharia box at about 48 km by 35 km', () => {
    const { widthM, depthM } = boxSizeM(meta)
    expect(widthM / 1000).toBeGreaterThan(47)
    expect(widthM / 1000).toBeLessThan(49)
    expect(depthM / 1000).toBeGreaterThan(35)
    expect(depthM / 1000).toBeLessThan(36)
  })

  it('puts the centre at the origin, east on +x and south on +z', () => {
    const c = toScene(meta, 86.42, 23.76)
    expect(Math.abs(c.x)).toBeLessThan(1)
    expect(Math.abs(c.z)).toBeLessThan(1)
    expect(toScene(meta, 86.5, 23.76).x).toBeGreaterThan(0)
    expect(toScene(meta, 86.42, 23.7).z).toBeGreaterThan(0)
  })

  it('knows what is inside', () => {
    expect(insideBox(meta, 86.43, 23.8)).toBe(true)
    expect(insideBox(meta, 87, 23.8)).toBe(false)
  })
})

describe('terrain', () => {
  // row 0 is the north row: [100, 200, 300] north, [200, 300, 400] south
  const buf = new Int16Array([1000, 2000, 3000, 2000, 3000, 4000]).buffer
  const g = decodeTerrain(buf, meta)

  it('decodes decimetres to metres', () => {
    expect(Array.from(g.h)).toEqual([100, 200, 300, 200, 300, 400])
  })

  it('rejects a file of the wrong size', () => {
    expect(() => decodeTerrain(new Int16Array(5).buffer, meta)).toThrow()
  })

  it('reads the corners and the middle', () => {
    expect(heightAt(g, -g.widthM / 2, -g.depthM / 2)).toBeCloseTo(100) // north-west
    expect(heightAt(g, g.widthM / 2, g.depthM / 2)).toBeCloseTo(400) // south-east
    expect(heightAt(g, 0, 0)).toBeCloseTo(250) // average of the four middle-column values
  })

  it('returns the nearest edge outside the box', () => {
    expect(heightAt(g, -1e7, -1e7)).toBeCloseTo(100)
  })
})

describe('wind', () => {
  it('blows north wind towards the south and west wind towards the east', () => {
    const n = windVector(5, 0)
    expect(n.x).toBeCloseTo(0)
    expect(n.z).toBeCloseTo(5)
    const w = windVector(5, 270)
    expect(w.x).toBeCloseTo(5)
    expect(w.z).toBeCloseTo(0)
  })

  it('keeps the speed', () => {
    const v = windVector(3.7, 123)
    expect(Math.hypot(v.x, v.z)).toBeCloseTo(3.7)
  })

  it('uses the 10 m wind near the ground, the 100 m wind high up, and a blend between', () => {
    const w = { speed10: 2, dir10: 0, speed100: 6, dir100: 0 }
    expect(windAtHeight(w, 0).z).toBeCloseTo(2)
    expect(windAtHeight(w, 300).z).toBeCloseTo(6)
    expect(windAtHeight(w, 55).z).toBeCloseTo(4)
  })

  it('wraps a point that leaves the box to the other side', () => {
    const p = { x: 990, z: 0 }
    advance(p, { x: 10, z: 0 }, 2, 2000, 1000)
    expect(p.x).toBeCloseTo(-990)
  })

  it('names compass points', () => {
    expect(compassName(0)).toBe('N')
    expect(compassName(337)).toBe('NNW')
    expect(compassName(270)).toBe('W')
    expect(compassName(-90)).toBe('W')
    expect(compassName(359)).toBe('N')
  })
})

describe('hourly weather', () => {
  const raw = {
    time: ['2026-11-24T05:00', '2026-11-24T06:00', '2026-11-24T07:00'],
    wind_speed_10m: [1, 1.65, null],
    wind_direction_10m: [10, 357, 5],
    wind_speed_100m: [3, 3.2, 4],
    wind_direction_100m: [20, 15, 10],
    boundary_layer_height: [100, 115, 300],
    temperature_2m: [14, 13, 14],
  }

  it('drops hours with missing wind and keeps the mixing height', () => {
    const hrs = parseHourly(raw)
    expect(hrs).toHaveLength(2)
    expect(hrs[1].blh).toBe(115)
  })

  it('picks the hour at or before now', () => {
    const hrs = parseHourly(raw)
    expect(nowIndex(hrs, '2026-11-24T06:40')).toBe(1)
    expect(nowIndex(hrs, '2026-11-24T04:10')).toBe(0)
  })

  it('writes a short readable hour', () => {
    expect(hourLabel('2026-11-24T06:00')).toBe('Tue 6 am')
    expect(hourLabel('2026-11-24T12:00')).toBe('Tue 12 pm')
    expect(hourLabel('2026-11-24T00:00')).toBe('Tue 12 am')
  })
})

describe('picture mapping', () => {
  const bbox: [number, number, number, number] = [86.05, 23.55, 86.6, 23.95]

  it('maps the picture corners to 0 and 1', () => {
    expect(imageUV(bbox, 86.05, 23.55)).toEqual({ u: 0, v: 0 })
    const ne = imageUV(bbox, 86.6, 23.95)
    expect(ne.u).toBeCloseTo(1)
    expect(ne.v).toBeCloseTo(1)
  })

  it('puts north higher than south and east further right', () => {
    const a = imageUV(bbox, 86.3, 23.6)
    const b = imageUV(bbox, 86.4, 23.9)
    expect(b.v).toBeGreaterThan(a.v)
    expect(b.u).toBeGreaterThan(a.u)
  })

  it('keeps the scene box inside the picture', () => {
    for (const [lo, la] of [[86.12, 23.6], [86.6, 23.92], [86.12, 23.92], [86.6, 23.6]]) {
      const { u, v } = imageUV(bbox, lo, la)
      expect(u).toBeGreaterThanOrEqual(0)
      expect(u).toBeLessThanOrEqual(1)
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThanOrEqual(1)
    }
  })
})
