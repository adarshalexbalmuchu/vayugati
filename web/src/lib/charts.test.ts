import { describe, expect, it } from 'vitest'
import { forestHeading, groundWaterHeading, landHeading, monitorHeading, rankHeading, rankWindow, squares, swarm } from './charts'

describe('district charts', () => {
  it('fills exactly 100 squares, by largest remainder', () => {
    const s = squares([33.7, 30.8, 24.7, 6.2, 2.8, 1.7, 0.2])
    expect(s.reduce((a, b) => a + b, 0)).toBe(100)
    expect(s).toEqual([34, 31, 25, 6, 3, 1, 0])
    expect(squares([0, 0])).toEqual([0, 0])
  })

  it('keeps dots apart and on the line where it can', () => {
    const xs = [10, 10, 10, 11, 40]
    const ys = swarm(xs, 2, 0)
    expect(ys[4]).toBe(0)
    for (let i = 0; i < xs.length; i++) {
      for (let j = i + 1; j < xs.length; j++) expect(Math.hypot(xs[i] - xs[j], ys[i] - ys[j])).toBeGreaterThanOrEqual(4 - 1e-3)
    }
  })

  it('heads ground water by the Board ratings only', () => {
    expect(groundWaterHeading(['Over Exploited', 'Over Exploited', 'Safe', 'Not assessed'])).toBe('2 of 3 blocks here are rated over-exploited')
    expect(groundWaterHeading(['Critical', 'Safe'])).toBe('1 of 2 blocks here is rated critical or semi-critical')
    expect(groundWaterHeading(['Safe', 'Safe'])).toBe('All 2 assessed blocks here are rated safe')
    expect(groundWaterHeading([null])).toBe('No block here has been assessed')
  })

  it('says where a district stands without working out anything new', () => {
    expect(rankHeading('population', 'Ranchi', '29,14,253', 1, 24)).toBe('Ranchi: 29,14,253 people, the highest of 24 districts')
    expect(rankHeading('forest', 'Latehar', '56%', 3, 24)).toBe('56% of Latehar is forest, 3rd of 24 districts')
    expect(landHeading(['Tree cover', 'Cropland'], [34, 31])).toBe('Of every 100 squares of land, about 34 are tree cover and 31 cropland')
    expect(forestHeading([{ label: 'Open', value: 60 }, { label: 'Very dense', value: 10 }])).toBe('Most of the forest here is open forest')
  })

  it('names the live feed, never "no monitor" outright', () => {
    expect(monitorHeading('Dhanbad', 2, 5, 1, 24)).toBe('Dhanbad is the only district with a monitor in the national live feed')
    expect(monitorHeading('Ranchi', 0, 1, 1, 24)).toContain('no monitor in the national live feed')
    expect(monitorHeading(null, 0, 0, 1, 24)).toBe('Only 1 of 24 districts has a monitor in the national live feed')
  })
})

describe('a short view of a long ranking', () => {
  it('keeps the top three, the district with its neighbours and the last', () => {
    expect(rankWindow(24, 0)).toEqual([0, 1, 2, -1, 23])
    expect(rankWindow(24, 11)).toEqual([0, 1, 2, -1, 10, 11, 12, -1, 23])
    expect(rankWindow(24, 5)).toEqual([0, 1, 2, 3, 4, 5, 6, -1, 23])
    expect(rankWindow(24, 23)).toEqual([0, 1, 2, -1, 22, 23])
  })
})
