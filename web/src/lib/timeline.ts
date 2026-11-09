/**
 * Playback and arithmetic for the time slider (pure: no DOM, no map). Time is a continuous year number t in [start, end]: t = 2014.5 is the
 * middle of 2014, and t = end means every year from `start` to end - 1 has passed. The picture is drawn from t on the GPU, so any t is
 * smooth, not only whole years.
 */
export interface TimeRange {
  /** The first year of the series (events of this year start to appear at t = start). */
  start: number
  /** One after the last year: at t = end the whole series has happened. */
  end: number
}

/** Playback speeds: years of data per second of real time. */
export const SPEEDS = [
  { label: 'Slow', yearsPerSec: 0.7 }, // 25 years in about 36 seconds: slow enough to follow where each patch appears
  { label: 'Normal', yearsPerSec: 1.4 },
  { label: 'Fast', yearsPerSec: 2.8 },
] as const

export const clampTime = (t: number, r: TimeRange): number => Math.min(r.end, Math.max(r.start, t))

/** The year to name for t: whole years, never the one after the last (t = end reads as the last year). */
export const displayYear = (t: number, r: TimeRange): number => Math.min(Math.floor(clampTime(t, r)), r.end - 1)

/** A play head that moves with real time. Pure state: the owner calls `advance` from its animation frame and redraws when it returns true. */
export class Playback {
  t: number
  playing = false
  speedIndex = 0
  constructor(readonly range: TimeRange, t?: number) {
    this.t = clampTime(t ?? range.end, range)
  }

  get yearsPerSec(): number {
    return SPEEDS[this.speedIndex].yearsPerSec
  }

  /** Start playing; from the end, start again from the beginning. */
  play(): void {
    if (this.t >= this.range.end - 1e-6) this.t = this.range.start
    this.playing = true
  }

  pause(): void {
    this.playing = false
  }

  toggle(): void {
    if (this.playing) this.pause()
    else this.play()
  }

  /** Move the play head by hand (a drag or a key): it pauses. */
  scrub(t: number): void {
    this.playing = false
    this.t = clampTime(t, this.range)
  }

  cycleSpeed(): void {
    this.speedIndex = (this.speedIndex + 1) % SPEEDS.length
  }

  /** Advance by `dtMs` of real time (capped, so a stalled tab does not jump). Returns true when t changed. Stops by itself at the end. */
  advance(dtMs: number): boolean {
    if (!this.playing) return false
    const before = this.t
    this.t = clampTime(this.t + (Math.min(dtMs, 100) / 1000) * this.yearsPerSec, this.range)
    if (this.t >= this.range.end) this.playing = false
    return this.t !== before
  }
}

/** Keyboard on the scrubber: arrows move by a year (a tenth with Shift), Home and End jump. Returns the new t, or null for other keys. */
export function timeForKey(key: string, shift: boolean, t: number, r: TimeRange): number | null {
  const step = shift ? 0.1 : 1
  if (key === 'ArrowRight' || key === 'ArrowUp') return clampTime((shift ? t : Math.floor(t + 1e-9)) + step, r)
  if (key === 'ArrowLeft' || key === 'ArrowDown') return clampTime((shift ? t : Math.ceil(t - 1e-9)) - step, r)
  if (key === 'Home') return r.start
  if (key === 'End') return r.end
  return null
}

