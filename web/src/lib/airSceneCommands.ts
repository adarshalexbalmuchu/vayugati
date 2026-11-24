/**
 * The command box on the "Air today" page: plain typed commands ("show Ranchi, satellite 2000, hide wind") turned into actions.
 * It is a fixed set of words, not a language model: what it does not recognise it says so, and never guesses.
 */
import { CIRCLE_MAX_KM, CIRCLE_MIN_KM } from './airScene'

export type LayerName = 'wind' | 'lid' | 'mines' | 'monitors' | 'lines' | 'leases' | 'places'

export type SceneAction =
  | { type: 'area'; slug: string; name: string }
  | { type: 'circle'; lat: number; lon: number; km: number; name: string }
  | { type: 'ground'; mode: string; label: string }
  | { type: 'no2'; year: string | null }
  | { type: 'layer'; key: LayerName; on: boolean; label: string }
  | { type: 'stretch'; value: number }
  | { type: 'play'; on: boolean }
  | { type: 'reset' }

export interface CommandContext {
  areas: { slug: string; name: string }[]
  years: string[]
  /** years of satellite NO2 pictures, for "show NO2 2023" (optional) */
  no2Years?: string[]
  /** towns and cities, for "circle 10 km around Ranchi" (optional) */
  places?: { name: string; lng: number; lat: number; pop: number }[]
}

export interface CommandResult {
  actions: SceneAction[]
  /** parts of the text that were not understood */
  unknown: string[]
}

/** Other spellings of the district names that appear in the map's data. */
const ALIASES: Record<string, string> = {
  'west singhbhum': 'pashchimi-singhbhum',
  'paschim singhbhum': 'pashchimi-singhbhum',
  'pashchim singhbhum': 'pashchimi-singhbhum',
  'east singhbhum': 'purbi-singhbhum',
  'purba singhbhum': 'purbi-singhbhum',
  koderma: 'kodarma',
  seraikela: 'saraikela-kharsawan',
  saraikela: 'saraikela-kharsawan',
  kharsawan: 'saraikela-kharsawan',
  sahebganj: 'sahibganj',
  pakaur: 'pakur',
  hazaribag: 'hazaribagh',
  jharia: 'belt',
  belt: 'belt',
}

// longer phrases first, so "mine areas" is not read as "mines"
const LAYERS: { key: LayerName; words: string[]; label: string }[] = [
  { key: 'leases', words: ['mine areas', 'mine area', 'leases', 'lease'], label: 'Mine areas' },
  { key: 'lid', words: ['mixing height', 'mixing layer', 'boundary layer', 'mixing', 'lid'], label: 'Mixing height' },
  { key: 'monitors', words: ['air monitors', 'monitors', 'monitor', 'stations', 'station'], label: 'Air monitors' },
  { key: 'mines', words: ['coal mines', 'mines', 'mine'], label: 'Coal mines' },
  { key: 'lines', words: ['rivers', 'river', 'roads', 'road', 'edges', 'edge', 'outline', 'lines'], label: 'Rivers, roads, district edge' },
  { key: 'places', words: ['town names', 'towns', 'town', 'cities', 'city', 'places', 'labels', 'names'], label: 'Town names' },
  { key: 'wind', words: ['wind streaks', 'streaks', 'wind'], label: 'Wind streaks' },
]

const OFF = /\b(hide|off|remove|without|disable|stop showing|no)\b/

const has = (text: string, word: string): boolean => new RegExp(`(^|[^a-z])${word}([^a-z]|$)`).test(text)

export function parseCommand(input: string, ctx: CommandContext): CommandResult {
  const actions: SceneAction[] = []
  const unknown: string[] = []
  const clauses = input
    .toLowerCase()
    .split(/[,;\n]+|(?<!\d)\.|\.(?!\d)|\band\b|\bthen\b/) // a full stop between digits is a decimal point (12.5 km), not the end of a part
    .map((c) => c.trim())
    .filter(Boolean)

  for (const c of clauses) {
    const found = clause(c, ctx)
    if (found.length === 0) unknown.push(c)
    else actions.push(...found)
  }
  return { actions, unknown }
}

