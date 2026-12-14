import { describe, expect, it } from 'vitest'
import { english } from './i18n/say'
import type { NearResult } from './nearSite'
import { casteTribeKey, placeSections } from './placeReport'

const details = {
  fields: ['gram_panchayat', 'nearest_town', 'nearest_town_km', 'male', 'female', 'net_sown_ha', 'forest_ha', 'irrigated_ha', 'fallow_other_ha', 'fallow_current_ha', 'culturable_waste_ha', 'non_agricultural_ha', 'barren_ha', 'water_sources_mask'],
  water_sources: ['Tap water (treated)', 'Hand pump', 'Spring'],
  villages: { '42': ['Amma', 'Khunti', 38, 86, 94, 120, 40, 30, null, 5, null, 10, null, 2] },
}
const caste = { source: 's', villages: { '42': [180, 20, 100] as [number, number, number] }, towns: { 'Dhanbad|Dhanbad': [1162472, 1000, 2000] as [number, number, number] } }
const near: NearResult = {
  radiusKm: 5,
  people: {
    towns: [{ name: 'Khunti', kind: 'town', km: 4.1, pop: 30000 }],
    villages: [{ name: 'Amma', kind: 'village', km: 0, pop: 180 }, { name: 'Other', kind: 'village', km: 1.2, pop: 90 }],
    nearest: null,
  },
  rivers: [{ name: 'Damodar', km: 2.5 }], lakes: [], dams: [{ name: 'Tilaiya', km: 3, river: 'Barakar' }], protectedAreas: [],
  sites: [{ key: 'coalmines', label: 'Coal mines', partial: true, items: [{ name: 'Sikni', km: 3.3 }] }],
  block: { name: 'Khunti', district: 'Khunti', gwClass: 'Over Exploited', gwStagePct: 111.44 },
}
const village = { kind: 'village' as const, name: 'Amma', district: 'Khunti', props: { code: 42, pop: 180, hh: 35, km2: 2.67, block: 'Torpa' } }

describe('placeSections', () => {
  it('builds every section for a village from the datasets, as published', () => {
    const s = placeSections(village, details, caste, near, 5, english)
    expect(s.map((x) => x.id)).toEqual(['place', 'groups', 'land', 'drinking', 'around', 'groundwater'])
    const place = s[0]
    expect(place.figures?.map((f) => f.value)).toEqual(['180', '35', '2.67 km²'])
    expect(place.table?.rows).toContainEqual(['Gram panchayat', 'Amma'])
    expect(place.table?.rows).toContainEqual(['Nearest town', 'Khunti, 38 km'])
    expect(place.table?.rows).toContainEqual(['Men / women', '86 / 94'])
    expect(s[1].table?.rows).toEqual([['Scheduled Tribe', '100'], ['Scheduled Caste', '20']])
    // land: largest first, irrigated kept out of the parts and said separately
    expect(s[2].table?.rows.map((r) => r[0])).toEqual(['Net area sown', 'Forest', 'Non-agricultural use', 'Fallow (current)'])
    expect(s[2].notes?.[0]).toContain('30')
    expect(s[3].table?.rows).toEqual([['Tap water (treated)', 'No'], ['Hand pump', 'Yes'], ['Spring', 'No']])
  })

  it('leaves the place itself out of what is around it, and keeps distances as given', () => {
    const rows = placeSections(village, details, caste, near, 5, english).find((x) => x.id === 'around')?.table?.rows ?? []
    expect(rows).toContainEqual(['River or stream', 'Damodar', '2.5 km'])
    expect(rows).toContainEqual(['Large dam', 'Tilaiya (on the Barakar)', '3 km'])
    expect(rows).toContainEqual(['Coal mines', 'Sikni', '3.3 km'])
    const names = rows.map((r) => String(typeof r[1] === 'string' ? r[1] : r[1].text))
    expect(names.some((n) => n.startsWith('Amma'))).toBe(false)
    expect(names.some((n) => n.startsWith('Other'))).toBe(true)
  })

  it('shows the block ground water class as published', () => {
    const g = placeSections(village, details, caste, near, 5, english).find((x) => x.id === 'groundwater')
    expect(g?.table?.rows).toContainEqual(['Class', 'Over-exploited'])
    expect(g?.table?.rows).toContainEqual(['Drawn each year', '111.44% of the extractable amount'])
  })

  it('works for a town without village details, and with no around-data', () => {
    const town = { kind: 'city' as const, name: 'Dhanbad', district: 'Dhanbad', props: { pop: 1162472, hh: 200000, sex_ratio: 900, status: 'Municipal Corporation' } }
    const s = placeSections(town, null, caste, null, 5, english)
    expect(s.map((x) => x.id)).toEqual(['place', 'groups'])
    expect(s[0].figures?.map((f) => f.label)).toContain('Females per 1,000 males')
    expect(casteTribeKey(town)).toEqual({ town: 'Dhanbad|Dhanbad' })
  })
})
