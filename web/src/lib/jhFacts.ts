/**
 * Facts and rankings for the Jharkhand map assistant. Pure: no React, no map.
 *
 * Every figure the assistant shows is read here from district_profiles.json (built by
 * ingest/scripts/jharkhand/district_profiles.py), together with its source. The model never supplies a number:
 * it only names a district and which fields to show.
 */

export interface DistrictProfile {
  area_km2: number | null
  area_note?: string | null
  /** the area the forest report used, where it differs from area_km2 */
  area_isfr_km2?: number | null
  population_2011: number | null
  forest_km2: number | null
  forest_pct: number | null
  elevation_median_m: number | null
  elevation_max_m: number | null
  monitors_continuous_in_feed: number | null
  monitors_manual_namp: number | null
  monitors_planned_jspcb: number | null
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
  groundwater?: { stage_pct: number | null; net_ham: number | null; draft_ham: number | null; blocks: Record<string, number> } | null
}

export interface ProfilesDoc {
  sources: Record<string, string>
  districts: Record<string, DistrictProfile>
}

export type FactField =
  | 'area' | 'population' | 'forest_pct' | 'forest_km2' | 'builtup_pct'
  | 'monitors_continuous' | 'monitors_manual' | 'monitors_planned'
  | 'annual_rainfall' | 'monsoon_rain_pct' | 'winter_wind_speed' | 'winter_wind_from' | 'monsoon_wind_from'
  | 'groundwater_stage'

interface FieldDef {
  /** A text value (e.g. a compass direction); such fields cannot be ranked. */
  text?: (p: DistrictProfile) => string | null | undefined
  label: string
  unit: string
  get: (p: DistrictProfile) => number | null | undefined
  decimals?: number
  source: string
}

const ISFR = 'Forest Survey of India, ISFR 2023'
const ESA = 'Estimate by Vayu Gati: share of ESA WorldCover 2021 pixels (satellite, 10 m), not an official figure'

const CGWB = 'Central Ground Water Board, Dynamic Ground Water Resources of India 2025, via India-WRIS'
const ERA5 = 'Estimate by Vayu Gati from ERA5 reanalysis (ECMWF / Copernicus), 2015-2024, about a 30 km grid: the area\'s climate, not a town\'s, and not an official figure'

export const FIELD_DEFS: Record<FactField, FieldDef> = {
  area: { label: 'Area', unit: ' km²', get: (p) => p.area_km2, source: 'Survey of India area in ISFR 2023 (Kodarma, Hazaribagh: district website)' },
  population: { label: 'Population (2011)', unit: '', get: (p) => p.population_2011, source: 'Census of India 2011, Table A-02' },
  forest_pct: { label: 'Forest cover', unit: '%', get: (p) => p.forest_pct, decimals: 1, source: ISFR },
  forest_km2: { label: 'Forest area', unit: ' km²', get: (p) => p.forest_km2, decimals: 0, source: ISFR },
  builtup_pct: { label: 'Built-up land (estimate)', unit: '%', get: (p) => p.landcover_pct?.['Built-up'], decimals: 1, source: ESA },
  monitors_continuous: { label: 'Continuous air monitors in the CPCB feed', unit: '', get: (p) => p.monitors_continuous_in_feed, source: 'CPCB real-time feed, 5 Nov 2026' },
  monitors_manual: { label: 'Manual air monitors', unit: '', get: (p) => p.monitors_manual_namp, source: 'CPCB NAMP station list, 19 Nov 2024' },
  monitors_planned: { label: 'Continuous monitors planned', unit: '', get: (p) => p.monitors_planned_jspcb, source: 'JSPCB tender, 6 Dec 2025' },
  winter_wind_from: { label: 'Winter wind mostly from (Dec-Feb, estimate)', unit: '', get: () => null, text: (p) => p.climate?.wind_from?.winter, source: ERA5 },
  monsoon_wind_from: { label: 'Monsoon wind mostly from (Jun-Sep, estimate)', unit: '', get: () => null, text: (p) => p.climate?.wind_from?.monsoon, source: ERA5 },
  annual_rainfall: { label: 'Average yearly rainfall (estimate)', unit: ' mm', get: (p) => p.climate?.rain_annual_mm, source: ERA5 },
  monsoon_rain_pct: { label: 'Share of rain in the monsoon (Jun-Sep, estimate)', unit: '%', get: (p) => p.climate?.rain_monsoon_pct, decimals: 1, source: ERA5 },
  groundwater_stage: { label: 'Ground water drawn each year (share of what is replenished)', unit: '%', get: (p) => p.groundwater?.stage_pct, decimals: 1, source: CGWB },
  winter_wind_speed: { label: 'Average winter wind speed (Dec-Feb, estimate)', unit: ' m/s', get: (p) => p.climate?.wind_mean_ms?.winter, decimals: 1, source: ERA5 },
}

