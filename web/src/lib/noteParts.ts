/**
 * A layer's note in short sections, assigned by hand, layer by layer: what it shows (the first sentence), what it cannot tell (limits), and
 * the rest (how to read it). Each entry is how a sentence begins. A layer that is not listed here, or whose note no longer matches its list
 * exactly, keeps its note together: nothing is sorted by guesswork. Words are never changed.
 */
import type { CityContextLayerKey } from './contextLayers'

export interface NoteParts { shows: string; read: string[]; limits: string[] }

export const NOTE_SECTIONS: Partial<Record<CityContextLayerKey, { read: string[]; limits: string[] }>> = {
  watertests: { read: ['Coloured if', 'Click a well'], limits: ['Pale blue:', 'Only these wells', 'Arsenic and iron'] },
  no2change: { read: ['Sentinel-5P TROPOMI', 'Higher over'], limits: ['It is a column', 'Clouds leave gaps'] },
  rainchange: { read: ['CHIRPS (Funk', 'Over the state it averages'], limits: ['One year says'] },
  airmonitors: { read: ['A dot is drawn'], limits: ['Not a complete list'] },
  monitors: { read: [], limits: ['A register of sites', 'No counts or readings'] },
  groundwater: { read: ['Click a block'], limits: ['The status is for the whole block'] },
}

export function sentences(note: string): string[] {
  return note.trim().split(/(?<=[.!?])\s+(?=[A-Z("'])/).filter(Boolean)
}

/** The note in its sections, or null where the layer's note is to be shown whole. */
export function noteParts(key: CityContextLayerKey, note: string): NoteParts | null {
  const plan = NOTE_SECTIONS[key]
  if (!plan) return null
  const [shows, ...rest] = sentences(note)
  const starts = [...plan.read, ...plan.limits]
  // every sentence after the first has exactly one place, and every place has its sentence
  if (!shows || rest.length !== starts.length || !starts.every((s) => rest.filter((x) => x.startsWith(s)).length === 1)) return null
  const pick = (list: string[]) => list.map((s) => rest.find((x) => x.startsWith(s))!)
  return { shows, read: pick(plan.read), limits: pick(plan.limits) }
}
