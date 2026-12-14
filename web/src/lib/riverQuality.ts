/**
 * River stretches the Central Pollution Control Board lists as polluted in Jharkhand, as published: "Polluted River Stretches for Restoration of
 * Water Quality" (CPCB, September 2025), Table 3.13 and its annexures. The rows are copied as printed: the stretch, the highest BOD seen at its
 * monitoring points in 2022 and 2023 (mg per litre) and the priority class CPCB gave it (III is 10.1 to 20 mg/l, IV 6.1 to 10, V 3.1 to 6).
 * A stretch is listed when BOD is over 3 mg/l, the bathing-water criterion. Nothing is worked out here: a river that is not listed was either
 * within the criterion at the points monitored or not monitored. Pure.
 */
import type { FeatureCollection } from 'geojson'

export interface PollutedStretch {
  river: string
  stretch: string
  /** highest BOD observed at the stretch in 2022 and 2023, mg per litre */
  bodMax: number
  priority: 'III' | 'IV' | 'V'
}

export const CPCB_SOURCE = 'Central Pollution Control Board, Polluted River Stretches for Restoration of Water Quality, September 2025 (monitoring of 2022 and 2023)'

export const CPCB_STRETCHES: PollutedStretch[] = [
  { river: 'Harmu', stretch: 'from Harmu Bridge to where it meets the Subarnarekha', bodMax: 13.4, priority: 'III' },
  { river: 'Subarnarekha', stretch: 'from Hatia Road Bridge, Ranchi, to Ghatisla Bridge', bodMax: 6.1, priority: 'IV' },
  { river: 'Damodar', stretch: 'from Rohini Project, Ranchi, to Sindri', bodMax: 5, priority: 'V' },
  { river: 'Galudih', stretch: 'at Galudih Barrage', bodMax: 5, priority: 'V' },
  { river: 'Kharkai', stretch: 'before it meets the Subarnarekha', bodMax: 4.8, priority: 'V' },
  { river: 'Jumar', stretch: 'from Kanke Dam to BIT Mesra, Ranchi', bodMax: 3.9, priority: 'V' },
  { river: 'Garga', stretch: 'near Telmucho Bridge', bodMax: 3.6, priority: 'V' },
  { river: 'Nalkari', stretch: 'tributary at Patratu', bodMax: 3.4, priority: 'V' },
  { river: 'Koel', stretch: 'at Manoharpur, after it meets the Koina', bodMax: 3.2, priority: 'V' },
  { river: 'Koina', stretch: 'at Manoharpur', bodMax: 3.1, priority: 'V' },
]

/** "Subarnarekha river", "Koel River", "Harmu" -> the name CPCB uses, or null. A canal, the North Koel and the Bandi Koel are different waters. */
export function cpcbRiver(name: string | null | undefined): string | null {
  const n = (name ?? '').toLowerCase().replace(/nad[iī]|nala|river/g, '').replace(/\s+/g, ' ').trim()
  if (!n || /canal|north|bandi/.test(n)) return null
  const key = n === 'south koel' ? 'koel' : n
  return CPCB_STRETCHES.find((s) => s.river.toLowerCase() === key)?.river ?? null
}

/** The listed stretches of the rivers that run on the land: the line of a river with a vertex inside counts as on it. */
export function stretchesOn(rivers: FeatureCollection[], inside: (lng: number, lat: number) => boolean): PollutedStretch[] {
  const found = new Set<string>()
  for (const fc of rivers) {
    for (const f of fc.features) {
      const river = cpcbRiver(typeof f.properties?.name === 'string' ? f.properties.name : null)
      if (!river || found.has(river) || !f.geometry) continue
      const g = f.geometry
      const lines = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []
      if (lines.some((l) => l.some((p) => inside(p[0], p[1])))) found.add(river)
    }
  }
  return CPCB_STRETCHES.filter((s) => found.has(s.river))
}
