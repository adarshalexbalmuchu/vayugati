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

  it('shows the phone layout only on a phone screen, and only when asked while it is on trial', () => {
    at(390)
    expect(layoutMode()).toBe('floating')
    const stored = at(390, '?layout=phone')
    expect(layoutMode()).toBe('phone')
    at(390, '', stored)
    expect(layoutMode()).toBe('phone')
    at(390, '?layout=old', stored)
    expect(layoutMode()).toBe('floating')
    at(820, '?layout=phone') // a tablet keeps today's layout
    expect(layoutMode()).toBe('floating')
    at(1440, '?layout=phone')
    expect(layoutMode()).toBe('desktop')
  })
})
