import { describe, expect, it } from 'vitest'
import { onePerBlock, readValue } from './report'
import type { FigureRow } from '../../../lib/areaFigures'

const row = (item: string, value: string | number, unit: string): FigureRow => ({ topic: 'Ground water', item, value, unit, source: 'CGWB' })

describe('the district report', () => {
  it('puts a block’s share and rating on one line, and keeps a block with no figure', () => {
    const out = onePerBlock([row('Blocks rated Safe', 1, 'blocks'), row('Tundi block, share drawn', 46.11, '%'), row('Tundi block, rating', 'Safe', 'category'), row('Jharia block, rating', 'Not assessed', 'category')])
    expect(out.map((r) => [r.item, r.value])).toEqual([['Blocks rated Safe', 1], ['Tundi block', '46.11% drawn · Safe'], ['Jharia block', 'Not assessed']])
  })

  it('writes values with their units, as published', () => {
    expect(readValue(2040, 'km2')).toBe('2,040 km²')
    expect(readValue(6.2, '% (estimate)')).toBe('6.2% (estimate)')
    expect(readValue(1050, 'MW')).toBe('1,050 MW')
    expect(readValue('capacity not stated', 'MW')).toBe('capacity not stated')
  })
})
