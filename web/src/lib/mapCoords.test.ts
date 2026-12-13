import { describe, expect, it } from 'vitest'
import { formatCoords, parseCoords } from './mapCoords'

describe('parseCoords', () => {
  it('reads common ways of typing a point', () => {
    for (const s of ['23.34, 85.31', '23.34 85.31', '23.34° N, 85.31° E', '23.34N 85.31E', ' 23.34;85.31 ']) {
      expect(parseCoords(s)).toEqual({ lat: 23.34, lng: 85.31 })
    }
  })
  it('says what is wrong in plain words', () => {
    expect(parseCoords('hello')).toHaveProperty('error')
    expect(parseCoords('85.31, 23.34')).toEqual({ error: 'That point is outside Jharkhand' })
    expect(parseCoords('123, 85')).toHaveProperty('error')
    expect(parseCoords('28.6, 77.2')).toEqual({ error: 'That point is outside Jharkhand' })
  })
  it('formats with hemisphere letters', () => {
    expect(formatCoords(23.3441, 85.3096)).toBe('23.3441° N, 85.3096° E')
  })
})
