import { describe, expect, it } from 'vitest'
import blocksRaw from '../../../../public/city-packs/jharkhand/blocks.geojson?raw'
import countsRaw from '../../../../public/city-packs/jharkhand/waterbodies_blocks.json?raw'
import { WATERBODY_COLORS } from '../../../lib/contextLayers'
import { blockKey, waterBodyColor, waterBodyFillExpression, type WaterBodyBlocks } from './waterBodies'

describe('water bodies by block', () => {
  it('colours a density by its class (per 100 km2: below 50, 50, 100, 150, 200, 300 and over)', () => {
    expect(waterBodyColor(0.49)).toBe(WATERBODY_COLORS[0])
    expect(waterBodyColor(0.5)).toBe(WATERBODY_COLORS[1])
    expect(waterBodyColor(1.49)).toBe(WATERBODY_COLORS[2])
    expect(waterBodyColor(2.99)).toBe(WATERBODY_COLORS[4])
    expect(waterBodyColor(3)).toBe(WATERBODY_COLORS[5])
    expect(waterBodyColor(40)).toBe(WATERBODY_COLORS[5])
  })

  it('builds a match on district and block name, clear for any block without counts', () => {
    const data = { blocks: { 'Bokaro|Bermo': { d: 1.8 } } } as unknown as WaterBodyBlocks
    const e = waterBodyFillExpression(data) as unknown as unknown[]
    expect(e[0]).toBe('match')
    expect(e).toContain('Bokaro|Bermo')
    expect(e[e.length - 1]).toBe('rgba(0,0,0,0)')
  })

  it('counts every block outline of the pack (the join key matches) and keeps the totals consistent', () => {
    const counts = JSON.parse(countsRaw) as WaterBodyBlocks
    const blocks = JSON.parse(blocksRaw).features as { properties: { district: string; name: string } }[]
    for (const f of blocks) expect(counts.blocks[blockKey(f.properties.district, f.properties.name)], `${f.properties.district} ${f.properties.name}`).toBeDefined()
    let sum = 0
    for (const b of Object.values(counts.blocks)) {
      sum += b.n
      expect(b.t.reduce((a, c) => a + c, 0)).toBe(b.n) // by type adds up to the block's count
      expect(b.o.reduce((a, c) => a + c, 0)).toBe(b.n) // and by owner
      expect(b.u).toBeLessThanOrEqual(b.n)
    }
    expect(sum).toBe(counts.counted)
    expect(counts.counted).toBeGreaterThan(100000)
  })
})
