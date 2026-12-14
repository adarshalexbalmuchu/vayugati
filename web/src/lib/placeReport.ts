/**
 * The report for one town or village, section by section, from the datasets the platform already holds: the Census of India 2011 (people,
 * households, Scheduled Tribe and Caste counts, the village directory's land use and drinking water sources) and what the map's layers
 * hold around the place (rivers, dams, protected areas, mines and plants, other settlements, the block's ground water class).
 * Published figures are laid out as published; nothing is summed, ranked or turned into a share. Pure (no DOM).
 */
import type { VillageDetails } from '../components/map/context/popups'
import { casteTribeRows, type CasteTribeDoc, type CasteTribeKey } from './casteTribe'
import type { Say } from './i18n/say'
import type { NearResult } from './nearSite'
import type { ReportSection } from './reportModel'

export interface PlaceInfo {
  kind: 'village' | 'town' | 'city'
  name: string
  district: string | null
  /** the map feature's own properties: pop, hh, km2, code, block, status, sex_ratio */
  props: Record<string, unknown>
}

const CENSUS = 'Census of India 2011: people and households from the Primary Census Abstract; position and other details from the Census directories, via India-WRIS (Ministry of Jal Shakti).'
const LAND_COLOUR: Record<string, string> = {
  net_sown_ha: '#C99A2E', forest_ha: '#2F7D3A', fallow_current_ha: '#DCC48E', fallow_other_ha: '#EBDDB9',
  culturable_waste_ha: '#9CA88B', non_agricultural_ha: '#B5564B', barren_ha: '#A8A29E',
}
const LAND: [string, string][] = [['Net area sown', 'net_sown_ha'], ['Forest', 'forest_ha'], ['Fallow (current)', 'fallow_current_ha'],
  ['Fallow (other)', 'fallow_other_ha'], ['Culturable waste', 'culturable_waste_ha'], ['Non-agricultural use', 'non_agricultural_ha'], ['Barren, uncultivable', 'barren_ha']]

const num = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))
const fmt = (v: unknown, dp = 0): string | null => { const n = num(v); return n == null ? null : n.toLocaleString('en-IN', { maximumFractionDigits: dp }) }
const away = (km: number) => (km <= 0 ? 'inside it' : `${km} km`)

export function casteTribeKey(p: PlaceInfo): CasteTribeKey | null {
  if (p.kind === 'village') return p.props.code == null || p.props.code === '' ? null : { village: String(p.props.code) }
  return { town: `${p.name}|${p.district ?? ''}` }
}

