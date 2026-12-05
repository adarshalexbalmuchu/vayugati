import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The key choice keeps module state, so each test loads a fresh copy of the module.
async function load(main: string, backup: string, statuses: Record<string, number | 'offline'>, provider = 'maptiler', store = new Map<string, string>()) {
  vi.resetModules()
  vi.stubEnv('VITE_BASEMAP_PROVIDER', provider)
  vi.stubEnv('VITE_MAPTILER_KEY', main)
  vi.stubEnv('VITE_MAPTILER_KEY_BACKUP', backup)
  const calls: string[] = []
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const key = new URL(url).searchParams.get('key') ?? ''
    calls.push(key)
    const s = statuses[key]
    if (s === 'offline') throw new TypeError('offline')
    return { status: s ?? 200 }
  }))
  vi.stubGlobal('sessionStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) })
  const mod = await import('./basemaps')
  return { ...mod, calls }
}

describe('chooseMaptilerKey', () => {
  beforeEach(() => vi.useRealTimers())
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

  it('keeps the main key while MapTiler accepts it, and never uses the backup unchecked', async () => {
    const m = await load('main', 'backup', {})
    expect(m.maptilerKey()).toBe('main')
    await m.chooseMaptilerKey()
    expect(m.maptilerKey()).toBe('main')
    expect(m.calls).toEqual(['main'])
  })

  it('switches to the backup key when the main key is refused (quota used up)', async () => {
    const m = await load('main', 'backup', { main: 403 })
    await m.chooseMaptilerKey()
    expect(m.maptilerKey()).toBe('backup')
  })

  it('falls back to the keyless basemap when every key is refused', async () => {
    const m = await load('main', 'backup', { main: 403, backup: 403 })
    await m.chooseMaptilerKey()
    expect(m.maptilerKey()).toBeNull()
    expect(m.resolveStyleUrl('terrain')).toBe(m.FALLBACK_STYLE)
  })

  it('keeps the main key when it cannot tell (offline), instead of switching', async () => {
    const m = await load('main', 'backup', { main: 'offline' })
    await m.chooseMaptilerKey()
    expect(m.maptilerKey()).toBe('main')
  })

  it('works with only one key, and with none', async () => {
    const one = await load('main', '', { main: 403 })
    await one.chooseMaptilerKey()
    expect(one.maptilerKey()).toBeNull()
    const none = await load('', '', {})
    await none.chooseMaptilerKey()
    expect(none.maptilerKey()).toBeNull()
    expect(none.calls).toEqual([])
  })

  it('remembers the choice for the tab session (one check, not one per page load)', async () => {
    const m = await load('main', 'backup', { main: 403 })
    await m.chooseMaptilerKey()
    await m.chooseMaptilerKey()
    expect(m.calls).toEqual(['main', 'backup'])
  })

  it('asks again on the next load after MapTiler refuses something mid-visit, and then takes the backup', async () => {
    const tab = new Map<string, string>()
    const first = await load('main', 'backup', {}, 'maptiler', tab)
    await first.chooseMaptilerKey()
    expect(first.noteMaptilerRefusal({ status: 403, url: 'https://api.maptiler.com/tiles/v3/8/1/1.pbf?key=main' })).toBe(true)
    expect(first.maptilerKey()).toBe('main') // nothing changes under the visitor
    const reloaded = await load('main', 'backup', { main: 403 }, 'maptiler', tab)
    await reloaded.chooseMaptilerKey()
    expect(reloaded.maptilerKey()).toBe('backup')
  })

  it('keeps the saved choice for other failures and other services', async () => {
    const tab = new Map<string, string>()
    const m = await load('main', 'backup', {}, 'maptiler', tab)
    await m.chooseMaptilerKey()
    for (const error of [{ status: 0, url: 'https://api.maptiler.com/x' }, { status: 429, url: 'https://api.maptiler.com/x' }, { status: 403, url: 'https://tiles.openfreemap.org/x' }, new Error('boom'), undefined]) {
      expect(m.noteMaptilerRefusal(error)).toBe(false)
    }
    expect(tab.size).toBe(1)
  })
})
