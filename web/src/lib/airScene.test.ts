import { describe, expect, it } from 'vitest'
import {
  advance,
  circleRing,
  nearestPlace,
  parseCircle,
  bboxOverlaps,
  boxSizeM,
  densifyRing,
  districtSlug,
  fromScene,
  heightRange,
  mercatorCanvasSize,
  maskAt,
  maskCentroid,
  maskFraction,
  rasterMask,
  tilePlacement,
  compassName,
  decodeTerrain,
  heightAt,
  surfaceAt,
  thinGrid,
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
  it('thins a large ground to fewer of its own points over the same box, and leaves a small one alone', () => {
    const g = { meta: { cols: 9, rows: 5, cellM: 10 } as never, h: Float32Array.from({ length: 45 }, (_, i) => i), widthM: 80, depthM: 40 }
    expect(thinGrid(g, 100)).toBe(g)
    const t = thinGrid(g, 15)
    expect([t.meta.cols, t.meta.rows, t.meta.cellM]).toEqual([5, 3, 20])
    expect([...t.h]).toEqual([0, 2, 4, 6, 8, 18, 20, 22, 24, 26, 36, 38, 40, 42, 44])
    expect([t.widthM, t.depthM]).toEqual([80, 40])
  })

  it('gives the height of the two flat triangles each cell is drawn as', () => {
    // one cell with only its south-east corner raised: the north-west triangle stays flat, the smooth value does not
    const g = { meta: { cols: 2, rows: 2 } as never, h: Float32Array.from([0, 0, 0, 40]), widthM: 100, depthM: 100 }
    expect(surfaceAt(g, 0, 0)).toBeCloseTo(0)
    expect(heightAt(g, 0, 0)).toBeCloseTo(10)
    expect(surfaceAt(g, 25, 25)).toBeCloseTo(20)
    expect(surfaceAt(g, 50, 50)).toBeCloseTo(40)
  })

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

describe('cutting to an outline', () => {
  const box: TerrainMeta = { west: 0, south: 0, east: 10, north: 10, cols: 11, rows: 11, minM: 0, maxM: 100 }
  const square = [[[2, 2], [8, 2], [8, 8], [2, 8], [2, 2]] as [number, number][]]

  it('fills the inside of an outline and leaves the outside', () => {
    const m = rasterMask(square, box, 100)
    expect(maskAt(m, box, 5, 5)).toBe(true)
    expect(maskAt(m, box, 1, 5)).toBe(false)
    expect(maskAt(m, box, 5, 9)).toBe(false)
    expect(maskAt(m, box, 20, 5)).toBe(false)
    expect(maskFraction(m)).toBeCloseTo(0.36, 1) // 6 x 6 out of 10 x 10
  })

  it('leaves a hole inside a ring empty, and fills a second separate ring', () => {
    const hole: [number, number][] = [[4, 4], [6, 4], [6, 6], [4, 6], [4, 4]]
    const apart: [number, number][] = [[9, 0.5], [9.8, 0.5], [9.8, 1.5], [9, 1.5], [9, 0.5]]
    const m = rasterMask([...square, hole, apart], box, 100)
    expect(maskAt(m, box, 5, 5)).toBe(false)
    expect(maskAt(m, box, 3, 3)).toBe(true)
    expect(maskAt(m, box, 9.4, 1)).toBe(true)
  })

  it('handles an outline that is not a rectangle', () => {
    const tri = [[[0, 0], [10, 0], [0, 10], [0, 0]] as [number, number][]] // lower-left half
    const m = rasterMask(tri, box, 200)
    expect(maskAt(m, box, 2, 2)).toBe(true)
    expect(maskAt(m, box, 8, 8)).toBe(false)
    expect(maskFraction(m)).toBeCloseTo(0.5, 1)
  })

  it('finds the middle of the filled part', () => {
    const m = rasterMask(square, box, 100) // 2..8 across and 2..8 up, so the middle is at the centre of the box
    const c = maskCentroid(m)
    expect(c?.fx).toBeCloseTo(0.5, 2)
    expect(c?.fy).toBeCloseTo(0.5, 2)
    const left = maskCentroid(rasterMask([[[0, 0], [4, 0], [4, 10], [0, 10], [0, 0]]], box, 100))
    expect(left?.fx).toBeCloseTo(0.2, 2)
    expect(maskCentroid(rasterMask([], box, 20))).toBeNull()
  })

  it('finds the lowest and highest ground only inside the outline', () => {
    const cells = new Int16Array(11 * 11)
    for (let r = 0; r < 11; r++) for (let k = 0; k < 11; k++) cells[r * 11 + k] = (k === 0 ? 9000 : 100 + k * 10) // a tall wall of ground on the left edge, outside the outline
    const g = decodeTerrain(cells.buffer, box)
    const m = rasterMask(square, box, 200)
    const r = heightRange(g, m)
    expect(r.max).toBeLessThan(200)
    expect(r.min).toBeGreaterThanOrEqual(12)
  })

  it('turns scene coordinates back into lon/lat', () => {
    const c = fromScene(meta, 0, 0)
    expect(c.lon).toBeCloseTo((meta.west + meta.east) / 2)
    expect(c.lat).toBeCloseTo((meta.south + meta.north) / 2)
    const p = toScene(meta, 86.3, 23.7)
    const q = fromScene(meta, p.x, p.z)
    expect(q.lon).toBeCloseTo(86.3)
    expect(q.lat).toBeCloseTo(23.7)
  })

  it('adds points along long edges and keeps the ends', () => {
    const out = densifyRing([{ x: 0, z: 0 }, { x: 1000, z: 0 }, { x: 1000, z: 300 }], 250)
    expect(out[0]).toEqual({ x: 0, z: 0 })
    expect(out[out.length - 1]).toEqual({ x: 1000, z: 300 })
    expect(out.length).toBe(4 + 2 + 1)
    for (let i = 0; i < out.length - 1; i++) expect(Math.hypot(out[i + 1].x - out[i].x, out[i + 1].z - out[i].z)).toBeLessThanOrEqual(250.001)
  })
})

describe('joining satellite pictures', () => {
  const bbox: [number, number, number, number] = [86, 23, 87, 24]

  it('sizes the picture to the shape of the area', () => {
    const s = mercatorCanvasSize(bbox, 1000)
    expect(s.h).toBe(1000) // a degree of latitude is taller than a degree of longitude on the map at 23 N
    expect(s.w).toBeGreaterThan(900)
    expect(s.w).toBeLessThan(1000)
    const wide = mercatorCanvasSize([86, 23, 87, 23.5], 1000)
    expect(wide.w).toBe(1000)
    expect(wide.h).toBeLessThan(600)
    const tall = mercatorCanvasSize([86, 23, 86.5, 24], 1000)
    expect(tall.h).toBe(1000)
    expect(tall.w).toBeLessThan(600)
  })

  it('puts a picture that covers the whole area over the whole canvas', () => {
    const p = tilePlacement(bbox, bbox, 800, 820)
    expect(p.x).toBeCloseTo(0)
    expect(p.y).toBeCloseTo(0)
    expect(p.w).toBeCloseTo(800)
    expect(p.h).toBeCloseTo(820)
  })

  it('puts a western half on the left and a northern half on top', () => {
    const west = tilePlacement(bbox, [86, 23, 86.5, 24], 800, 800)
    expect(west.x).toBeCloseTo(0)
    expect(west.w).toBeCloseTo(400)
    const north = tilePlacement(bbox, [86, 23.5, 87, 24], 800, 800)
    expect(north.y).toBeCloseTo(0)
    expect(north.h).toBeGreaterThan(400) // Mercator stretches towards the north, so the northern half of the latitudes is a bit more than half the height
    expect(north.h).toBeLessThan(410)
  })

  it('knows whether two areas overlap', () => {
    expect(bboxOverlaps(bbox, [86.5, 23.5, 88, 25])).toBe(true)
    expect(bboxOverlaps(bbox, [87, 23, 88, 24])).toBe(false)
  })
})

describe('district file names', () => {
  it('turns a district name into its file name', () => {
    expect(districtSlug('Ranchi')).toBe('ranchi')
    expect(districtSlug('Pashchimi Singhbhum')).toBe('pashchimi-singhbhum')
    expect(districtSlug('Saraikela-Kharsawan')).toBe('saraikela-kharsawan')
  })
})

describe('a circle as an area', () => {
  it('makes a closed ring whose points are all the radius from the centre', () => {
    const ring = circleRing(23.8, 86.4, 10)
    expect(ring[0]).toEqual(ring[ring.length - 1])
    for (const [lon, lat] of ring) {
      const dx = (lon - 86.4) * 111320 * Math.cos((23.8 * Math.PI) / 180)
      const dy = (lat - 23.8) * 110574
      expect(Math.hypot(dx, dy) / 1000).toBeCloseTo(10, 1)
    }
  })
  it('encloses the centre and not a point twice as far away', () => {
    const box: TerrainMeta = { west: 86.2, south: 23.6, east: 86.6, north: 24.0, cols: 2, rows: 2, minM: 0, maxM: 1 }
    const m = rasterMask([circleRing(23.8, 86.4, 10)], box, 400)
    expect(maskAt(m, box, 86.4, 23.8)).toBe(true)
    expect(maskAt(m, box, 86.4 + 0.2, 23.8)).toBe(false)
  })
  it('reads a circle from the address and keeps the radius between 2 and 30 km', () => {
    const q = (s: string) => new URLSearchParams(s)
    const get = (s: string) => (k: string) => q(s).get(k)
    expect(parseCircle(get('lat=23.8&lon=86.4&km=10'))).toEqual({ lat: 23.8, lon: 86.4, km: 10 })
    expect(parseCircle(get('lat=23.8&lon=86.4&km=500'))?.km).toBe(30)
    expect(parseCircle(get('lat=23.8&lon=86.4&km=0.1'))?.km).toBe(2)
    expect(parseCircle(get('lat=23.8&lon=86.4'))).toBeNull()
    expect(parseCircle(get('lat=abc&lon=86.4&km=5'))).toBeNull()
    expect(parseCircle(get('lat=99&lon=86.4&km=5'))).toBeNull()
  })
  it('finds the nearest place and its distance', () => {
    const places = [{ lng: 86.43, lat: 23.8, name: 'A' }, { lng: 85.3, lat: 23.35, name: 'B' }]
    const n = nearestPlace(places, 23.85, 86.43)
    expect(n?.place.name).toBe('A')
    expect(n?.km).toBeCloseTo(5.5, 0)
    expect(nearestPlace([], 23, 86)).toBeNull()
  })
})
