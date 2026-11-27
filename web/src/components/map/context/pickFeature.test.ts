import { describe, expect, it } from 'vitest'
import { pickFeature, townDrawn, REACH_MOUSE } from './pickFeature'

/** A stand-in map: screen pixels are the coordinates, and each thing drawn covers a square of half-width `r` around (x, y). */
function fakeMap(things: { layer: string; x: number; y: number; r: number; type?: string; name: string }[]) {
  const feature = (t: (typeof things)[number]) => ({
    layer: { id: t.layer },
    properties: { name: t.name },
    geometry: { type: t.type ?? 'Point', coordinates: [t.x, t.y] },
  })
  return {
    getLayer: (id: string) => (things.some((t) => t.layer === id) ? {} : undefined),
    project: ([x, y]: [number, number]) => ({ x, y }),
    queryRenderedFeatures: (q: [number, number] | [[number, number], [number, number]], o: { layers: string[] }) => {
      const [a, b] = Array.isArray(q[0]) ? (q as [[number, number], [number, number]]) : [q as [number, number], q as [number, number]]
      return things
        .filter((t) => o.layers.includes(t.layer) && t.x + t.r >= a[0] && t.x - t.r <= b[0] && t.y + t.r >= a[1] && t.y - t.r <= b[1])
        .map(feature)
    },
  } as unknown as Parameters<typeof pickFeature>[0]
}

const LAYERS = ['ctx-places-town', 'ctx-places-village', 'ctx-rivers-line', 'ctx-blocks-fill', 'ctx-districts-fill']
const area = { layer: 'ctx-districts-fill', x: 100, y: 100, r: 500, type: 'Polygon', name: 'district' }
const pick = (map: Parameters<typeof pickFeature>[0], x: number, y: number) => {
  const p = pickFeature(map, { x, y }, LAYERS, REACH_MOUSE)
  return p && `${p.id}:${p.feature.properties.name}`
}

describe('pickFeature', () => {
  it('takes a dot a few pixels away instead of the area under the pointer', () => {
    const map = fakeMap([{ layer: 'ctx-places-town', x: 100, y: 100, r: 5, name: 'Chaibasa' }, area])
    expect(pick(map, 110, 104)).toBe('ctx-places-town:Chaibasa')
    expect(pick(map, 140, 100)).toBe('ctx-districts-fill:district')
  })

  it('takes the nearest of two dots', () => {
    const map = fakeMap([
      { layer: 'ctx-places-village', x: 90, y: 100, r: 2, name: 'far' },
      { layer: 'ctx-places-village', x: 108, y: 100, r: 2, name: 'near' },
    ])
    expect(pick(map, 101, 100)).toBe('ctx-places-village:near')
  })

  it('reads a name label as its dot', () => {
    const map = fakeMap([{ layer: 'ctx-places-label-town', x: 100, y: 130, r: 8, name: 'Chaibasa' }, area])
    expect(pick(map, 100, 128)).toBe('ctx-places-town:Chaibasa')
  })

  it('reaches a thin line from close by, but a smaller distance than for dots', () => {
    const map = fakeMap([{ layer: 'ctx-rivers-line', x: 100, y: 100, r: 1, type: 'LineString', name: 'river' }, area])
    expect(pick(map, 105, 100)).toBe('ctx-rivers-line:river')
    expect(pick(map, 111, 100)).toBe('ctx-districts-fill:district')
  })

  it('prefers a thematic area over the district shading, and skips what is not allowed', () => {
    const map = fakeMap([area, { layer: 'ctx-blocks-fill', x: 100, y: 100, r: 50, type: 'Polygon', name: 'block' }])
    expect(pick(map, 100, 100)).toBe('ctx-blocks-fill:block')
    const outside = fakeMap([{ layer: 'ctx-places-town', x: 110, y: 100, r: 3, name: 'outside' }, area])
    const p = pickFeature(outside, { x: 100, y: 100 }, LAYERS, REACH_MOUSE, (f) => f.properties.name !== 'outside')
    expect(p?.id).toBe('ctx-districts-fill')
  })

  it('knows which town dots are drawn at a zoom', () => {
    expect(townDrawn(1_073_427, 7)).toBe(true)
    expect(townDrawn(17_560, 7)).toBe(false)
    expect(townDrawn(69_565, 8)).toBe(true)
    expect(townDrawn(17_560, 9)).toBe(false)
    expect(townDrawn(17_560, 9.5)).toBe(true)
  })

  it('picks a tiny site outline from close by, ahead of the broad area around it', () => {
    const map = fakeMap([area, { layer: 'ctx-brickyards', x: 100, y: 100, r: 2, type: 'Polygon', name: 'yard' }])
    const p = pickFeature(map, { x: 108, y: 100 }, [...LAYERS, 'ctx-brickyards'], REACH_MOUSE)
    expect(p?.feature.properties.name).toBe('yard')
  })

  it('gives nothing on empty ground', () => {
    expect(pick(fakeMap([]), 10, 10)).toBeNull()
  })
})
