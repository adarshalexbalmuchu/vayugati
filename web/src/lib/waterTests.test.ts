import { describe, expect, it } from 'vitest'
import dataRaw from '../../public/city-packs/jharkhand/waterquality.geojson?raw'
import { WATER_TEST_COLORS } from './contextLayers'
import { waterGauges } from './waterTests'

describe('what a tested well’s chart draws', () => {
  it('keeps the published values and says which tests were over the limit', () => {
    const [fluoride, nitrate] = waterGauges({ pre_f: 0.76, post_f: 0.278, pre_no3: 40.98, post_no3: 46.5 })
    expect(fluoride.tests.map((t) => t.value)).toEqual([0.76, 0.278])
    expect(fluoride.verdict).toBe('Within the limit in both tests')
    expect(nitrate.verdict).toBe('Over the limit after the monsoon')
    expect(nitrate.over).toBe(true)
    expect([fluoride.max, nitrate.max]).toEqual([3, 90]) // the limit sits in the middle while the values stay under twice it
  })

  it('treats the limit itself as within, and says when a test was not made', () => {
    const [fluoride, nitrate] = waterGauges({ post_f: 1.5, pre_no3: 50, post_no3: 120 })
    expect(fluoride.tests[0].value).toBeNull()
    expect(fluoride.verdict).toBe('Within the limit in the one test')
    expect(nitrate.verdict).toBe('Over the limit in both tests')
    expect(nitrate.max).toBeCloseTo(132) // the longest bar still fits
    expect(waterGauges({})[0].verdict).toBe('Not sampled')
  })

  it('agrees with the class every published well is coloured by', () => {
    const wells = (JSON.parse(dataRaw) as { features: { properties: Record<string, unknown> }[] }).features
    for (const w of wells) {
      const [f, n] = waterGauges(w.properties)
      expect(w.properties.over).toBe(f.over && n.over ? 'both' : f.over ? 'fluoride' : n.over ? 'nitrate' : 'none')
      expect(WATER_TEST_COLORS).toHaveProperty(String(w.properties.over))
    }
  })
})
