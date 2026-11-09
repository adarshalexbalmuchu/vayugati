import { describe, expect, it } from 'vitest'
import { Playback, SPEEDS, clampTime, cumulativeAt, displayYear, roughKm2, timeForKey } from './timeline'

const R = { start: 2001, end: 2026 }

describe('time arithmetic', () => {
  it('names whole years and never the year after the last', () => {
    expect(displayYear(2001, R)).toBe(2001)
    expect(displayYear(2014.99, R)).toBe(2014)
    expect(displayYear(2026, R)).toBe(2025)
    expect(displayYear(1990, R)).toBe(2001)
  })

  it('sums a yearly series up to t, counting the part of the year in progress', () => {
    const s = [10, 20, 30]
    const r = { start: 2001, end: 2004 }
    expect(cumulativeAt(s, 2001, r)).toBe(0)
    expect(cumulativeAt(s, 2002, r)).toBe(10)
    expect(cumulativeAt(s, 2002.5, r)).toBe(20)
    expect(cumulativeAt(s, 2004, r)).toBe(60)
    expect(cumulativeAt(s, 2100, r)).toBe(60)
  })

  it('clamps', () => {
    expect(clampTime(1, R)).toBe(2001)
    expect(clampTime(9999, R)).toBe(2026)
  })
})

describe('playback', () => {
  it('starts at the end, restarts from the beginning when played, and stops at the end by itself', () => {
    const p = new Playback(R)
    expect(p.t).toBe(2026)
    p.play()
    expect(p.t).toBe(2001)
    expect(p.playing).toBe(true)
    let frames = 0
    while (p.playing && frames < 20000) {
      p.advance(16)
      frames++
    }
    expect(p.t).toBe(2026)
    expect(p.playing).toBe(false)
    // slow by default: 25 years at 0.7 years a second is about 36 seconds, about 2,230 frames of 16 ms
    expect(p.yearsPerSec).toBe(0.7)
    expect(frames).toBeGreaterThan(2100)
    expect(frames).toBeLessThan(2350)
  })

  it('moves smoothly: no jump bigger than the frame step, even after a stall', () => {
    const p = new Playback(R, 2005)
    p.play()
    const before = p.t
    p.advance(5000) // a stalled tab: capped at 100 ms
    expect(p.t - before).toBeLessThanOrEqual((100 / 1000) * p.yearsPerSec + 1e-9)
  })

  it('does not move while paused, and a drag pauses', () => {
    const p = new Playback(R, 2010)
    expect(p.advance(16)).toBe(false)
    p.play()
    p.scrub(2020.25)
    expect(p.playing).toBe(false)
    expect(p.t).toBe(2020.25)
  })

  it('cycles through the speeds', () => {
    const p = new Playback(R)
    const seen = new Set<number>()
    for (let i = 0; i < SPEEDS.length; i++) {
      seen.add(p.yearsPerSec)
      p.cycleSpeed()
    }
    expect(seen.size).toBe(SPEEDS.length)
  })
})

describe('keyboard', () => {
  it('steps by a year, snaps to whole years, and jumps to the ends', () => {
    expect(timeForKey('ArrowRight', false, 2010.4, R)).toBe(2011)
    expect(timeForKey('ArrowLeft', false, 2010.4, R)).toBe(2010)
    expect(timeForKey('ArrowLeft', false, 2001, R)).toBe(2001)
    expect(timeForKey('ArrowRight', true, 2010, R)).toBeCloseTo(2010.1)
    expect(timeForKey('Home', false, 2010, R)).toBe(2001)
    expect(timeForKey('End', false, 2010, R)).toBe(2026)
    expect(timeForKey('x', false, 2010, R)).toBeNull()
  })
})

describe('rough areas', () => {
  it('rounds so an estimate does not claim more than it knows', () => {
    expect(roughKm2(0)).toBe('under 1')
    expect(roughKm2(0.3)).toBe('under 1')
    expect(roughKm2(3.4)).toBe('3')
    expect(roughKm2(47.8)).toBe('50')
    expect(roughKm2(94)).toBe('95')
    expect(roughKm2(413)).toBe('410')
    expect(roughKm2(11650)).toBe('11,700')
  })
})
