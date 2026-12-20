import { describe, expect, it } from 'vitest'
import { dayOfYear, scaleFor, series, yearTicks } from './riverHistory'
import jharkhand from '../../public/city-packs/jharkhand/riverhistory.json'
import odisha from '../../public/city-packs/odisha/riverhistory.json'

describe('river station history', () => {
  it('leaves out the readings with no value', () => {
    expect(series({ d: [1, 2, 3], do: [5, null, 6] }, 'do')).toEqual([{ day: 1, value: 5 }, { day: 3, value: 6 }])
    expect(series({ d: [1] }, 'bod')).toEqual([])
  })

  it('does not let one extreme reading flatten the rest, and counts it', () => {
    const values = [...Array.from({ length: 100 }, (_, i) => 1 + (i % 3)), 60]
    const scale = scaleFor(values, 'bod')
    expect(scale.low).toBe(0)
    expect(scale.high).toBeLessThan(10)
    expect(scale.outside).toBe(1)
  })

  it('keeps every reading on the scale when none is far out, and does not start pH at nought', () => {
    expect(scaleFor([4, 5, 6.5], 'do').outside).toBe(0)
    const ph = scaleFor([7.1, 7.4, 8.2], 'ph')
    expect(ph.low).toBeGreaterThan(5)
    expect(ph.high).toBeGreaterThanOrEqual(8.2)
    expect(scaleFor([0, 0], 'f').high).toBeGreaterThan(0)
  })

  it('marks no more than five years', () => {
    expect(yearTicks(dayOfYear(1980), dayOfYear(2025) + 200).length).toBeLessThanOrEqual(5)
    expect(yearTicks(dayOfYear(2024), dayOfYear(2025) + 30)).toEqual([2024, 2025])
  })

  it('holds no value that cannot be right', () => {
    for (const file of [jharkhand, odisha]) {
      for (const [name, s] of Object.entries(file.stations as unknown as Record<string, Record<string, (number | null)[]>>)) {
        expect(s.d, name).toEqual([...s.d].sort((a, b) => Number(a) - Number(b)))
        s.ph.forEach((v) => v != null && expect(v > 0 && v <= 14, name).toBe(true))
        s.do.forEach((v) => v != null && expect(v, name).toBeLessThanOrEqual(30))
        s.tds.forEach((v, i) => v != null && s.ec[i] != null && expect(v, name).toBeLessThanOrEqual(Number(s.ec[i]) + 1))
      }
    }
  })
})