export function placeSections(p: PlaceInfo, details: VillageDetails | null, caste: CasteTribeDoc | null, near: NearResult | null, radiusKm: number, say: Say): ReportSection[] {
  const out: ReportSection[] = []
  const isVillage = p.kind === 'village'
  const row = isVillage && details ? details.villages[String(p.props.code ?? '')] : undefined
  const v = (name: string) => (row && details ? row[details.fields.indexOf(name)] : null)

  // ---- at a glance
  const figures: { value: string; label: string }[] = []
  if (fmt(p.props.pop)) figures.push({ value: fmt(p.props.pop) as string, label: say('People (2011)') })
  if (fmt(p.props.hh)) figures.push({ value: fmt(p.props.hh) as string, label: say('Households (2011)') })
  if (!isVillage && fmt(p.props.sex_ratio)) figures.push({ value: fmt(p.props.sex_ratio) as string, label: say('Females per 1,000 males') })
  if (fmt(p.props.km2, 2)) figures.push({ value: `${fmt(p.props.km2, 2)} km²`, label: say('Area (Census 2011)') })
  const facts: [string, string][] = []
  if (!isVillage) facts.push([say('Kind'), `${p.kind === 'city' ? say('City') : say('Town')}${p.props.status ? `, ${String(p.props.status)}` : ''}`])
  if (p.district) facts.push([say('District'), p.district])
  if (isVillage && p.props.block) facts.push([say('Block'), String(p.props.block)])
  if (isVillage && v('gram_panchayat')) facts.push([say('Gram panchayat'), String(v('gram_panchayat'))])
  if (isVillage && v('nearest_town')) facts.push([say('Nearest town'), `${String(v('nearest_town'))}${fmt(v('nearest_town_km')) ? `, ${fmt(v('nearest_town_km'))} km` : ''}`])
  if (isVillage && fmt(v('male')) && fmt(v('female'))) facts.push([say('Men / women'), `${fmt(v('male'))} / ${fmt(v('female'))}`])
  out.push({
    id: 'place', title: say('{name}, at a glance', { name: p.name }), figures,
    table: facts.length ? { head: [say('Item'), say('Detail')], rows: facts } : undefined,
    notes: [say('Census 2011 is the latest census: today’s population is higher.')],
    sources: [CENSUS],
  })

  // ---- Scheduled Tribes and Castes
  const key = casteTribeKey(p)
  const people = caste && key ? casteTribeRows(caste, key, num(p.props.pop)) : []
  if (people.length) {
    out.push({
      id: 'groups', title: say('Scheduled Tribes and Castes, 2011'),
      table: { head: [say('Group'), say('People')], rows: people.map(([k, val]) => [say(k.replace(' (2011)', '')), val]) },
      notes: [say('Counts as published for this place; no shares are worked out.')],
      sources: ['Census of India 2011, Primary Census Abstract.'],
    })
  }

  // ---- land use and drinking water (villages)
  if (isVillage && row && details) {
    const used = LAND.filter(([, f]) => Number(v(f)) > 0).sort((a, b) => Number(v(b[1])) - Number(v(a[1])))
    if (LAND.some(([, f]) => v(f) != null)) {
      out.push({
        id: 'land', title: say('Land use, hectares (Census 2011)'),
        chart: used.length ? { kinds: ['bar'], parts: used.map(([label, f]) => ({ label: say(label), value: Number(v(f)), shown: fmt(v(f), 0) ?? '', color: LAND_COLOUR[f] })) } : undefined,
        table: { head: [say('Use'), say('Hectares')], rows: used.length ? used.map(([label, f]) => [say(label), fmt(v(f)) ?? '']) : [[say('Recorded'), say('none')]] },
        notes: Number(v('irrigated_ha')) > 0 ? [say('Irrigated land, recorded separately: {ha} ha.', { ha: fmt(v('irrigated_ha')) ?? '' })] : undefined,
        sources: [say('Census of India 2011, Village Directory, via India-WRIS.')],
      })
    }
    const mask = Number(v('water_sources_mask'))
    if (Number.isFinite(mask)) {
      out.push({
        id: 'drinking', title: say('Drinking water sources in the village (Census 2011)'),
        table: { head: [say('Source'), say('Listed')], rows: details.water_sources.map((s, i) => [say(s), mask < 0 ? say('Not recorded') : (mask >> i) & 1 ? say('Yes') : say('No')]) },
        sources: [say('Census of India 2011, Village Directory, via India-WRIS.')],
      })
    }
  }

  // ---- around the place
  if (near) {
    const rows: string[][] = []
    const add = (group: string, items: { name: string | null; km: number; extra?: string }[], max: number) => {
      items.slice(0, max).forEach((it) => rows.push([group, `${it.name ?? say('Unnamed')}${it.extra ? ` (${it.extra})` : ''}`, away(it.km)]))
    }
    add(say('River or stream'), near.rivers, 6)
    add(say('Lake'), near.lakes, 4)
    add(say('Large dam'), near.dams.map((d) => ({ name: d.name, km: d.km, extra: d.river ? say('on the {river}', { river: d.river }) : undefined })), 4)
    add(say('Protected area'), near.protectedAreas.map((a) => ({ name: a.name, km: a.km, extra: a.category?.toLowerCase() })), 4)
    for (const s of near.sites) add(s.label, s.items, 5)
    const same = (x: { name: string; km: number }) => x.name === p.name && x.km < 0.3
    const settle = (x: { name: string; km: number; pop: number | null }) => ({ name: x.name, km: x.km, extra: x.pop != null ? say('{n} people in 2011', { n: x.pop.toLocaleString('en-IN') }) : undefined })
    add(say('Town'), near.people.towns.filter((x) => !same(x)).map(settle), 6)
    add(say('Village'), near.people.villages.filter((x) => !same(x)).map(settle), 8)
    out.push({
      id: 'around', title: say('Around this place, within {km} km', { km: radiusKm }),
      table: { head: [say('What'), say('Name'), say('Distance')], rows: rows.length ? rows : [[say('None mapped'), '', '']] },
      notes: [
        say('Distances are straight-line and approximate, from the place’s point on the map.'),
        say('Only what is mapped is listed; mines, plants and yards are a partial list. This is a look at what is mapped around the place, not a health or pollution assessment.'),
      ],
      sources: ['Census of India 2011; India-WRIS (major rivers, National Register of Large Dams, protected areas); OpenStreetMap (named streams and lakes, drawn by volunteers); Global Energy Monitor (mines and plants).'],
    })
    if (near.block?.gwClass) {
      out.push({
        id: 'groundwater', title: say('Ground water in the block (CGWB 2025)'),
        table: {
          head: [say('Item'), say('Detail')],
          rows: [[say('Block'), `${near.block.name}${near.block.district ? `, ${near.block.district}` : ''}`], [say('Class'), near.block.gwClass.replace('Over Exploited', 'Over-exploited')],
            ...(near.block.gwStagePct != null ? [[say('Drawn each year'), say('{pct}% of the extractable amount', { pct: near.block.gwStagePct.toFixed(2) })]] : [])],
        },
        notes: [say('A block-level assessment, not a measurement at this place; local conditions can differ.')],
        sources: [say('Central Ground Water Board, Dynamic Ground Water Resources assessment 2025, via India-WRIS.')],
      })
    }
  }
  return out
}
