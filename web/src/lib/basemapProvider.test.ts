import { afterEach, describe, expect, it, vi } from 'vitest'

async function load(provider: string, key = '') {
  vi.resetModules()
  vi.stubEnv('VITE_BASEMAP_PROVIDER', provider)
  vi.stubEnv('VITE_MAPTILER_KEY', key)
  vi.stubEnv('VITE_MAPTILER_KEY_BACKUP', '')
  return import('./basemaps')
}

describe('basemap provider', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('the free provider is the default and draws the street map from OpenFreeMap, with no key', async () => {
    const m = await load('')
    expect(m.basemapProvider()).toBe('free')
    expect(m.resolveStyleUrl('terrain')).toBe('https://tiles.openfreemap.org/styles/liberty')
    expect(m.resolveStyleUrl('operational-dark')).toBe('https://tiles.openfreemap.org/styles/dark')
    expect(m.isBasemapAvailable('operational-dark')).toBe(true)
    expect(m.isBasemapAvailable('terrain')).toBe(true)
  })

  it('a satellite look still needs MapTiler, with or without the free provider', async () => {
    const none = await load('free')
    expect(none.isBasemapAvailable('satellite-hybrid')).toBe(false)
    const keyed = await load('free', 'abc')
    expect(keyed.isBasemapAvailable('satellite-hybrid')).toBe(true)
    expect(keyed.resolveStyleUrl('satellite-hybrid')).toContain('api.maptiler.com/maps/hybrid')
  })

  it('the maptiler provider keeps everything on MapTiler (and the grey fallback without a key)', async () => {
    const keyed = await load('maptiler', 'abc')
    expect(keyed.resolveStyleUrl('terrain')).toContain('api.maptiler.com/maps/outdoor-v2')
    const none = await load('maptiler')
    expect(none.isBasemapAvailable('operational-dark')).toBe(false)
    expect(none.resolveStyleUrl('terrain')).toBe(none.FALLBACK_STYLE)
  })
})
