import { describe, expect, it } from 'vitest'
import { english, sayIn } from './i18n/say'
import { districtCsv } from './areaFigures'
import { waterRows, waterSection, type RegionWaterFacts } from './regionWaterReport'

const x = (river: string | null, areaKm2: number) => ({ r: 0, c: 0, lng: 0, lat: 0, areaKm2, river })
const facts: RegionWaterFacts = {
  name: 'Ranchi', regionKm2: 5087, inflowKm2: 4210, lowerBound: false,
  entries: [x('Subarnarekha', 3586), x('Subarnarekha', 3345), x('Damodar', 2526), x(null, 40), x(null, 90)],
  exits: [x('Subarnarekha', 3586), x(null, 70)],
  exitPaths: [{ river: 'Subarnarekha', lengthKm: 61.8, end: 'leaves-state', reservoir: null, towns: ['Ranchi', 'Kanke'], dams: [] }, { river: 'Damodar', lengthKm: 90, end: 'sink', reservoir: 'Panchet Hill', towns: [], dams: ['Tenughat'] }],
  dams: [{ lng: 0, lat: 0, name: 'Tilaiya', river: 'Barakar', where: 'upstream', year: 1953, storageMcm: 376.95, heightM: 30.18, purpose: null, owner: null, catchKm2: 936 }],
  canals: [{ name: 'Main canal', kind: 'Main canal', project: 'Subarnarekha Project', where: 'inside' }],
  basins: { area: ['Subarnarekha sub-basin, Subarnarekha basin'], inflow: ['Damodar sub-basin, Ganga basin'] },
  blocks: { area: [{ name: 'Angara', district: 'Ranchi', gwClass: 'Over-exploited', stagePct: 120 }, { name: 'Namkum', district: 'Ranchi', gwClass: 'Safe', stagePct: 40 }], inflow: [] },
  landcover: { area: null, inflow: [{ label: 'Tree cover', pct: 31.2 }, { label: 'Cropland', pct: 40 }] },
  villageSources: ['Tap water (treated)', 'Hand pump', 'Tube well or borehole'],
  measures: {
    area: { stations: { groundwater_level: 40, rainfall: 1, water_quality: 3, reservoir: 0 }, stationNames: [], wells: { tested: 12, overFluoride: 2, overNitrate: 1 }, villages: { total: 300, recorded: 290, counts: [20, 250, 100] } },
    inflow: null,
  },
  polluted: { area: [{ river: 'Harmu', stretch: 'from Harmu Bridge to where it meets the Subarnarekha', bodMax: 13.4, priority: 'III' }], inflow: [] },
}

describe('the report page on where the water comes from', () => {
  it('has one row per fact, with the figures as counted', () => {
    const s = waterSection(facts, english)
    const get = (k: string) => s.table?.rows.find((r) => r[0] === k)?.[1]
    expect(s.figures).toBeUndefined() // only the first section of a report may carry figures
    expect(get('Land in the district')).toBe('5,087 km²')
    expect(get('Land outside it that sends water in')).toBe('4,210 km²')
    expect(get('Rivers and streams that bring water in')).toBe('Subarnarekha, Damodar; 2 smaller streams')
    expect(String(get('Large dams on the land above it'))).toContain('land draining to it about 936 km² (modelled)')
    expect(get('Ground water blocks the district touches')).toBe('2: 1 over-exploited, 1 safe')
    expect(get('Monitoring stations in the district')).toBe('ground water level wells: 40, rainfall gauges: 1, water quality stations: 3')
    expect(get('Wells tested in the district (2024)')).toBe('12 tested: 2 over the fluoride limit, 1 over the nitrate limit')
    expect(get('Drinking water sources villages list in the district')).toBe('Hand pump 250, Tube well or borehole 100, Tap water (treated) 20 (of 290 villages with a record)')
    expect(String(get('Rivers of the district with a polluted stretch listed by CPCB'))).toBe('Harmu: from Harmu Bridge to where it meets the Subarnarekha; highest BOD 13.4 mg/l; priority III')
    expect(get('Monitoring stations on the land above')).toBeUndefined()
    expect(s.table?.rows.some((r) => String(r[0]).startsWith('Followed downstream: Damodar') && String(r[1]).includes('to the Panchet Hill reservoir, where the model stops'))).toBe(true)
  })
  it('says it in Hindi too, keeping names and figures', () => {
    const s = waterSection(facts, sayIn('hi'))
    const text = JSON.stringify(s.table)
    expect(text).toContain('Subarnarekha')
    expect(text).toContain('5,087')
    expect(text).not.toMatch(/Land in the district|Rivers and streams|smaller streams|where the model stops|over-exploited|Monitoring stations|Wells tested|Rivers of the district with a polluted|villages with a record|highest BOD|ground water level wells/)
  })

  it('is also rows of the figures file, each with its source', () => {
    const rows = waterRows(facts)
    expect(rows.every((r) => r.topic === 'Water' && r.source !== '')).toBe(true)
    const dam = rows.find((r) => r.item === 'Large dam on the land above: Tilaiya, land draining to it')
    expect(dam).toMatchObject({ value: 936, unit: 'km2 (modelled)' })
    expect(rows.find((r) => r.item === 'Wells tested in the district, over the fluoride limit (1.5 mg/l)')?.value).toBe(2)
    expect(rows.find((r) => r.item.startsWith('Polluted stretch listed by CPCB, on a river of the district: Harmu'))).toMatchObject({ value: 13.4 })
    expect(rows.find((r) => r.item === 'Ground water blocks the district touches, rated Over-exploited')?.value).toBe(1)
    const csv = districtCsv('Ranchi', { districts: {}, sources: {} } as never, null, undefined, rows)
    expect(csv.split('\r\n').length).toBe(rows.length + 1)
  })
})
