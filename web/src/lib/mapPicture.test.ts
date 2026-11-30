import { describe, expect, it } from 'vitest'
import { gradientColours, placeKey, trimTo, wrapText } from './mapPicture'

const letters = (s: string) => s.length

describe('the map picture', () => {
  it('breaks text into lines that fit, without losing a word', () => {
    const text = 'OpenStreetMap contributors, India-WRIS, Census of India 2011'
    const lines = wrapText(text, 24, letters)
    expect(lines.join(' ')).toBe(text)
    expect(lines.every((l) => l.length <= 24)).toBe(true)
    expect(wrapText('averyverylongwordindeed', 5, letters)).toEqual(['averyverylongwordindeed'])
  })

  it('wraps the key into rows', () => {
    const k = placeKey([40, 40, 40], 100, 10, 18)
    expect(k.at).toEqual([{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 0, y: 18 }])
    expect(k.height).toBe(36)
    expect(placeKey([], 100, 10, 18).height).toBe(0)
  })

  it('trims to the area on screen, and not at all when the viewer is zoomed in or looking elsewhere', () => {
    expect(trimTo({ x0: 100, y0: 200, x1: 700, y1: 500 }, 800, 1200, 20)).toEqual({ x: 80, y: 180, w: 640, h: 340 })
    expect(trimTo({ x0: -500, y0: -500, x1: 1500, y1: 1700 }, 800, 1200, 20)).toEqual({ x: 0, y: 0, w: 800, h: 1200 })
    expect(trimTo({ x0: 900, y0: 200, x1: 1200, y1: 500 }, 800, 1200, 20)).toEqual({ x: 0, y: 0, w: 800, h: 1200 })
  })

  it('reads the colours of a colour scale', () => {
    expect(gradientColours('linear-gradient(90deg,#0b0b12,#f5d76e, rgba(1,2,3,0.5))')).toEqual(['#0b0b12', '#f5d76e', 'rgba(1,2,3,0.5)'])
  })
})
