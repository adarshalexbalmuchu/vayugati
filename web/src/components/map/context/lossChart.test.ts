import { describe, expect, it } from 'vitest'
import { COMPARABLE_FROM, lossSeries } from './lossChart'
import type { ForestMeta } from './timeLayer'

const meta = {
  year0: 2001,
  years: 25,
  state: { loss_km2: Array.from({ length: 25 }, (_, i) => i + 0.5), forest2000_km2: 1 },
  districts: { Godda: { loss_km2: Array.from({ length: 25 }, () => 0), forest2000_km2: 1 } },
} as unknown as ForestMeta

describe('lossSeries', () => {
  it('starts at 2015, the first year Global Forest Watch treats as consistent, and ends at 2025', () => {
    const s = lossSeries(meta, null)
    expect(s.years[0]).toBe(COMPARABLE_FROM)
    expect(s.years[s.years.length - 1]).toBe(2025)
    expect(s.years).toHaveLength(11)
  })
  it('gives hectares (100 ha to the km2) and the maximum', () => {
    const s = lossSeries(meta, null)
    expect(s.ha[0]).toBe(1450) // 2015 is index 14: 14.5 km2
    expect(s.max).toBe(2450)
  })
  it('uses the district when named, the state when the name is unknown', () => {
    expect(lossSeries(meta, 'Godda').max).toBe(0)
    expect(lossSeries(meta, 'Nowhere').max).toBe(2450)
  })
})

import { changeNote, niceMax } from './lossChart'
describe('chart text and scale', () => {
  it('rounds the top of the scale to 1, 2, 4, 6 or 8 times a power of ten', () => {
    expect(niceMax(724)).toBe(800)
    expect(niceMax(569)).toBe(600)
    expect(niceMax(130)).toBe(200)
    expect(niceMax(0)).toBe(1)
  })
  it('says how the year differs from the year before', () => {
    const s = { years: [2015, 2016, 2017], ha: [100, 300, 250], max: 300 }
    expect(changeNote(s, 2016)).toContain('Up 200 ha from 2015')
    expect(changeNote(s, 2017)).toContain('Down 50 ha from 2016')
    expect(changeNote(s, 2015)).toContain('first year')
    expect(changeNote(s, null)).toContain('start in 2015')
  })
})
