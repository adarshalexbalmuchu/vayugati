/** The words for the counts of lib/regionMeasures.ts and the stretches of lib/riverQuality.ts, in English (the card; the report says them in the reader's language itself). */
import type { Measures, StationKind } from './regionMeasures'
import type { PollutedStretch } from './riverQuality'

export const STATION_LABEL: Record<StationKind, string> = {
  groundwater_level: 'ground water level wells',
  rainfall: 'rainfall gauges',
  water_quality: 'water quality stations',
  reservoir: 'reservoir stations',
}
const n = (v: number) => v.toLocaleString('en-IN')

export function stationText(kind: StationKind, count: number): string {
  return `${STATION_LABEL[kind]}: ${n(count)}`
}

export function wellsText(w: Measures['wells']): string {
  return `${n(w.tested)} tested: ${n(w.overFluoride)} over the fluoride limit, ${n(w.overNitrate)} over the nitrate limit`
}

/** The sources villages list, most listed first: "Hand pump 1,050, Tube well or borehole 800 (of 1,204 villages with a record)". */
export function villageSourcesText(v: Measures['villages'], names: string[], top = 4): string {
  const rows = names.map((s, i) => ({ s, c: v.counts[i] })).filter((x) => x.c > 0).sort((a, b) => b.c - a.c).slice(0, top)
  return `${rows.map((x) => `${x.s} ${n(x.c)}`).join(', ')} (of ${n(v.recorded)} villages with a record)`
}

export function stretchText(s: PollutedStretch): string {
  return `${s.stretch}; highest BOD ${s.bodMax} mg/l; priority ${s.priority}`
}
