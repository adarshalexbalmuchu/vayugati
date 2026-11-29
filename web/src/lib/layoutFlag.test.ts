import { afterEach, describe, expect, it, vi } from 'vitest'
import { layoutMode, newLayout } from './layoutFlag'

const at = (width: number, search = '', stored: Record<string, string> = {}) => {
  vi.stubGlobal('window', { innerWidth: width, innerHeight: 800, location: { search } })
  vi.stubGlobal('sessionStorage', { getItem: (k: string) => stored[k] ?? null, setItem: (k: string, v: string) => { stored[k] = v } })
  return stored
}

describe('which desktop layout', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('is the three-part one on a wide screen, and never on a narrow one', () => {
    at(1440)
    expect(newLayout()).toBe(true)
    at(390)
    expect(newLayout()).toBe(false)
    at(390, '?layout=new')
    expect(newLayout()).toBe(false)
  })

  it('can be switched back from the address, and stays so in that tab', () => {
    const stored = at(1440, '?layout=old')
    expect(newLayout()).toBe(false)
    at(1440, '', stored)
    expect(newLayout()).toBe(false)
    at(1440, '?layout=new', stored)
    expect(newLayout()).toBe(true)
  })

  it('is the phone layout on a phone screen unless the older one is asked for; a tablet keeps the floating cards', () => {
    at(390)
    expect(layoutMode()).toBe('phone')
    const stored = at(390, '?layout=old')
    expect(layoutMode()).toBe('floating')
    at(390, '', stored)
    expect(layoutMode()).toBe('floating')
    at(390, '?layout=phone', stored)
    expect(layoutMode()).toBe('phone')
    at(820)
    expect(layoutMode()).toBe('floating')
    at(1440)
    expect(layoutMode()).toBe('desktop')
  })
})
