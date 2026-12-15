/** The words for the counts of lib/regionMeasures.ts. */
import type { StationKind } from './regionMeasures'

export const STATION_LABEL: Record<StationKind, string> = {
  groundwater_level: 'ground water level wells',
  rainfall: 'rainfall gauges',
  water_quality: 'water quality stations',
  reservoir: 'reservoir stations',
}
