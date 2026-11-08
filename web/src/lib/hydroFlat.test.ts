import { describe, expect, it } from 'vitest'
import { isFlat, type HydroGrid } from './hydro'

const meta = { west: 83, north: 26, cellDeg: 0.001, ncol: 3, nrow: 2, snapKm2: 1, source: 'test' }

describe('isFlat', () => {
  it('reads the flat flag of a cell, row by row', () => {
    const g: HydroGrid = { meta, dir: new Uint8Array(6), acc: new Uint8Array(6), flat: new Uint8Array([0, 1, 0, 0, 0, 1]) }
    expect(isFlat(g, 0, 1)).toBe(true)
    expect(isFlat(g, 0, 0)).toBe(false)
    expect(isFlat(g, 1, 2)).toBe(true)
  })
  it('is false everywhere when the flat file did not load', () => {
    const g: HydroGrid = { meta, dir: new Uint8Array(6), acc: new Uint8Array(6) }
    expect(isFlat(g, 0, 1)).toBe(false)
  })
})
