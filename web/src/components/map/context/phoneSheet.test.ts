import { describe, expect, it } from 'vitest'
import { fittedHeight, nearestSize, nextSize, sheetHeight, sideWidth, standsAtSide } from './phoneSheet'

describe('the phone’s panel', () => {
  it('has three heights, and a tap on the handle goes round them', () => {
    expect(sheetHeight('peek', 600)).toBe(104)
    expect(sheetHeight('half', 600)).toBe(348)
    expect(sheetHeight('full', 600)).toBe(592)
    expect(nextSize('peek')).toBe('half')
    expect(nextSize('half')).toBe('full')
    expect(nextSize('full')).toBe('peek')
    expect(nearestSize(130, 600)).toBe('peek')
    expect(nearestSize(330, 600)).toBe('half')
    expect(nearestSize(520, 600)).toBe('full')
  })

  it('stands at the side only when the phone is held sideways', () => {
    expect(standsAtSide(390, 640)).toBe(false)
    expect(standsAtSide(760, 270)).toBe(true)
    expect(standsAtSide(1024, 700)).toBe(false)
    expect(sideWidth(760)).toBe(380)
    expect(sideWidth(640)).toBe(333)
  })
})

describe('a short page gets a short panel', () => {
  it('takes what the cards need at half height, never more than half or less than peek', () => {
    expect(fittedHeight('half', 600, 180)).toBe(208)
    expect(fittedHeight('half', 600, 900)).toBe(sheetHeight('half', 600))
    expect(fittedHeight('half', 600, 20)).toBe(104)
    expect(fittedHeight('half', 600, null)).toBe(sheetHeight('half', 600))
  })
  it('leaves peek and full as they are', () => {
    expect(fittedHeight('full', 600, 100)).toBe(sheetHeight('full', 600))
    expect(fittedHeight('peek', 600, 500)).toBe(sheetHeight('peek', 600))
  })
})
