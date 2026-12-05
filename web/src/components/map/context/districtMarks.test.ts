import { describe, expect, it, vi } from 'vitest'

vi.mock('../../../lib/maplibre', () => ({}))

import { keepShaded, labelPoint, spreadLabels } from './districtMarks'

describe('where a district name goes', () => {
  it('is the middle of a square', () => {
    expect(labelPoint({ type: 'Polygon', coordinates: [[[0, 0], [2, 0], [2, 2], [0, 2], [0, 0]]] })).toEqual([1, 1])
  })

  it('stays inside a bent shape whose middle falls outside it', () => {
    // a "C" open to the right: the area-weighted middle lies in the gap
    const c = [[0, 0], [10, 0], [10, 2], [2, 2], [2, 8], [10, 8], [10, 10], [0, 10], [0, 0]]
    const p = labelPoint({ type: 'Polygon', coordinates: [c] })!
    expect(p[0]).toBeGreaterThan(0)
    expect(p[0]).toBeLessThan(2) // in the left bar, not in the gap
  })

  it('uses the largest piece of a district in several pieces', () => {
    const small = [[[20, 20], [21, 20], [21, 21], [20, 21], [20, 20]]]
    const big = [[[0, 0], [4, 0], [4, 4], [0, 4], [0, 0]]]
    expect(labelPoint({ type: 'MultiPolygon', coordinates: [small, big] })).toEqual([2, 2])
  })
})

/** A map that refuses additions until its style is in, as MapLibre does. */
function loadingMap() {
  const listeners = new Map<string, Set<() => void>>()
  const sources = new Set<string>()
  const layers = new Set<string>()
  let ready = false
  const need = () => { if (!ready) throw new Error('Style is not done loading.') }
  return {
    style: {},
    sources,
    layers,
    load() { ready = true; for (const f of [...(listeners.get('styledata') ?? [])]) f() },
    newStyle() { sources.clear(); layers.clear(); for (const f of [...(listeners.get('styledata') ?? [])]) f() },
    listening: () => [...listeners.values()].reduce((n, s) => n + s.size, 0),
    on(n: string, f: () => void) { if (!listeners.has(n)) listeners.set(n, new Set()); listeners.get(n)!.add(f) },
    off(n: string, f: () => void) { listeners.get(n)?.delete(f) },
    getSource: (id: string) => (sources.has(id) ? {} : undefined),
    getLayer: (id: string) => (layers.has(id) ? {} : undefined),
    addSource(id: string) { need(); sources.add(id) },
    addLayer(l: { id: string }) { need(); layers.add(l.id) },
  }
}

describe('shading the districts an answer names', () => {
  it('waits for a map that is still loading, without throwing', () => {
    const map = loadingMap()
    expect(() => keepShaded(map as never, () => [])).not.toThrow()
    expect(map.layers.size).toBe(0)
    map.load()
    expect(map.sources.size).toBe(1)
    expect(map.layers.size).toBe(2)
  })

  it('is drawn again when the background map is replaced, until it is stopped', () => {
    const map = loadingMap()
    map.load()
    const stop = keepShaded(map as never, () => [])
    expect(map.layers.size).toBe(2)
    map.newStyle()
    expect(map.layers.size).toBe(2)
    stop()
    expect(map.listening()).toBe(0)
    map.newStyle()
    expect(map.layers.size).toBe(0)
  })
})

describe('names of several districts on a small map', () => {
  const box = (x: number, y: number) => ({ x, y, w: 80, h: 20 })
  const after = (at: ReturnType<typeof box>[], area?: Parameters<typeof spreadLabels>[1]) =>
    spreadLabels(at, area).map(([dx, dy], i) => ({ ...at[i], x: at[i].x + dx, y: at[i].y + dy }))
  const touching = (moved: ReturnType<typeof box>[]) => moved.some((a, i) => moved.some((b, j) => j > i && Math.abs(a.x - b.x) < 80 && Math.abs(a.y - b.y) < 20))

  it('stay where they are when they are clear of each other', () => {
    expect(spreadLabels([box(0, 0), box(100, 0), box(0, 40)])).toEqual([[0, 0], [0, 0], [0, 0]])
  })

  it('move a later name off an earlier one, which stays', () => {
    expect(spreadLabels([box(0, 0), box(10, -4)])).toEqual([[0, 0], [0, -22]])
    expect(spreadLabels([box(0, 0), box(10, 4)])).toEqual([[0, 0], [0, 22]]) // a step up would still touch
  })

  it('leaves no two names touching, however close the districts are', () => {
    expect(touching(after([box(100, 100), box(120, 92), box(140, 105), box(110, 110), box(130, 98)]))).toBe(false)
  })

  it('does not carry a name out of the free part of the screen', () => {
    const area = { left: 0, top: 0, right: 360, bottom: 130 }
    const moved = after(Array.from({ length: 4 }, (_, i) => box(180 + i, 118)), area)
    expect(moved.every((b) => b.y + 10 <= 130 && b.y - 10 >= 0 && b.x - 40 >= 0 && b.x + 40 <= 360)).toBe(true)
    expect(touching(moved)).toBe(false)
  })

  it('never carries a name far from its district, even in a crowd', () => {
    const moves = spreadLabels(Array.from({ length: 30 }, () => box(180, 200)))
    expect(moves.every(([dx, dy]) => Math.abs(dx) <= 80 && Math.abs(dy) <= 66)).toBe(true)
  })
})
