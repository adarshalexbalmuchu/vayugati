import { describe, expect, it } from 'vitest'
import docRaw from '../../public/city-packs/jharkhand/caste_tribe.json?raw'
import profilesRaw from '../../public/city-packs/jharkhand/district_profiles.json?raw'
import placesRaw from '../../public/city-packs/jharkhand/places.geojson?raw'
import { casteTribeRows, casteTribeSlot, parseCasteTribeSlot, type CasteTribeDoc } from './casteTribe'

const doc = JSON.parse(docRaw) as CasteTribeDoc & { districts: Record<string, [number, number, number]> }

describe('Scheduled Tribe and Scheduled Caste counts', () => {
  it('shows the published counts, and the table’s own total only where it differs from the popup’s', () => {
    const small: CasteTribeDoc = { source: 'x', villages: { '1': [1102, 430, 517] }, towns: {} }
    expect(casteTribeRows(small, { village: '1' }, 1102)).toEqual([['Scheduled Tribe (2011)', '517'], ['Scheduled Caste (2011)', '430']])
    expect(casteTribeRows(small, { village: '1' }, 1100)[2]).toEqual(['People in that count', '1,102'])
    expect(casteTribeRows(small, { village: '2' }, 5)).toEqual([])
  })

  it('knows a village by its code and a town by name and district', () => {
    expect(casteTribeSlot('ctx-places-village', { code: 374955 })).toBe('village:374955')
    expect(casteTribeSlot('ctx-places-town', { name: 'Bermo', district: 'Bokaro' })).toBe('town:Bermo|Bokaro')
    expect(casteTribeSlot('ctx-dams', { code: 1 })).toBeNull()
    expect(parseCasteTribeSlot('town:Bermo|Bokaro')).toEqual({ town: 'Bermo|Bokaro' })
    expect(parseCasteTribeSlot('village:')).toBeNull()
  })

  it('covers the villages and towns on the map', () => {
    const places = (JSON.parse(placesRaw) as { features: { properties: { kind: string; code?: number; name: string; district?: string } }[] }).features.map((f) => f.properties)
    const villages = places.filter((p) => p.kind === 'village')
    const towns = places.filter((p) => p.kind !== 'village')
    expect(villages.filter((p) => doc.villages[String(p.code)]).length / villages.length).toBeGreaterThan(0.99)
    expect(towns.filter((p) => doc.towns[`${p.name}|${p.district}`]).length / towns.length).toBeGreaterThan(0.9)
    for (const [people, caste, tribe] of [...Object.values(doc.villages), ...Object.values(doc.towns)]) expect(caste + tribe).toBeLessThanOrEqual(people)
  })

  it('agrees with the district figures the platform already shows', () => {
    const profiles = (JSON.parse(profilesRaw) as { districts: Record<string, { population_2011: number; sc_2011: number; st_2011: number }> }).districts
    expect(Object.keys(doc.districts).sort()).toEqual(Object.keys(profiles).sort())
    for (const [name, [people, caste, tribe]] of Object.entries(doc.districts)) {
      expect([name, people, caste, tribe]).toEqual([name, profiles[name].population_2011, profiles[name].sc_2011, profiles[name].st_2011])
    }
  })
})
