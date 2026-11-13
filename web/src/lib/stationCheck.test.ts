import { describe, expect, it } from 'vitest'
import { chartGeometry, dayLabel, findStation, summaryLine, type PollutantCheck, type StationStatusFile } from './stationCheck'

const base: PollutantCheck = { unit: 'µg/m³', first_day: '2025-11-01', last_day: '2025-11-05', days_with_data: 5, flat: [], repeat: [], zero: [], mean: [10, 20, null, 40, 30] }

describe('station card wording', () => {
  it('states facts and no verdict', () => {
    expect(summaryLine({ ...base, flat: [1, 3], repeat: [3], zero: [0, 4] })).toBe('readings on 5 days · 2 days barely moved · 1 day with 12 or more identical hours · 2 days with 12 or more hours of zero')
    expect(summaryLine(base)).toBe('readings on 5 days · no day flagged')
    expect(summaryLine(base, '2025-11-05')).toBe('readings on 5 days · no day flagged')
    expect(summaryLine(base, '2025-11-20')).toBe('readings on 5 days · no day flagged · last reading 5 Nov 2025')
    for (const t of [summaryLine({ ...base, flat: [1] }), summaryLine(base)]) expect(t.toLowerCase()).not.toMatch(/fault|broken|stuck|fail/)
  })

  it('writes dates plainly', () => {
    expect(dayLabel('2025-11-01')).toBe('1 Nov 2025')
    expect(dayLabel('not a date')).toBe('not a date')
  })
})

describe('station card chart', () => {
  it('breaks the line where a day has no mean and puts min at the bottom', () => {
    const g = chartGeometry({ ...base, flat: [1], repeat: [3], zero: [0] }, 100, 50)
    expect(g.path.match(/M/g)?.length).toBe(2) // a gap at day 2 starts a new stroke
    expect(g.min).toBe(10)
    expect(g.max).toBe(40)
    expect(g.flat).toHaveLength(1)
    expect(g.flat[0].x).toBeCloseTo(25) // day 1 of 5 days across 100
    expect(g.repeat[0]).toBeCloseTo(75)
    expect(g.zero[0]).toBeCloseTo(0)
    const lowest = chartGeometry({ ...base, mean: [10, 40] }, 100, 50)
    expect(lowest.path.startsWith('M0.0 46.0')).toBe(true) // min sits at h - pad
  })

  it('does not draw a flagged marker on a day with no mean, and survives a flat or empty series', () => {
    expect(chartGeometry({ ...base, flat: [2] }, 100, 50).flat).toHaveLength(0)
    expect(chartGeometry({ ...base, mean: [5, 5, 5] }, 100, 50).path).toContain('25.0')
    expect(chartGeometry({ ...base, mean: [null, null] }, 100, 50)).toEqual({ path: '', flat: [], repeat: [], zero: [], min: null, max: null })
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
