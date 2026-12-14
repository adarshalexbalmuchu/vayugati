/**
 * The fluoride and nitrate of a tested well (waterquality.geojson), worked into what its chart draws: the values as published, the
 * permissible limit (BIS IS 10500), and a sentence saying which tests were over it. Pure.
 */
import { WATER_TEST_COLORS } from './contextLayers'

export interface WaterGauge {
  key: 'f' | 'no3'
  label: string
  limit: number
  /** the right-hand end of the bars: twice the limit, or more if a value goes beyond */
  max: number
  tests: { when: 'Before monsoon' | 'After monsoon'; value: number | null; over: boolean }[]
  verdict: string
  over: boolean
  colour: string
}

/** Permissible limits in drinking water (BIS IS 10500), mg per litre. */
export const LIMITS = { f: 1.5, no3: 45 } as const

const CHEMICALS = [
  { key: 'f', label: 'Fluoride', limit: LIMITS.f, colour: WATER_TEST_COLORS.fluoride },
  { key: 'no3', label: 'Nitrate', limit: LIMITS.no3, colour: WATER_TEST_COLORS.nitrate },
] as const

function verdictOf(tests: WaterGauge['tests']): string {
  const done = tests.filter((t) => t.value != null)
  const over = done.filter((t) => t.over)
  if (!done.length) return 'Not sampled'
  if (!over.length) return done.length > 1 ? 'Within the limit in both tests' : 'Within the limit in the one test'
  if (over.length > 1) return 'Over the limit in both tests'
  return `Over the limit ${over[0].when.toLowerCase().replace('monsoon', 'the monsoon')}`
}

export function waterGauges(props: Record<string, unknown>): WaterGauge[] {
  return CHEMICALS.map((c) => {
    const tests = ([['pre', 'Before monsoon'], ['post', 'After monsoon']] as const).map(([season, when]) => {
      const raw = props[`${season}_${c.key}`]
      const value = raw == null || raw === '' ? null : Number(raw)
      return { when, value, over: value != null && value > c.limit }
    })
    return {
      key: c.key, label: c.label, limit: c.limit, colour: c.colour, tests,
      max: Math.max(2 * c.limit, ...tests.map((t) => (t.value ?? 0) * 1.1)),
      verdict: verdictOf(tests),
      over: tests.some((t) => t.over),
    }
  })
}

export const WATER_TEST_NOTE = 'One sample each time, from this well only: it may differ today. Within a limit does not mean safe to drink: arsenic and iron are not in these results.'
