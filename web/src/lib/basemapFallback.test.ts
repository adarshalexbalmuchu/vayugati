import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FALLBACK_STYLE } from './basemaps'
import { fallBackWhenStyleFails, styleFallbacks, type BasemapStyle } from './basemapFallback'

/** A map that, like MapLibre with a style transform, will not swap away from a style that never loaded unless it is dropped first. */
function map() {
  const listeners = new Map<string, Set<(e: { sourceId?: string }) => void>>()
  const set: BasemapStyle[] = []
  let holding = true // the first style, which has not loaded
  return {
    set,
    emit(n: string, e: { sourceId?: string } = {}) { for (const f of [...(listeners.get(n) ?? [])]) f(e) },
    listening: () => [...listeners.values()].reduce((n, s) => n + s.size, 0),
    on(n: string, f: (e: { sourceId?: string }) => void) { if (!listeners.has(n)) listeners.set(n, new Set()); listeners.get(n)!.add(f) },
    off(n: string, f: (e: { sourceId?: string }) => void) { listeners.get(n)?.delete(f) },
    setStyle(s: BasemapStyle | null, o?: { transformStyle?: unknown }) {
      if (s === null) { if (!o || !('transformStyle' in o) || o.transformStyle === undefined) holding = false; return }
      if (!holding) set.push(s)
      holding = true
    },
  }
}

describe('a background map that does not load', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.spyOn(console, 'warn').mockImplementation(() => {}) })
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

  it('is replaced at once when its style fails, one fallback after another, then left alone', () => {
    const m = map()
    fallBackWhenStyleFails(m, ['free', 'grey'])
    m.emit('error')
    expect(m.set).toEqual(['free'])
    m.emit('error')
    expect(m.set).toEqual(['free', 'grey'])
    m.emit('error')
    vi.advanceTimersByTime(60_000)
    expect(m.set).toEqual(['free', 'grey'])
    expect(m.listening()).toBe(0)
  })

  it('is replaced when it is overdue', () => {
    const m = map()
    fallBackWhenStyleFails(m, ['free'], undefined, 1000)
    vi.advanceTimersByTime(999)
    expect(m.set).toEqual([])
    vi.advanceTimersByTime(1)
    expect(m.set).toEqual(['free'])
  })

  it('is kept once a style has loaded, whatever fails later', () => {
    const m = map()
    fallBackWhenStyleFails(m, ['free'], undefined, 1000)
    m.emit('style.load')
    m.emit('error')
    vi.advanceTimersByTime(60_000)
    expect(m.set).toEqual([])
    expect(m.listening()).toBe(0)
  })

  it('is not replaced because one layer’s data failed', () => {
    const m = map()
    fallBackWhenStyleFails(m, ['free'])
    m.emit('error', { sourceId: 'ctx-rivers' })
    expect(m.set).toEqual([])
  })

  it('ends at the style written into the app', () => {
    const chain = styleFallbacks('https://api.maptiler.com/maps/outdoor-v2/style.json?key=x')
    expect(chain[chain.length - 1]).toBe(FALLBACK_STYLE)
    expect(styleFallbacks(FALLBACK_STYLE)).not.toContain(FALLBACK_STYLE)
  })
})
