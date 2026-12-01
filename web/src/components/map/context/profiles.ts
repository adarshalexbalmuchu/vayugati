import type { ElevationRanges } from '../../../lib/elevationScale'


/** district_profiles.json, built by ingest/scripts/jharkhand/district_profiles.py. */
export interface DistrictProfile {
  area_km2: number | null
  area_isfr_km2?: number | null
  area_note?: string | null
  population_2011: number | null
  /** Scheduled Caste and Scheduled Tribe people, Census 2011 */
  sc_2011?: number | null
  st_2011?: number | null
  /** named groups, [name, people], largest first (lib/communities.ts) */
  sc_groups?: [string, number][]
  st_groups?: [string, number][]
  forest_km2: number | null
  forest_pct: number | null
  forest_very_dense_km2: number | null
  forest_moderately_dense_km2: number | null
  forest_open_km2: number | null
  elevation_median_m: number | null
  elevation_max_m: number | null
  coal_plants: { name: string; owner: string | null; mw: number | null; status: string | null }[]
  monitors_continuous_in_feed: number | null
  monitors_manual_namp: number | null
  monitors_planned_jspcb: number | null
  groundwater?: { stage_pct: number | null; net_ham: number | null; draft_ham: number | null; blocks: Record<string, number>; year?: number } | null
  mining_area_km2: number | null
  landcover_pct?: Record<string, number> | null
}
export interface ProfilesDoc {
  sources: Record<string, string>
  state_groups?: { st: [string, number][]; sc: [string, number][] }
  districts: Record<string, DistrictProfile>
}

export const profilesCache = new Map<string, Promise<ProfilesDoc | null>>()
export function loadProfiles(base: string): Promise<ProfilesDoc | null> {
  let p = profilesCache.get(base)
  if (!p) {
    p = fetch(`${base}/district_profiles.json`)
      .then((r) => (r.ok ? (r.json() as Promise<ProfilesDoc>) : null))
      .catch(() => null)
    profilesCache.set(base, p)
  }
  return p
}
export const nf = new Intl.NumberFormat('en-IN')
export const nf1 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 })
export const NA = 'NA'

const elevationCache = new Map<string, Promise<ElevationRanges | null>>()
/** Height ranges of the state and each district (the colour scale of the elevation layer). */
export function loadElevationRanges(base: string): Promise<ElevationRanges | null> {
  let p = elevationCache.get(base)
  if (!p) {
    p = fetch(`${base}/elevation_ranges.json`)
      .then((r) => (r.ok && (r.headers.get('content-type') ?? '').includes('json') ? (r.json() as Promise<ElevationRanges>) : null))
      .catch(() => null)
    elevationCache.set(base, p)
  }
  return p
}
