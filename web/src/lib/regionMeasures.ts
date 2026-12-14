/**
 * What is measured and reported on a stretch of land, counted from published layers: the India-WRIS monitoring stations, the wells the Central Ground
 * Water Board tested (with the drinking-water limits), and the drinking water sources the 2011 Census village directory lists. These are counts of
 * published records (a station, a tested well, a village that lists a source), not estimates of water quality or supply. Pure.
 */
import type { FeatureCollection } from 'geojson'
import { LIMITS } from './waterTests'

export type StationKind = 'groundwater_level' | 'water_quality' | 'rainfall' | 'reservoir'
export const STATION_KINDS: StationKind[] = ['groundwater_level', 'rainfall', 'water_quality', 'reservoir']

export interface Measures {
  stations: Record<StationKind, number>
  /** the names of the river-quality and reservoir stations (there are few); the others are only counted */
  stationNames: string[]
  wells: { tested: number; overFluoride: number; overNitrate: number }
  villages: { total: number; recorded: number; /** villages listing each source, in the order of `sources` */ counts: number[] }
}

export interface VillageDetails { fields: string[]; water_sources: string[]; villages: Record<string, (string | number | null)[]> }

export function emptyMeasures(sources: number): Measures {
  return {
    stations: { groundwater_level: 0, water_quality: 0, rainfall: 0, reservoir: 0 }, stationNames: [],
    wells: { tested: 0, overFluoride: 0, overNitrate: 0 },
    villages: { total: 0, recorded: 0, counts: new Array(sources).fill(0) },
  }
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const point = (f: { geometry: { type: string; coordinates?: unknown } | null }): [number, number] | null => {
  const c = f.geometry?.type === 'Point' ? (f.geometry.coordinates as number[]) : null
  return c && c.length >= 2 ? [c[0], c[1]] : null
}

export function measuresIn(
  inside: (lng: number, lat: number) => boolean,
  src: { monitors: FeatureCollection | null; wells: FeatureCollection | null; places: FeatureCollection; details: VillageDetails | null },
): Measures {
  const m = emptyMeasures(src.details?.water_sources.length ?? 0)
  for (const f of src.monitors?.features ?? []) {
    const p = point(f as never)
    const kind = f.properties?.kind as StationKind
    if (!p || !(kind in m.stations) || !inside(p[0], p[1])) continue
    m.stations[kind] += 1
    if (kind === 'water_quality' || kind === 'reservoir') m.stationNames.push(String(f.properties?.name ?? '').trim())
  }
  for (const f of src.wells?.features ?? []) {
    const p = point(f as never)
    if (!p || !inside(p[0], p[1])) continue
    const pr = f.properties ?? {}
    const f1 = [num(pr.pre_f), num(pr.post_f)], n1 = [num(pr.pre_no3), num(pr.post_no3)]
    if (f1.every((v) => v == null) && n1.every((v) => v == null)) continue
    m.wells.tested += 1
    if (f1.some((v) => v != null && v > LIMITS.f)) m.wells.overFluoride += 1
    if (n1.some((v) => v != null && v > LIMITS.no3)) m.wells.overNitrate += 1
  }
  const at = src.details ? src.details.fields.indexOf('water_sources_mask') : -1
  for (const f of src.places.features) {
    if (f.properties?.kind !== 'village') continue
    const p = point(f as never)
    if (!p || !inside(p[0], p[1])) continue
    m.villages.total += 1
    const row = src.details?.villages[String(f.properties?.code)]
    const mask = row && at >= 0 ? num(row[at]) : null
    if (mask == null || mask < 0) continue
    m.villages.recorded += 1
    for (let i = 0; i < m.villages.counts.length; i++) if ((mask >> i) & 1) m.villages.counts[i] += 1
  }
  m.stationNames = [...new Set(m.stationNames.filter(Boolean))]
  return m
}
