import { describe, expect, it } from 'vitest'
import { CONTEXT_GROUPS, CONTEXT_LAYER_DEFS } from '../contextLayers'
import { DISTRICTS_HI, HI } from './hi'
import { toHindi } from './translate'
import { forestHeading, groundWaterHeading, groupHeading, landHeading, monitorHeading, rankHeading } from '../charts'
import raw from '../../../public/city-packs/jharkhand/district_profiles.json?raw'

describe('the Hindi of the map', () => {
  it('has every layer and every layer group', () => {
    const missing = [...CONTEXT_LAYER_DEFS.map((d) => d.label), ...CONTEXT_GROUPS.map((g) => g.label)].filter((label) => !HI[label])
    expect(missing).toEqual([])
  })

  it('has all 24 districts, as the figures spell them', () => {
    const names = Object.keys((JSON.parse(raw) as { districts: Record<string, unknown> }).districts)
    expect(names).toHaveLength(24)
    expect(names.filter((n) => !DISTRICTS_HI[n])).toEqual([])
  })

  it('is written in Devanagari, apart from names of formats', () => {
    for (const [en, hi] of Object.entries(HI)) if (!['2D', '3D', 'CSV'].includes(en)) expect(/[ऀ-ॿ]/.test(hi), en).toBe(true)
  })

  it('translates numbers and district names inside a phrase, keeps the spaces, and leaves the rest alone', () => {
    expect(toHindi('3 on')).toBe('3 चालू')
    expect(toHindi('Forest · 221.2 km²')).toBe('वन · 221.2 वर्ग किमी')
    expect(toHindi('2nd of 24')).toBe('24 में स्थान 2')
    expect(toHindi('Dhanbad report')).toBe('धनबाद की रिपोर्ट')
    expect(toHindi('District · ')).toBe('ज़िला · ')
    expect(toHindi('Ranchi, 29,14,253')).toBe('राँची, 29,14,253')
    expect(toHindi('Global Energy Monitor')).toBeNull()
    expect(toHindi('Annual report')).toBeNull()
  })
})

describe('the chart headings in Hindi', () => {
  it('are all matched, so none is left half English', () => {
    const headings = [
      landHeading(['Tree cover', 'Cropland'], [34, 31]), groundWaterHeading(['Over Exploited', 'Safe']), groundWaterHeading(['Critical']), groundWaterHeading(['Safe', 'Safe']),
      rankHeading('population', 'Dhanbad', '26,84,487', 2, 24), rankHeading('forest', 'Latehar', '55.5%', 1, 24),
      monitorHeading('Dhanbad', 2, 5, 1, 24), monitorHeading('Ranchi', 0, 1, 1, 24), monitorHeading('Gumla', 0, 0, 1, 24),
      forestHeading([{ label: 'Open', value: 9 }, { label: 'Very dense', value: 1 }]), groupHeading('st', 'Santal', '1,82,173'), 'Largest town here: Dhanbad, 11,62,472 people',
    ]
    for (const h of headings) {
      const hi = toHindi(h)
      expect(hi, h).not.toBeNull()
      expect(hi, h).not.toMatch(/\b(districts|blocks|people|squares|forest|here)\b/)
    }
  })
})
