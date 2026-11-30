/**
 * The command box on the 3D slab page: plain typed commands ("show Ranchi, satellite 2000, show roads and rivers, wind on") turned into actions.
 * It is a fixed set of words, not a language model: what it does not recognise it says so, and never guesses.
 */
import { CIRCLE_MAX_KM, CIRCLE_MIN_KM } from './airScene'
import type { CityContextLayerKey } from './contextLayers'

export type LayerName = CityContextLayerKey

export type SceneAction =
  | { type: 'area'; slug: string; name: string }
  | { type: 'circle'; lat: number; lon: number; km: number; name: string }
  | { type: 'ground'; mode: string; label: string }
  | { type: 'no2'; year: string | null }
  | { type: 'layer'; key: LayerName; on: boolean; label: string }
  | { type: 'stretch'; value: number }
  | { type: 'wind'; on: boolean }
  | { type: 'follow'; on: boolean }
  | { type: 'layers_off' }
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

// The words for each map layer the slab can show. Longer phrases are tried first, so "coal power plants" is not read as "coal" and "mine areas" is not "mines".
const LAYER_WORDS: { key: LayerName; label: string; words: string[] }[] = [
  { key: 'districts', label: 'State and district outlines', words: ['district outlines', 'district outline', 'district edges', 'district edge', 'outlines', 'outline', 'boundaries'] },
  { key: 'blocks', label: 'Blocks', words: ['blocks', 'block boundaries'] },
  { key: 'constituencies', label: 'Assembly constituencies', words: ['constituencies', 'assembly constituencies'] },
  { key: 'localgov', label: 'Block and panchayat headquarters', words: ['panchayat', 'panchayats', 'block headquarters'] },
  { key: 'landcover', label: 'Land cover', words: ['land cover', 'landcover'] },
  { key: 'nightlights', label: 'Night lights', words: ['night lights', 'lights at night'] },
  { key: 'protected', label: 'Protected areas', words: ['protected areas', 'protected area', 'national parks', 'sanctuaries'] },
  { key: 'landmarks', label: 'Peaks and waterfalls', words: ['peaks', 'waterfalls'] },
  { key: 'airmonitors', label: 'Air monitors', words: ['air monitors', 'monitors', 'monitor', 'stations'] },
  { key: 'monitors', label: 'Water monitoring sites', words: ['water monitors', 'water monitoring', 'water monitoring sites'] },
  { key: 'majorrivers', label: 'Major rivers', words: ['major rivers', 'rivers', 'river'] },
  { key: 'basins', label: 'River basins', words: ['river basins', 'basins', 'basin'] },
  { key: 'water', label: 'Named streams and lakes', words: ['streams', 'stream', 'lakes', 'lake'] },
  { key: 'canals', label: 'Canals', words: ['canals', 'canal'] },
  { key: 'dams', label: 'Large dams', words: ['dams', 'dam'] },
  { key: 'groundwater', label: 'Ground water by block', words: ['ground water', 'groundwater'] },
  { key: 'watertests', label: 'Tested wells', words: ['tested wells', 'fluoride', 'nitrate', 'water quality'] },
  { key: 'aquifers', label: 'Major aquifers', words: ['aquifers', 'aquifer'] },
  { key: 'surfacewater', label: 'Surface water over time', words: ['surface water'] },
  { key: 'waterbodies', label: 'Water bodies by block', words: ['water bodies', 'ponds', 'tanks'] },
  { key: 'seismic', label: 'Earthquake zones', words: ['earthquake zones', 'earthquake', 'seismic'] },
  { key: 'floodextent', label: 'Flood extent', words: ['flood extent', 'floods', 'flood'] },
  { key: 'places', label: 'Towns and villages', words: ['town names', 'towns', 'town', 'villages', 'cities', 'city', 'places', 'names'] },
  { key: 'population', label: 'Population density', words: ['population', 'density'] },
  { key: 'services', label: 'Markets, banks, fuel and bus stands', words: ['markets', 'banks', 'fuel', 'bus stands'] },
  { key: 'railways', label: 'Railways and stations', words: ['railways', 'railway', 'railway lines'] },
  { key: 'roads', label: 'Main roads', words: ['roads', 'road'] },
  { key: 'power', label: 'Power lines and substations', words: ['power lines', 'substations'] },
  { key: 'coalmines', label: 'Coal mines', words: ['coal mines', 'coal mine', 'mines', 'mine', 'mine areas', 'mine area'] },
  { key: 'mining', label: 'Mines and quarries', words: ['quarries', 'quarry', 'all mines', 'mines and quarries'] },
  { key: 'ironmines', label: 'Iron ore mines', words: ['iron mines', 'iron ore mines', 'iron ore'] },
  { key: 'steelplants', label: 'Steel plants', words: ['steel plants', 'steel'] },
  { key: 'cementplants', label: 'Cement plants', words: ['cement plants', 'cement'] },
  { key: 'brickyards', label: 'Brick yards and clay pits', words: ['brick yards', 'brickyards', 'brick kilns', 'clay pits'] },
  { key: 'coalplants', label: 'Coal power plants', words: ['coal power plants', 'coal plants', 'power plants'] },
  { key: 'renewables', label: 'Solar and hydro plants', words: ['solar', 'hydro plants', 'renewables'] },
]
const WORD_TABLE = LAYER_WORDS.flatMap((l) => l.words.map((w) => ({ word: w, key: l.key, label: l.label }))).sort((a, b) => b.word.length - a.word.length)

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
  if (/\b(all layers|every layer|clear layers|layers)\b/.test(c) && OFF.test(c)) return [{ type: 'layers_off' }]
  if (/\b(wind|wind flow|streaks|smoke)\b/.test(c)) return [{ type: 'wind', on: !OFF.test(c) }]
  if (/\b(follow water|water flow|trace water|trace the water)\b/.test(c)) return [{ type: 'follow', on: !OFF.test(c) }]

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
  const hit = WORD_TABLE.find((l) => has(c, l.word))
  if (hit) return [{ type: 'layer', key: hit.key, on: !OFF.test(c), label: hit.label }] // "show", "on" or just the name all mean on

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

export const COMMAND_HELP = 'Try: show Ranchi · circle 10 km around Dhanbad · show roads and rivers · hide mines · wind on · follow water · satellite 2000 · colours · stretch 8 · reset'

export function describe(actions: SceneAction[]): string {
  return actions
    .map((a) => {
      if (a.type === 'area') return `Showing ${a.name}`
      if (a.type === 'circle') return `Cutting a ${a.km} km circle around ${a.name}`
      if (a.type === 'ground') return `Ground: ${a.label}`
      if (a.type === 'no2') return a.year ? `Satellite NO₂ ${a.year} on the ground` : 'Satellite NO₂ off'
      if (a.type === 'layer') return `${a.label} ${a.on ? 'on' : 'off'}`
      if (a.type === 'stretch') return `Hills stretched ×${a.value}`
      if (a.type === 'wind') return `Wind flow ${a.on ? 'on' : 'off'}`
      if (a.type === 'follow') return a.on ? 'Follow water on: click the ground' : 'Follow water off'
      if (a.type === 'layers_off') return 'All layers off'
      return 'View reset'
    })
    .join(' · ')
}
