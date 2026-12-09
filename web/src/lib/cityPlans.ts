/**
 * What the city clean-air action plans say, for the three districts that have one (Dhanbad, Ranchi, Purbi Singhbhum = Jamshedpur).
 * The file is built by ingest/scripts/jharkhand/plan_units.py: yearly PM10 from PRANA, the monitors the plan lists, the places it names
 * for each source of pollution, and the industrial units in its table (Ranchi, Jamshedpur). Everything is as printed; the sector
 * a unit is filed under is our grouping of its printed product, for browsing only.
 */

export interface PlanUnit { n: number; name: string; address: string; product: string; sector: string; outline?: boolean; site?: string }
export interface CityPlan {
  district: string
  city: string
  plan: string
  short: string
  /** what the plan says about monitors, as one or two sentences; the live-feed count is added when it is shown */
  monitors: string
  places_table: string
  places: [string, string][]
  /** counts printed in the plan, for the monitor graphic: [label, number, 'needed' | 'listed'] */
  monitor_rows: Record<'live' | 'manual', [string, number, 'needed' | 'listed'][]>
  pm10: number[]
  units?: PlanUnit[]
  units_table?: string
  units_area?: string
}
export interface CityPlansDoc {
  pm10: { years: string[]; limit: number; source: string }
  districts: Record<string, CityPlan>
}

const cache = new Map<string, Promise<CityPlansDoc | null>>()
export function loadCityPlans(base: string): Promise<CityPlansDoc | null> {
  let p = cache.get(base)
  if (!p) {
    p = fetch(`${base}/city_plans.json`).then((r) => (r.ok ? (r.json() as Promise<CityPlansDoc>) : null)).catch(() => null)
    cache.set(base, p)
  }
  return p
}

/** The sentence over the yearly PM10 line: a count of published yearly figures against the national limit. No figure of our own. */
export function pm10Heading(city: string, values: number[], years: string[], limit: number): string {
  const n = values.length
  const above = values.filter((v) => v > limit).length
  const span = `${years[0]} to ${years[years.length - 1]}`
  if (above === n) return `${city}’s yearly PM10 was above the national limit in all ${n} years, ${span}`
  if (above === 0) return `${city}’s yearly PM10 was within the national limit in all ${n} years, ${span}`
  return `${city}’s yearly PM10 was above the national limit in ${above} of ${n} years, ${span}`
}

/** What the live feed holds for the district today, to follow the plan's own count of monitors. */
export function liveFeedClause(live: number | null | undefined, planListedLive = 0): string {
  if (live == null) return ''
  if (live === 0) {
    return planListedLive > 0
      ? 'The national live feed lists none in the district now, so the live monitor the plan named in 2021 is not in the feed today. Our data does not say why.'
      : 'The national live feed lists none in the district now.'
  }
  return `The national live feed lists ${live} in the district now.`
}

/** Sectors in the order they are shown: the ones that burn or grind or carry dust first, then the rest. */
export const SECTOR_ORDER = [
  'Power', 'Cement and concrete', 'Steel, metal and foundry', 'Ceramics and refractories', 'Chemicals, explosives and fuel',
  'Stone and minerals', 'Waste processing', 'Engineering and vehicles', 'Plastics and rubber', 'Food and mills',
  'Railways, water and sewage', 'Hotels, housing and shops', 'Other',
]

export function unitsBySector(units: PlanUnit[]): { sector: string; units: PlanUnit[] }[] {
  const by = new Map<string, PlanUnit[]>()
  for (const u of units) by.set(u.sector, [...(by.get(u.sector) ?? []), u])
  const known = SECTOR_ORDER.filter((s) => by.has(s))
  const rest = [...by.keys()].filter((s) => !SECTOR_ORDER.includes(s))
  return [...known, ...rest].map((sector) => ({ sector, units: by.get(sector)! }))
}

/** "1 unit", "85 units" */
export const unitCount = (n: number) => `${n} ${n === 1 ? 'unit' : 'units'}`

export type MonitorRowStyle = 'needed' | 'listed' | 'feed' | 'records'
export interface MonitorRow { label: string; n: number; style: MonitorRowStyle }

/**
 * The rows of the monitor graphic: what the plan says, then what the public lists hold today. The plan's numbers are as printed;
 * the live feed and CPCB's station list are the figures already in the district's profile.
 */
export function monitorRows(plan: CityPlan, liveFeed: number | null | undefined, manualList: number | null | undefined): Record<'live' | 'manual', MonitorRow[]> {
  const own = (k: 'live' | 'manual'): MonitorRow[] => plan.monitor_rows[k].map(([label, n, style]) => ({ label, n, style }))
  return {
    live: [...own('live'), ...(liveFeed == null ? [] : [{ label: 'In the national live feed now', n: liveFeed, style: 'feed' as const }])],
    manual: [...own('manual'), ...(manualList == null ? [] : [{ label: 'In the CPCB station list, 2024', n: manualList, style: 'records' as const }])],
  }
}
