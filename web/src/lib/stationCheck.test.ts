import { describe, expect, it } from 'vitest'
import { chartGeometry, dayLabel, dayRuns, dayStates, findStation, fullDays, monthTicks, summaryLine, type PollutantCheck, type StationStatusFile } from './stationCheck'

const base: PollutantCheck = { unit: 'µg/m³', first_day: '2025-11-01', last_day: '2025-11-05', days_with_data: 4, hours: [24, 18, 0, 5, 20], flat: [], repeat: [], zero: [], mean: [10, 20, null, 40, 30] }

describe('station card wording', () => {
  it('states facts and no verdict', () => {
    expect(summaryLine({ ...base, flat: [1, 3], repeat: [3], zero: [0, 4] })).toBe('readings on 4 days · 2 days barely moved · 1 day with 12 or more identical hours · 2 days with 12 or more hours of zero')
    expect(summaryLine(base)).toBe('readings on 4 days · no day flagged')
    expect(summaryLine(base, '2025-11-05')).toBe('readings on 4 days · no day flagged')
    expect(summaryLine(base, '2025-11-20')).toBe('readings on 4 days · no day flagged · last reading 5 Nov 2025')
    for (const t of [summaryLine({ ...base, flat: [1] }), summaryLine(base)]) expect(t.toLowerCase()).not.toMatch(/fault|broken|stuck|fail/)
  })

  it('writes dates plainly', () => {
    expect(dayLabel('2025-11-01')).toBe('1 Nov 2025')
    expect(dayLabel('not a date')).toBe('not a date')
  })
})

describe('station card day strip', () => {
  it('tells a full day from part of a day and from nothing, and marks flagged days over both', () => {
    expect(dayStates(base)).toEqual(['full', 'full', 'none', 'part', 'full'])
    expect(dayStates({ ...base, zero: [3], flat: [0] })).toEqual(['marked', 'full', 'none', 'marked', 'full'])
    expect(fullDays(base)).toBe(3)
  })

  it('joins neighbouring days in the same state', () => {
    expect(dayRuns(dayStates(base))).toEqual([
      { from: 0, length: 2, state: 'full' },
      { from: 2, length: 1, state: 'none' },
      { from: 3, length: 1, state: 'part' },
      { from: 4, length: 1, state: 'full' },
    ])
  })

  it('labels every third month, with the year on the first', () => {
    const t = monthTicks('2025-11-01', 378)
    expect(t.map((x) => x.label)).toEqual(['Nov 2025', 'Feb', 'May', 'Aug', 'Nov'])
    expect(t[0].at).toBe(0)
  })
})

describe('station card chart', () => {
  it('breaks the line where a day has no mean and puts min at the bottom', () => {
    const g = chartGeometry(base, 100, 50)
    expect(g.path.match(/M/g)?.length).toBe(2) // a gap at day 2 starts a new stroke
    expect(g.min).toBe(10)
    expect(g.max).toBe(40)
    expect(chartGeometry({ ...base, mean: [10, 40] }, 100, 50).path.startsWith('M25.0 46.0')).toBe(true) // min sits at h - pad
  })

  it('survives a flat or empty series', () => {
    expect(chartGeometry({ ...base, mean: [5, 5, 5] }, 100, 50).path).toContain('25.0')
    expect(chartGeometry({ ...base, mean: [null, null] }, 100, 50)).toEqual({ path: '', min: null, max: null })
  })
})

describe('station lookup', () => {
  it('finds a station by its OpenAQ id', () => {
    const file = { stations: [{ openaq_id: 5546, name: 'x', last_reading_utc: '', pollutants: {} }] } as unknown as StationStatusFile
    expect(findStation(file, 5546)?.name).toBe('x')
    expect(findStation(file, 1)).toBeNull()
    expect(findStation(null, 5546)).toBeNull()
  })
})

describe('the daily line against the national standard', () => {
  const p = { mean: [20, 40, null], hours: [24, 24, 0] } as unknown as Parameters<typeof chartGeometry>[0]
  it('scales from nothing to at least the standard and says where the line goes', () => {
    const g = chartGeometry(p, 100, 100, 0, 80)
    expect(g.standardY).toBe(0)
    expect(g.path).toBe('M16.7 75.0L50.0 50.0')
  })
  it('is as before without one', () => {
    expect(chartGeometry(p, 100, 100, 0).standardY).toBeUndefined()
  })
})
