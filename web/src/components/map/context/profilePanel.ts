import type { ProfilesDoc } from './profiles'
import { NA, nf, nf1 } from './profiles'
import { districtSlug } from '../../../lib/airScene'
import { learnButton } from '../../../lib/learnBus'

export type ProfileTab = 'overview' | 'nature' | 'sources'

/** The new desktop layout: the place the page draws the district's sheet into (components/map/DistrictSheet.tsx, React). */
export interface ProfileSlots { name: string; sheet: HTMLElement }

export interface ProfileOptions {
  /** The district to show. */
  name: string
  /** The district facts file, or null while it loads. */
  doc: ProfilesDoc | null
  getTab: () => ProfileTab
  setTab: (tab: ProfileTab) => void
  /** The × button: close the district and go back to the whole state. */
  onBack: () => void
  /** The new desktop layout: the district is one page to scroll, drawn by the sheet. */
  docked?: boolean
}

/** Fill `box` with the profile of a district: key figures, nature, and where each figure comes from (NA where no
 *  verified figure exists). */
export function renderProfilePanel(box: HTMLElement, opts: ProfileOptions): ProfileSlots | null {
  box.replaceChildren()
  const name = opts.name
  box.replaceChildren()
  if (!name) return null
  if (opts.docked) {
    const sheet = document.createElement('div')
    box.appendChild(sheet)
    return { name, sheet }
  }
  const doc = opts.doc
  const p = doc?.districts[name]
  const el = (tag: string, cls: string, text?: string) => {
    const n = document.createElement(tag)
    n.className = cls
    if (text != null) n.textContent = text
    return n
  }
  const label = (t: string) => el('p', 'mb-1 text-[10px] font-semibold uppercase tracking-widest text-slate-500', t)

  const top = el('div', 'mb-2 flex items-center justify-between gap-2')
  const tt = el('div', 'min-w-0')
  tt.append(el('p', 'truncate text-base font-bold leading-tight text-slate-900', name))
  tt.firstElementChild?.setAttribute('title', `${name} district profile`)
  const back = el('button', 'focus-ring flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-300 bg-white text-base leading-none text-slate-700 hover:bg-slate-50', '\u00D7')
  ;(back as HTMLButtonElement).type = 'button'
  back.setAttribute('aria-label', 'Close the district and go back to the whole state')
  back.title = 'Close (back to the whole state)'
  back.addEventListener('click', () => opts.onBack())
  top.append(tt, back)
  box.appendChild(top)
  const learn = learnButton({ kind: 'district', slug: districtSlug(name) }, `Learn more about ${name}`)
  learn.classList.add('mb-2')
  box.appendChild(learn)
  if (!p) {
    box.appendChild(el('p', 'text-slate-500', doc ? 'No profile for this district.' : 'Loading…'))
    return null
  }
  const num = (v: number | null | undefined, unit = '') => (v == null ? NA : `${nf.format(v)}${unit}`)

  // Tabs: Overview | Nature | Sources
  const tabs = el('div', 'mb-2 flex gap-0.5 rounded-md bg-slate-100 p-0.5')
  const panes = { overview: el('div', ''), nature: el('div', 'space-y-2.5'), sources: el('div', '') }
  const tabButtons: Partial<Record<'overview' | 'nature' | 'sources', HTMLButtonElement>> = {}
  const paint = () => {
    for (const k of ['overview', 'nature', 'sources'] as const) {
      tabButtons[k]!.className = `flex-1 rounded px-2 py-1 text-[11px] font-semibold transition ${opts.getTab() === k ? 'bg-accent-500 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'}`
      panes[k].style.display = opts.getTab() === k ? '' : 'none'
    }
  }
  ;(['overview', 'nature', 'sources'] as const).forEach((k) => {
    const b = el('button', '', k === 'overview' ? 'Overview' : k === 'nature' ? 'Nature' : 'Sources') as HTMLButtonElement
    b.type = 'button'
    // Switch in place: rebuilding the panel here reset its scroll to the top.
    b.addEventListener('click', () => { opts.setTab(k); paint() })
    tabButtons[k] = b
    tabs.appendChild(b)
  })
  paint()
  box.appendChild(tabs)
  box.append(panes.overview, panes.nature, panes.sources)

  // Key figures
  const grid = el('div', 'grid grid-cols-2 gap-1')
  const tile = (k: string, v: string, sub?: string) => {
    const t = el('div', 'rounded-md bg-slate-50 px-2 py-1')
    t.append(el('p', 'text-[10px] font-medium uppercase tracking-wide text-slate-500', k),
      el('p', `text-[15px] font-bold tabular-nums leading-tight ${v === NA ? 'text-slate-300' : 'text-slate-900'}`, v))
    if (sub) t.appendChild(el('p', 'text-[10px] leading-tight text-slate-500', sub))
    grid.appendChild(t)
  }
  tile('Area', num(p.area_km2, ' km²'), p.area_note ? 'sources differ, see Sources' : undefined)
  tile('Population (2011)', num(p.population_2011))
  if (p.st_2011 != null) tile('Scheduled Tribe (2011)', num(p.st_2011))
  if (p.sc_2011 != null) tile('Scheduled Caste (2011)', num(p.sc_2011))
  tile('Forest cover', p.forest_pct == null ? NA : `${p.forest_pct}%`, p.forest_km2 == null ? undefined : `${nf.format(Math.round(p.forest_km2))} km²`)
  tile('Built-up land (estimate)', p.landcover_pct?.['Built-up'] == null ? NA : `${nf1.format(p.landcover_pct['Built-up'])}%`, 'ESA WorldCover 2021, our count')
  panes.overview.appendChild(grid)

  // Stacked bar helper
  const bar = (parts: { label: string; pct: number; color: string }[]) => {
    const wrap = el('div', 'space-y-1')
    const b = el('div', 'flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100')
    for (const q of parts) {
      if (q.pct <= 0) continue
      const seg = el('div', '')
      seg.style.width = `${q.pct}%`
      seg.style.background = q.color
      seg.title = `${q.label} ${q.pct}%`
      b.appendChild(seg)
    }
    const lg = el('div', 'flex flex-wrap gap-x-2.5 gap-y-0.5')
    for (const q of parts) {
      if (q.pct < 0.5) continue
      const r = el('span', 'flex items-center gap-1 text-[10px] text-slate-600')
      const sw = el('span', 'inline-block h-2 w-2 rounded-sm')
      sw.style.background = q.color
      r.append(sw, document.createTextNode(`${q.label} ${nf1.format(q.pct)}%`))
      lg.appendChild(r)
    }
    wrap.append(b, lg)
    return wrap
  }

  // Forest, by density (share of district area)
  const fsec = el('div', '')
  fsec.appendChild(label('Forest by density (ISFR 2023)'))
  if ((p.area_isfr_km2 ?? p.area_km2) && p.forest_km2 != null) {
    const a = (p.area_isfr_km2 ?? p.area_km2) as number  // forest shares are ISFR's own, against ISFR's area
    const share = (v: number | null) => Math.round(((v ?? 0) / a) * 1000) / 10
    const vd = share(p.forest_very_dense_km2), md = share(p.forest_moderately_dense_km2), op = share(p.forest_open_km2)
    fsec.appendChild(bar([
      { label: 'Very dense', pct: vd, color: '#14532D' },
      { label: 'Moderately dense', pct: md, color: '#2F7D3A' },
      { label: 'Open', pct: op, color: '#86C28B' },
      { label: 'Not forest', pct: Math.max(0, Math.round((100 - vd - md - op) * 10) / 10), color: '#E5E7EB' },
    ]))
  } else fsec.appendChild(el('p', 'text-slate-300', NA))
  panes.nature.appendChild(fsec)

  // Ground water (CGWB 2025)
  const gw = p.groundwater
  const gsec = el('div', '')
  gsec.appendChild(label('Ground water (CGWB 2025)'))
  if (gw && gw.stage_pct != null) {
    const stats = el('div', 'grid grid-cols-2 gap-1')
    const stat = (k: string, v: string) => {
      const t = el('div', 'rounded-md bg-slate-50 px-2 py-1')
      t.append(el('p', 'text-[10px] text-slate-500', k), el('p', 'text-[15px] font-bold leading-tight text-slate-900', v))
      stats.appendChild(t)
    }
    stat('Drawn each year', `${gw.stage_pct.toFixed(2)}%`)
    const total = Object.values(gw.blocks).reduce((a, b) => a + b, 0)
    stat('Blocks rated safe', total ? `${gw.blocks.Safe ?? 0} of ${total}` : NA)
    gsec.appendChild(stats)
    gsec.appendChild(el('p', 'mt-1 text-[10px] leading-snug text-slate-500',
      'Share of the yearly extractable ground water that is drawn (CGWB estimate). Up to 70% is rated safe; over 100% is over-exploited. Turn on "Ground water by block" to see each block.'))
  } else gsec.appendChild(el('p', 'text-slate-300', NA))
  panes.nature.appendChild(gsec)

  // In the district
  const rows = el('div', 'mt-1 divide-y divide-slate-100 rounded-md bg-slate-50')
  const row = (k: string, v: string, sub?: string) => {
    const r = el('div', 'px-2 py-1')
    const line = el('div', 'flex items-baseline justify-between gap-2')
    line.append(el('span', 'text-[12px] text-slate-600', k), el('span', `text-right text-[12px] font-semibold tabular-nums ${v === NA ? 'text-slate-300' : 'text-slate-900'}`, v))
    r.appendChild(line)
    if (sub) r.appendChild(el('p', 'mt-0.5 text-right text-[10px] leading-snug text-slate-500', sub))
    rows.appendChild(r)
  }
  const coal = p.coal_plants ?? []
  row('Coal-fired power plants', String(coal.length),
    coal.map((x) => `${x.name}${x.mw ? ` ${Math.round(x.mw).toLocaleString('en-IN')} MW operating` : ''}`).join(' \u00B7 ') || 'None in the Global Energy Monitor tracker')
  row('Public air monitors', p.monitors_continuous_in_feed == null ? NA : `${p.monitors_continuous_in_feed} continuous · ${p.monitors_manual_namp ?? NA} manual`,
    p.monitors_planned_jspcb ? `Places listed for new live monitors: ${p.monitors_planned_jspcb} (JSPCB tender, February 2026)` : undefined)
  panes.overview.appendChild(rows)


  // Sources, folded away
  const src = doc?.sources ?? {}
  const det = el('div', '')
  det.appendChild(label('Where each figure comes from'))
  const ul = el('ul', 'space-y-2 text-[11px] leading-snug text-slate-500')
  for (const [k, lab] of [['area_km2', 'Area'], ['population_2011', 'Population'], ['forest', 'Forest'], ['elevation', 'Elevation'],
    ['landcover', 'Land cover'], ['coal_plants', 'Coal power plants'],
    ['monitors', 'Monitors'], ['groundwater', 'Ground water'], ['outline', 'Outline']] as const) {
    if (src[k]) {
      const li = el('li', '')
      li.append(el('span', 'font-semibold text-slate-600', `${lab}: `), document.createTextNode(src[k]))
      ul.appendChild(li)
    }
  }
  if (p.area_note) {
    const li = el('li', '')
    li.append(el('span', 'font-semibold text-slate-600', 'Area: '), document.createTextNode(p.area_note))
    ul.insertBefore(li, ul.firstChild)
  }
  ul.appendChild(el('li', '', 'NA: no verified government figure found.'))
  det.appendChild(ul)
  panes.sources.appendChild(det)
  return null
}
