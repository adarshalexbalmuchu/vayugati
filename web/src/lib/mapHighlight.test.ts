import { describe, expect, it } from 'vitest'
import { currentHighlight, matches, onHighlight, pickHighlight, setHighlight, type Highlight } from './mapHighlight'

describe('what a chart picks out on the map', () => {
  it('shows one thing at a time, and puts it away when asked for again', () => {
    const seen: (Highlight | null)[] = []
    const stop = onHighlight((h) => seen.push(h))
    const a: Highlight = { kind: 'class', district: 'Dhanbad', category: 'Critical' }
    const b: Highlight = { kind: 'block', district: 'Dhanbad', block: 'Jharia' }
    pickHighlight(a)
    pickHighlight(b)
    pickHighlight(b)
    setHighlight(null) // nothing to put away: nobody is told
    stop()
    pickHighlight(a)
    expect(seen).toEqual([a, b, null])
    expect(currentHighlight()).toEqual(a)
    setHighlight(null)
  })

  it('keeps to the district it was asked in', () => {
    const cls: Highlight = { kind: 'class', district: 'Dhanbad', category: 'Safe' }
    expect(matches(cls, { district: 'Dhanbad', gw_class: 'Safe' })).toBe(true)
    expect(matches(cls, { district: 'Bokaro', gw_class: 'Safe' })).toBe(false)
    expect(matches(cls, { district: 'Dhanbad', gw_class: 'Critical' })).toBe(false)
    const town: Highlight = { kind: 'town', district: 'Dhanbad', town: 'Jharia' }
    expect(matches(town, { district: 'Dhanbad', name: 'Jharia', kind: 'town' })).toBe(true)
    expect(matches(town, { district: 'Dhanbad', name: 'Jharia', kind: 'village' })).toBe(false)
  })
})
