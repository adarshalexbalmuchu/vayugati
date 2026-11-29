import { afterEach, describe, expect, it, vi } from 'vitest'
import { newLayout } from './layoutFlag'

const at = (width: number, search = '', stored: Record<string, string> = {}) => {
  vi.stubGlobal('window', { innerWidth: width, location: { search } })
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
})