function clause(c: string, ctx: CommandContext): SceneAction[] {
  // a round slab: "circle 10 km around Ranchi", "5 km around Dhanbad", "circle near Bokaro" (10 km when no size is said)
  if (/\b(circle|around|radius)\b/.test(c) && ctx.places) {
    const km = c.match(/(\d+(?:\.\d+)?)\s*(?:km|kilomet\w*)/)
    const town = [...ctx.places].sort((a, b) => b.pop - a.pop).find((p) => has(c, p.name.toLowerCase()))
    if (town) {
      const r = Math.min(CIRCLE_MAX_KM, Math.max(CIRCLE_MIN_KM, km ? Number(km[1]) : 10))
      return [{ type: 'circle', lat: town.lat, lon: town.lng, km: r, name: town.name }]
    }
  }
  if (/\b(reset|re-centre|recentre|re-center|recenter|default view)\b/.test(c)) return [{ type: 'reset' }]
  if (/\b(play|animate|start)\b/.test(c)) return [{ type: 'play', on: true }]
  if (/\b(pause|stop)\b/.test(c) && !LAYERS.some((l) => l.words.some((w) => has(c, w)))) return [{ type: 'play', on: false }]

  const stretch = c.match(/\b(?:stretch|exaggerat\w*|hills?|vertical)\D{0,12}(\d+(?:\.\d+)?)/)
  if (stretch) return [{ type: 'stretch', value: Math.min(8, Math.max(1, Number(stretch[1]))) }]

  // satellite NO2 on the ground: "show no2", "no2 2022", "hide no2" (the latest year when none is said)
  if (ctx.no2Years?.length && /(^|[^a-z])(no2|no₂|nitrogen dioxide)([^a-z]|$)/.test(c)) {
    if (OFF.test(c)) return [{ type: 'no2', year: null }]
    return [{ type: 'no2', year: ctx.no2Years.find((y) => has(c, y)) ?? ctx.no2Years[ctx.no2Years.length - 1] }]
  }

  // ground picture: the sharp one, a year, or "colours"
  if (/\b(sharp|sharper|sharpest|sentinel|detailed|hd)\b/.test(c) && !/\bbelt\b/.test(c)) return [{ type: 'ground', mode: 'sharp', label: 'Satellite, 2025 (sharp, Sentinel-2)' }]
  if (/\b(colou?rs?|height colou?rs?|by height)\b/.test(c)) return [{ type: 'ground', mode: 'colours', label: 'Colours by height' }]
  const year = ctx.years.find((y) => has(c, y))
  if (year && !/\b(area|district)\b/.test(c)) return [{ type: 'ground', mode: year, label: `Satellite, ${year}` }]
  if (/\b(satellite|picture|photo|photograph)\b/.test(c)) return [{ type: 'ground', mode: ctx.years[ctx.years.length - 1], label: `Satellite, ${ctx.years[ctx.years.length - 1]}` }]

  // layers
  for (const l of LAYERS) {
    if (l.words.some((w) => has(c, w))) {
      const on = !OFF.test(c) // "show", "on" or just the name all mean on
      return [{ type: 'layer', key: l.key, on, label: l.label }]
    }
  }

  // an area: its name, an alias, or its slug
  const alias = Object.entries(ALIASES).find(([k]) => has(c, k))
  const slug = alias?.[1]
  const byName = ctx.areas
    .filter((a) => a.slug !== 'belt')
    .sort((a, b) => b.name.length - a.name.length)
    .find((a) => has(c, a.name.toLowerCase()) || has(c, a.slug))
  const target = slug ? ctx.areas.find((a) => a.slug === slug) : byName
  if (target) return [{ type: 'area', slug: target.slug, name: target.name }]
  return []
}

export const COMMAND_HELP = 'Try: show Ranchi · circle 10 km around Dhanbad · satellite 2000 · colours · no2 2023 · hide wind · show monitors · stretch 8 · play · reset'

export function describe(actions: SceneAction[]): string {
  return actions
    .map((a) => {
      if (a.type === 'area') return `Showing ${a.name}`
      if (a.type === 'circle') return `Cutting a ${a.km} km circle around ${a.name}`
      if (a.type === 'ground') return `Ground: ${a.label}`
      if (a.type === 'no2') return a.year ? `Satellite NO₂ ${a.year} on the ground` : 'Satellite NO₂ off'
      if (a.type === 'layer') return `${a.label} ${a.on ? 'on' : 'off'}`
      if (a.type === 'stretch') return `Hills stretched ×${a.value}`
      if (a.type === 'play') return a.on ? 'Playing the hours' : 'Paused'
      return 'View reset'
    })
    .join(' · ')
}
