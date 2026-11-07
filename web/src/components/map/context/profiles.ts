import type { ElevationRanges } from '../../../lib/elevationScale'


/** district_profiles.json, built by ingest/scripts/jharkhand/district_profiles.py. */
export interface DistrictProfile {
  area_km2: number | null
  area_isfr_km2?: number | null
  area_note?: string | null
  population_2011: number | null
  forest_km2: number | null
  forest_pct: number | null
  forest_very_dense_km2: number | null
  forest_moderately_dense_km2: number | null
  forest_open_km2: number | null
  elevation_median_m: number | null
  elevation_max_m: number | null
  power_plants: { name: string; operator: string }[]
  large_works: { name: string; operator: string }[]
  monitors_continuous_in_feed: number | null
  monitors_manual_namp: number | null
  monitors_planned_jspcb: number | null
  groundwater?: { stage_pct: number | null; net_ham: number | null; draft_ham: number | null; blocks: Record<string, number> } | null
  mining_area_km2: number | null
  landcover_pct?: Record<string, number> | null
  climate?: {
    rain_annual_mm: number
    rain_monsoon_pct: number | null
    rain_monthly_mm: number[]
    wind_mean_ms: Record<string, number | null>
    wind_from: Record<string, string | null>
    rose_all_pct: number[]
    rose_winter_pct: number[]
  } | null
}
export interface ProfilesDoc {
  sources: Record<string, string>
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

export const LC_COLORS: Record<string, string> = {
  'Tree cover': '#006400', Shrubland: '#FFBB22', Grassland: '#FFFF4C', Cropland: '#F096FF', 'Built-up': '#FA0000',
  'Bare / sparse vegetation': '#B4B4B4', 'Permanent water': '#0064C8', 'Herbaceous wetland': '#0096A0',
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
