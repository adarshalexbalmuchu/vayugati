import type { ProfilesDoc } from './profiles'
import { LC_COLORS, NA, nf, nf1 } from './profiles'

export type ProfileTab = 'overview' | 'nature' | 'sources'

export interface ProfileOptions {
  /** The district to show. */
  name: string
  /** The district facts file, or null while it loads. */
  doc: ProfilesDoc | null
  getTab: () => ProfileTab
  setTab: (tab: ProfileTab) => void
  /** The "Whole state" button. */
  onBack: () => void
}

/** Fill `box` with the profile of a district: key figures, nature, and where each figure comes from (NA where no
 *  verified figure exists). */
export function renderProfilePanel(box: HTMLElement, opts: ProfileOptions): void {
  box.replaceChildren()
  const name = opts.name
  box.replaceChildren()
  if (!name) return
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
  const back = el('button', 'focus-ring shrink-0 rounded-md border border-slate-300 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50', 'Whole state')
  ;(back as HTMLButtonElement).type = 'button'
  back.addEventListener('click', () => opts.onBack())
  top.append(tt, back)
  box.appendChild(top)
  if (!p) {
    box.appendChild(el('p', 'text-slate-500', doc ? 'No profile for this district.' : 'Loading…'))
    return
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
  tile('Forest cover', p.forest_pct == null ? NA : `${p.forest_pct}%`, p.forest_km2 == null ? undefined : `${nf.format(Math.round(p.forest_km2))} km²`)
  tile('Highest point', num(p.elevation_max_m, ' m'), p.elevation_median_m == null ? undefined : `typical ${nf.format(p.elevation_median_m)} m`)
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

  // Land cover (satellite)
  const lsec = el('div', '')
  lsec.appendChild(label('Land cover (ESA, 2021)'))
  const lc = p.landcover_pct
  if (lc) {
    lsec.appendChild(bar(Object.entries(lc).map(([k, v]) => ({ label: k, pct: v, color: LC_COLORS[k] ?? '#999' }))))
  } else lsec.appendChild(el('p', 'text-slate-300', NA))
  panes.nature.appendChild(lsec)

  // Relief: typical and highest ground height against the state's range (about 0 to 1,400 m)
  const rsec = el('div', '')
  rsec.appendChild(label('Relief (Copernicus DEM, surface)'))
  if (p.elevation_median_m != null && p.elevation_max_m != null) {
    const track = el('div', 'relative h-6')
    track.appendChild(el('div', 'absolute left-0 right-0 top-2.5 h-1 rounded-full bg-gradient-to-r from-emerald-200 via-amber-200 to-stone-400'))
    const mark = (m: number, text: string, color: string) => {
      const d = el('div', 'absolute top-0 -translate-x-1/2')
      d.style.left = `${Math.min(100, Math.max(0, (m / 1400) * 100))}%`
      const dot = el('div', 'mt-1.5 h-3 w-3 rounded-full border-2 border-white shadow')
      dot.style.background = color
      dot.title = text
      d.appendChild(dot)
      track.appendChild(d)
    }
    mark(p.elevation_median_m, `Typical ${nf.format(p.elevation_median_m)} m`, '#0369A1')
    mark(p.elevation_max_m, `Highest ${nf.format(p.elevation_max_m)} m`, '#B5542E')
    rsec.appendChild(track)
    const lg = el('div', 'flex justify-between text-[10px] text-slate-600')
    lg.append(el('span', '', '0 m'), el('span', 'font-semibold text-sky-700', `typical ${nf.format(p.elevation_median_m)} m`),
      el('span', 'font-semibold text-orange-800', `highest ${nf.format(p.elevation_max_m)} m`), el('span', '', '1,400 m'))
    rsec.appendChild(lg)
  } else rsec.appendChild(el('p', 'text-slate-300', NA))
  panes.nature.appendChild(rsec)

  // Rain and wind (ERA5)
  const c = p.climate
  const csec = el('div', '')
  csec.appendChild(label('Rain and wind (ERA5, 2015–2024)'))
  if (c) {
    const stats = el('div', 'grid grid-cols-2 gap-1')
    const stat = (k: string, v: string) => {
      const t = el('div', 'rounded-md bg-slate-50 px-2 py-1')
      t.append(el('p', 'text-[10px] text-slate-500', k), el('p', 'text-[15px] font-bold leading-tight text-slate-900', v))
      stats.appendChild(t)
    }
    stat('Rain per year', `${nf.format(c.rain_annual_mm)} mm`)
    stat('Falls in the monsoon', c.rain_monsoon_pct == null ? NA : `${nf1.format(c.rain_monsoon_pct)}%`)
    csec.appendChild(stats)
    // monthly rain bars
    const months = 'JFMAMJJASOND'
    const maxm = Math.max(...c.rain_monthly_mm, 1)
    const bars = el('div', 'mt-1.5 flex h-10 items-end gap-1')
    c.rain_monthly_mm.forEach((v, i) => {
      const col = el('div', 'flex h-full flex-1 flex-col items-center justify-end')
      const bar = el('div', 'w-full rounded-sm bg-sky-400')
      bar.style.height = `${Math.max(2, (v / maxm) * 100)}%`
      bar.title = `${months[i]}: ${nf.format(Math.round(v))} mm`
      col.append(bar, el('span', 'mt-0.5 text-[9px] text-slate-400', months[i]))
      bars.appendChild(col)
    })
    csec.appendChild(bars)
    csec.appendChild(el('p', 'text-[10px] text-slate-400', 'Average rain by month'))
    // wind rose (winter), 8 sectors, bar length = share of hours
    const rose = c.rose_winter_pct
    const mx = Math.max(...rose, 1)
    const NS = 'http://www.w3.org/2000/svg'
    const svg = document.createElementNS(NS, 'svg')
    svg.setAttribute('viewBox', '-60 -60 120 120')
    svg.setAttribute('class', 'h-20 w-20 shrink-0')
    const ring = document.createElementNS(NS, 'circle')
    ring.setAttribute('r', '46')
    ring.setAttribute('fill', 'none')
    ring.setAttribute('stroke', '#E2E8F0')
    svg.appendChild(ring)
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
    rose.forEach((v, i) => {
      const a0 = ((i * 45 - 18) * Math.PI) / 180
      const a1 = ((i * 45 + 18) * Math.PI) / 180
      const r = 6 + (v / mx) * 40
      const pt = (a: number, rr: number) => `${(rr * Math.sin(a)).toFixed(1)},${(-rr * Math.cos(a)).toFixed(1)}`
      const path = document.createElementNS(NS, 'path')
      path.setAttribute('d', `M0,0 L${pt(a0, r)} L${pt(a1, r)} Z`)
      path.setAttribute('fill', '#0F6CBD')
      path.setAttribute('fill-opacity', '0.85')
      const t = document.createElementNS(NS, 'title')
      t.textContent = `Wind from ${dirs[i]}: ${v}% of winter hours`
      path.appendChild(t)
      svg.appendChild(path)
      const lab = document.createElementNS(NS, 'text')
      const la = (i * 45 * Math.PI) / 180
      lab.setAttribute('x', (54 * Math.sin(la)).toFixed(1))
      lab.setAttribute('y', (-54 * Math.cos(la) + 2.5).toFixed(1))
      lab.setAttribute('text-anchor', 'middle')
      lab.setAttribute('font-size', '7')
      lab.setAttribute('fill', '#64748B')
      lab.textContent = dirs[i]
      svg.appendChild(lab)
    })
    const roseBox = el('div', 'mt-1.5 flex items-center gap-2 rounded-md bg-slate-50 p-1.5')
    roseBox.appendChild(svg as unknown as HTMLElement)
    const rt = el('div', 'min-w-0 text-slate-600')
    rt.append(
      el('p', 'font-semibold text-slate-900', `Winter wind mostly from the ${c.wind_from.winter ?? '—'}`),
      el('p', 'text-[11px]', `Average ${c.wind_mean_ms.winter == null ? NA : nf1.format(c.wind_mean_ms.winter)} m/s, December to February. Bars: how often the wind blows from each direction.`),
    )
    roseBox.appendChild(rt)
    csec.appendChild(roseBox)
    csec.appendChild(el('p', 'mt-1 text-[10px] leading-snug text-slate-400', 'ERA5 is a weather-model reanalysis on a grid of about 30 km: the climate of the area, not a measurement in one town.'))
  } else csec.appendChild(el('p', 'text-slate-300', NA))
  panes.nature.appendChild(csec)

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
    stat('Drawn each year', `${nf1.format(gw.stage_pct)}%`)
    const total = Object.values(gw.blocks).reduce((a, b) => a + b, 0)
    stat('Blocks rated safe', total ? `${gw.blocks.Safe ?? 0} of ${total}` : NA)
    gsec.appendChild(stats)
    gsec.appendChild(el('p', 'mt-1 text-[10px] leading-snug text-slate-500',
      'Share of the yearly replenishable ground water that is drawn. Under 70% is rated safe; over 100% is over-exploited. Turn on "Ground water by block" to see each block.'))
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
    coal.map((x) => `${x.name}${x.mw ? ` ${Math.round(x.mw).toLocaleString('en-IN')} MW` : ''}`).join(' \u00B7 ') || 'None in the Global Energy Monitor tracker')
  row('Public air monitors', p.monitors_continuous_in_feed == null ? NA : `${p.monitors_continuous_in_feed} continuous · ${p.monitors_manual_namp ?? NA} manual`,
    p.monitors_planned_jspcb ? `${p.monitors_planned_jspcb} continuous planned (JSPCB tender, Dec 2025)` : undefined)
  panes.overview.appendChild(rows)


  // Sources, folded away
  const src = doc?.sources ?? {}
  const det = el('div', '')
  det.appendChild(label('Where each figure comes from'))
  const ul = el('ul', 'space-y-2 text-[11px] leading-snug text-slate-500')
  for (const [k, lab] of [['area_km2', 'Area'], ['population_2011', 'Population'], ['forest', 'Forest'], ['elevation', 'Elevation'],
    ['landcover', 'Land cover'], ['coal_plants', 'Coal power plants'],
    ['monitors', 'Monitors'], ['climate', 'Rain and wind'], ['groundwater', 'Ground water'], ['outline', 'Outline']] as const) {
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
}