export function formatValue(f: FactField, v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return 'NA'
  const d = FIELD_DEFS[f]
  const s = new Intl.NumberFormat('en-IN', { maximumFractionDigits: d.decimals ?? 0 }).format(v)
  return `${s}${d.unit}`
}

export interface FactRow { field: FactField; label: string; value: string; source: string; note?: string }

/** The rows for one district. Unknown district: null. */
/** Hazaribagh and Kodarma: the forest report's area for the district differs from the area shown (the district website's). */
export function areasDiffer(p: { area_note?: string | null; area_isfr_km2?: number | null; area_km2?: number | null }): boolean {
  return Boolean(p.area_note) && p.area_isfr_km2 != null && p.area_isfr_km2 !== p.area_km2
}

export function factsFor(doc: ProfilesDoc, district: string, fields: FactField[]): FactRow[] | null {
  const p = doc.districts[district]
  if (!p) return null
  const differ = areasDiffer(p)
  const km = (v: number | null | undefined) => (v == null ? '' : v.toLocaleString('en-IN'))
  return fields.map((field) => {
    const d = FIELD_DEFS[field]
    let source = d.source
    let note: string | undefined
    if (field === 'area') {
      // the usual source for 22 districts; the other two say where their figure comes from
      source = p.area_note ? 'District website (see the note)' : 'Survey of India area, in FSI India State of Forest Report 2023'
      note = p.area_note ?? undefined
    } else if ((field === 'forest_pct' || field === 'forest_km2') && differ) {
      note = `The forest report measured this on its own area for the district, ${km(p.area_isfr_km2)} km², not the ${km(p.area_km2)} km² shown as the area here.`
    }
    return { field, label: d.label, value: d.text ? (d.text(p) ?? 'NA') : formatValue(field, d.get(p)), source, note }
  })
}

export interface RankRow { district: string; value: number; text: string; areaDiffers?: boolean }

/** All districts ranked by a field; districts without a value (NA) are left out. */
export function rankDistricts(doc: ProfilesDoc, field: FactField, order: 'desc' | 'asc', limit: number): RankRow[] {
  const d = FIELD_DEFS[field]
  const rows: RankRow[] = []
  for (const [district, p] of Object.entries(doc.districts)) {
    const v = d.get(p)
    if (v != null && !Number.isNaN(v)) rows.push({ district, value: v, text: formatValue(field, v), ...(field === 'forest_pct' && areasDiffer(p) ? { areaDiffers: true } : {}) })
  }
  rows.sort((a, b) => (order === 'desc' ? b.value - a.value : a.value - b.value) || a.district.localeCompare(b.district))
  return rows.slice(0, Math.max(1, Math.min(limit, 10)))
}

/** Which of the checked sources a ranking draws on (for the card footer). */
export function fieldSource(field: FactField): string {
  return FIELD_DEFS[field].source
}


export interface OverviewRow { label: string; value: string; source: string }

/** The whole state, summed or extremised from the checked district profiles. */
export function stateOverview(doc: ProfilesDoc): OverviewRow[] {
  const ds = Object.entries(doc.districts)
  const sum = (get: (p: DistrictProfile) => number | null | undefined) =>
    ds.reduce((t, [, p]) => t + (get(p) ?? 0), 0)
  const fmt = (n: number, d = 0) => new Intl.NumberFormat('en-IN', { maximumFractionDigits: d }).format(n)
  const isfrArea = sum((p) => (p as DistrictProfile & { area_isfr_km2?: number }).area_isfr_km2 ?? p.area_km2)
  const forest = sum((p) => p.forest_km2)
  const most = (get: (p: DistrictProfile) => number | null | undefined) =>
    ds.reduce((best, [n, p]) => ((get(p) ?? -1) > (get(best[1]) ?? -1) ? [n, p] : best), ds[0])[0]
  const rows: OverviewRow[] = [
    { label: 'Districts', value: String(ds.length), source: 'Census of India 2011' },
    { label: 'Population (2011)', value: fmt(sum((p) => p.population_2011)), source: FIELD_DEFS.population.source },
    { label: 'Area', value: `${fmt(isfrArea)} km²`, source: 'Survey of India, in ISFR 2023' },
    { label: 'Forest cover', value: `${fmt(forest)} km² (${fmt((forest / isfrArea) * 100, 1)}% of the state)`, source: ISFR },
    { label: 'Most populous district', value: most((p) => p.population_2011), source: FIELD_DEFS.population.source },
    { label: 'Most forest', value: most((p) => p.forest_km2), source: ISFR },
    { label: 'Continuous air monitors in the CPCB feed', value: fmt(sum((p) => p.monitors_continuous_in_feed)), source: FIELD_DEFS.monitors_continuous.source },
  ]
  return rows
}
