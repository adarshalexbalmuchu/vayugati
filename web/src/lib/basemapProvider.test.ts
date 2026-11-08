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

  it('the free provider draws the street map from OpenFreeMap, with no key', async () => {
    const m = await load('free')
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

  it('smart is the default: MapTiler street maps with a key, OpenFreeMap without one', async () => {
    const keyed = await load('', 'abc')
    expect(keyed.basemapProvider()).toBe('smart')
    expect(keyed.resolveStyleUrl('operational-dark')).toContain('api.maptiler.com/maps/dataviz-dark')
    const none = await load('')
    expect(none.resolveStyleUrl('operational-dark')).toBe('https://tiles.openfreemap.org/styles/dark')
  })

  it('smart re-points the style terrain heights to free tiles, caps satellite and tags the style layers', async () => {
    const m = await load('', 'abc')
    const style = {
      version: 8 as const,
      sources: {
        'terrain-rgb': { type: 'raster-dem' as const, url: 'https://api.maptiler.com/tiles/terrain-rgb-v2/tiles.json?key=abc', tileSize: 256 },
        sat: { type: 'raster' as const, url: 'https://api.maptiler.com/tiles/satellite-v2/tiles.json?key=abc' },
        planet: { type: 'vector' as const, url: 'https://api.maptiler.com/tiles/v3/tiles.json?key=abc' },
      },
      layers: [{ id: 'bg', type: 'background' as const }, { id: 'hill', type: 'hillshade' as const, source: 'terrain-rgb' }],
    }
    const out = m.prepareStyle(undefined as never, style)
    expect((out.sources['terrain-rgb'] as { tiles: string[] }).tiles[0]).toContain('elevation-tiles-prod/terrarium')
    expect((out.sources.sat as { maxzoom: number }).maxzoom).toBe(m.SATELLITE_MAX_ZOOM)
    expect(out.sources.planet).toEqual(style.sources.planet)
    expect(out.layers.every((l) => (l.metadata as Record<string, boolean>)[m.BASEMAP_LAYER_FLAG])).toBe(true)
    expect(style.layers[0]).not.toHaveProperty('metadata') // the input is not edited
  })

  it('the maptiler provider leaves the style sources alone (only tags the layers)', async () => {
    const m = await load('maptiler', 'abc')
    const src = { type: 'raster-dem' as const, url: 'https://api.maptiler.com/tiles/terrain-rgb-v2/tiles.json?key=abc' }
    const out = m.prepareStyle(undefined as never, { version: 8, sources: { t: src }, layers: [] })
    expect(out.sources.t).toEqual(src)
  })
})
