import { describe, expect, it } from 'vitest'
import profilesRaw from '../../public/city-packs/jharkhand/district_profiles.json?raw'
import { COMPARE_FIELDS, compareDistricts } from './compare'
import { FIELD_DEFS, type ProfilesDoc } from './jhFacts'

const doc = JSON.parse(profilesRaw) as ProfilesDoc

describe('compare districts', () => {
  it.each(COMPARE_FIELDS.map((f) => f.field))('lists all 24 districts for %s, largest first, with bars against the largest', (field) => {
    const c = compareDistricts(doc, field, 'desc')
    expect(c.rows).toHaveLength(24)
    const values = c.rows.map((r) => r.value ?? -1)
    expect(values).toEqual([...values].sort((a, b) => b - a))
    expect(c.rows[0].share).toBe(1)
    expect(c.rows.every((r) => r.share >= 0 && r.share <= 1)).toBe(true)
  })

  it('offers no figure that is our own estimate', () => {
    for (const { field } of COMPARE_FIELDS) expect(FIELD_DEFS[field].source).not.toMatch(/Estimate by Vayu Gati/)
  })

  it('gives equal values the same place and counts the districts with none', () => {
    const c = compareDistricts(doc, 'monitors_continuous', 'desc')
    expect(c.rows[0].district).toBe('Dhanbad')
    expect(c.zeros).toBe(23)
    expect(new Set(c.rows.slice(1).map((r) => r.place))).toEqual(new Set([2]))
  })

  it('turns the order round, and marks the two districts whose forest share used another area', () => {
    const c = compareDistricts(doc, 'forest_pct', 'asc')
    expect(c.rows[0].district).toBe('Jamtara')
    expect(c.rows.filter((r) => r.areaDiffers).map((r) => r.district).sort()).toEqual(['Hazaribagh', 'Kodarma'])
  })
})
