/**
 * The parts of the Air section that come from a city's clean-air action plan and from PRANA. They answer three questions, in this order,
 * and the section's own index jumps to each:
 *   1. How is the air?            a yearly PM10 line against the national limit
 *   2. Who is measuring it?       squares: what the plan says is needed and listed, against what the public lists hold now
 *   3. What is putting it there?  the places the plan names, and the industrial units in its table (bars by group, a search, the map)
 * Only the districts that have such a plan show them (data: lib/cityPlans.ts). Figures are as published; no figure here is ours.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { ChartHead } from '../charts/district'
import { currentHighlight, onHighlight, pickHighlight, setHighlight } from '../../lib/mapHighlight'
import {
  liveFeedClause, loadCityPlans, monitorRows, pm10Heading, unitCount, unitsBySector,
  type CityPlan, type CityPlansDoc, type MonitorRow, type PlanUnit,
} from '../../lib/cityPlans'

const INK = '#0f172a'
const HERE = '#0F6CBD'
const GRID = '#E2E8F0'
const MUTED = '#64748B'

/** the plan for this district, once loaded; null for a district without one */
export function useCityPlan(base: string, district: string): { plan: CityPlan | null; doc: CityPlansDoc | null } {
  const [doc, setDoc] = useState<CityPlansDoc | null>(null)
  useEffect(() => {
    let live = true
    void loadCityPlans(base).then((d) => { if (live) setDoc(d) })
    return () => { live = false }
  }, [base])
  return { plan: doc?.districts[district] ?? null, doc }
}

// ---- the three parts, and the index that jumps to them --------------------------------------------------------------------------

export const AIR_PARTS = [
  { id: 'quality', label: 'The air' },
  { id: 'monitors', label: 'Monitors' },
  { id: 'sources', label: 'Sources' },
] as const

/** A part of the Air section: it has its own place to jump to, and a heading in words a visitor would ask. */
export function AirPart({ id, title, children }: { id: (typeof AIR_PARTS)[number]['id']; title: string; children: ReactNode }) {
  return (
    <div data-air-part={id} className="scroll-mt-28 space-y-3 border-t border-slate-200 pt-3 first:border-t-0 first:pt-0">
      <h3 className="text-[13px] font-bold text-slate-900">{title}</h3>
      {children}
    </div>
  )
}

/** Three plain links under the section's title; the one being read is underlined. */
export function AirIndex({ root }: { root: React.RefObject<HTMLElement | null> }) {
  const [at, setAt] = useState<string>('quality')
  useEffect(() => {
    const box = root.current?.closest('[data-side-details]')
    if (!box) return
    const read = () => {
      const parts = [...(root.current?.querySelectorAll<HTMLElement>('[data-air-part]') ?? [])]
      const edge = (box.querySelector('header')?.getBoundingClientRect().bottom ?? 0) + 70
      const passed = parts.filter((p) => p.getBoundingClientRect().top <= edge)
      setAt((passed.pop() ?? parts[0])?.dataset.airPart ?? 'quality')
    }
    read()
    box.addEventListener('scroll', read, { passive: true })
    return () => box.removeEventListener('scroll', read)
  }, [root])
  return (
    <nav aria-label="Parts of the Air section" className="flex gap-4 border-b border-slate-200 text-[12px]">
      {AIR_PARTS.map((p) => (
        <button key={p.id} type="button" aria-current={at === p.id ? 'true' : undefined}
          onClick={() => root.current?.querySelector(`[data-air-part="${p.id}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' })}
          className={`focus-ring -mb-px min-h-[32px] border-b-2 px-0.5 font-semibold ${at === p.id ? 'border-accent-600 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
          {p.label}
        </button>
      ))}
    </nav>
  )
}

// ---- 1. yearly PM10 against the national limit ------------------------------------------------------------------------------------

const W = 320, H = 170, L = 30, R = 30, T = 16, B = 22

export function Pm10Line({ plan, doc }: { plan: CityPlan; doc: CityPlansDoc }) {
  const { years, limit, source } = doc.pm10
  const values = plan.pm10
  const top = Math.ceil(Math.max(...values, limit) / 50) * 50
  const x = (i: number) => L + (i * (W - L - R)) / (values.length - 1)
  const y = (v: number) => T + (1 - v / top) * (H - T - B)
  const text = pm10Heading(plan.city, values, years, limit)
  const ticks = Array.from({ length: Math.floor(top / 50) + 1 }, (_, i) => i * 50).filter((t) => top <= 200 || t % 100 === 0)
  const last = values.length - 1
  return (
    <figure data-pm10-line>
      <ChartHead kicker={`Yearly PM10, ${plan.city} city`}>{text}</ChartHead>
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label={`${text}. ${years.map((yr, i) => `${yr}: ${values[i]}`).join(', ')} micrograms per cubic metre; the limit is ${limit}.`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth={1} />
            <text x={L - 5} y={y(t) + 3} textAnchor="end" fontSize={9} fill={MUTED}>{t}</text>
          </g>
        ))}
        <line x1={L} x2={W - R} y1={y(limit)} y2={y(limit)} stroke={INK} strokeWidth={1.5} strokeDasharray="4 3" />
        <text x={W - R + 3} y={y(limit) + 3} fontSize={9} fontWeight={600} fill={INK}>{limit}</text>
        <text x={L + 2} y={y(limit) - 4} fontSize={9} fill={INK}>national limit</text>
        <polyline points={values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} fill="none" stroke={HERE} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {values.map((v, i) => (
          <g key={years[i]}>
            <circle cx={x(i)} cy={y(v)} r={4} fill={HERE} stroke="#fff" strokeWidth={2} />
            <circle cx={x(i)} cy={y(v)} r={11} fill="transparent"><title>{`${years[i]}: ${v} µg/m³`}</title></circle>
          </g>
        ))}
        {[0, last].map((i) => (
          <text key={i} x={x(i)} y={y(values[i]) - 9} textAnchor={i === 0 ? 'start' : 'end'} fontSize={10} fontWeight={700} fill={INK}>{values[i]}</text>
        ))}
        {years.map((yr, i) => i % 2 === 0 && (
          <text key={yr} x={x(i)} y={H - 6} textAnchor="middle" fontSize={9} fill={MUTED}>{yr.slice(2)}</text>
        ))}
      </svg>
      <div className="sr-only">
        <table>
          <caption>{text}</caption>
          <thead><tr><th>Year</th><th>PM10, µg/m³</th></tr></thead>
          <tbody>{years.map((yr, i) => <tr key={yr}><td>{yr}</td><td>{values[i]}</td></tr>)}</tbody>
        </table>
      </div>
      <figcaption className="mt-1 text-[10px] leading-snug text-slate-500">
        Annual PM10 in µg/m³, by financial year. {source}. Dashed line: the national yearly limit.
      </figcaption>
    </figure>
  )
}

// ---- 2. monitors: squares, what the plan says against what the public lists hold ------------------------------------------

const SQUARE: Record<MonitorRow['style'], string> = {
  needed: 'border border-slate-400 bg-white',
  listed: 'border border-slate-600 bg-slate-600',
  feed: 'border border-accent-600 bg-accent-600',
  records: 'border border-slate-600 bg-slate-600',
}

function SquareRow({ row }: { row: MonitorRow }) {
  return (
    <div className="flex items-center gap-2">
      <dt className="w-[8.5rem] shrink-0 text-[11px] leading-tight text-slate-600">{row.label}</dt>
      <dd className="flex min-w-0 flex-1 items-center gap-2">
        <span aria-hidden className="flex flex-wrap gap-[3px]">
          {Array.from({ length: row.n }, (_, i) => <span key={i} className={`h-3 w-3 rounded-[2px] ${SQUARE[row.style]}`} />)}
        </span>
        <span className={`text-[13px] font-bold tabular-nums ${row.n === 0 ? 'text-slate-400' : 'text-slate-900'}`}>{row.n === 0 ? 'none' : row.n}</span>
      </dd>
    </div>
  )
}

export function PlanMonitors({ plan, live, manual }: { plan: CityPlan; live: number | null | undefined; manual: number | null | undefined }) {
  const rows = monitorRows(plan, live, manual)
  const listedLive = plan.monitor_rows.live.find((r) => r[2] === 'listed')?.[1] ?? 0
  const heading = `${plan.city}’s plan lists ${listedLive} live ${listedLive === 1 ? 'monitor' : 'monitors'}; ${live == null ? 'the national live feed count is not known' : live === 0 ? 'none is in the national live feed now' : `${live} ${live === 1 ? 'is' : 'are'} in the national live feed now`}`
  return (
    <div data-plan-monitors className="space-y-3">
      <ChartHead kicker="Monitors, in the plan and now">{heading}</ChartHead>
      {(['live', 'manual'] as const).map((k) => (
        <div key={k}>
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-widest text-slate-500">{k === 'live' ? 'Live monitors' : 'Manual stations'}</p>
          <dl className="space-y-1.5">{rows[k].map((r) => <SquareRow key={r.label} row={r} />)}</dl>
        </div>
      ))}
      <p className="text-[11px] leading-snug text-slate-600">{plan.monitors} {liveFeedClause(live, listedLive)}</p>
      <p className="text-[10px] leading-snug text-slate-500">One square is one monitor. {plan.plan}; CPCB real-time feed; CPCB station list, 19 November 2024.</p>
    </div>
  )
}

// ---- 3. sources: places the plan names, and the units in its table --------------------------------------------------------------------

const shortName = (s: string) => s.replace(/^M\/s\.?\s+/i, '')

const PlusMinus = () => (
  <>
    <span aria-hidden className="w-3 shrink-0 text-center text-base leading-none text-slate-400 group-open:hidden">+</span>
    <span aria-hidden className="hidden w-3 shrink-0 text-center text-base leading-none text-slate-400 group-open:inline">−</span>
  </>
)

function UnitCard({ u, district, shown }: { u: PlanUnit; district: string; shown: string | null }) {
  return (
    <li>
      <p className="text-[12px] font-semibold leading-snug text-slate-900">{shortName(u.name)}</p>
      <p className="text-[11px] leading-snug text-slate-600">{u.product || 'Product not stated in the plan'}</p>
      <p className="text-[11px] leading-snug text-slate-500">{u.address}</p>
      {u.outline && (
        <button type="button" aria-pressed={shown === String(u.n)} onClick={() => pickHighlight({ kind: 'unit', district, unit: String(u.n), name: shortName(u.name) })}
          className="focus-ring mt-0.5 min-h-[28px] text-[11px] font-semibold text-accent-600 hover:underline">
          {shown === String(u.n) ? 'Shown on the map · hide' : 'Show its outline on the map'}
        </button>
      )}
    </li>
  )
}

export function PlanSources({ plan }: { plan: CityPlan }) {
  const units = useMemo(() => plan.units ?? [], [plan])
  const groups = useMemo(() => unitsBySector(units), [units])
  const most = Math.max(1, ...groups.map((g) => g.units.length))
  const [q, setQ] = useState('')
  // what the map is showing of the units
  const [hl, setHl] = useState(currentHighlight)
  useEffect(() => onHighlight(setHl), [])
  const shown = hl?.kind === 'unit' && hl.district === plan.district ? hl.unit : null
  const mapped = units.filter((u) => u.outline).length
  const works = new Set(units.filter((u) => u.outline).map((u) => u.site)).size
  const needle = q.trim().toLowerCase()
  const found = needle ? units.filter((u) => `${u.name} ${u.product} ${u.address} ${u.sector}`.toLowerCase().includes(needle)) : []
  return (
    <div className="space-y-4">
      <details data-plan-places className="group">
        <summary className="focus-ring flex min-h-[32px] cursor-pointer list-none items-center justify-between gap-2 rounded">
          <span>
            <span className="block text-[10px] font-semibold uppercase tracking-widest text-slate-500">Places the plan names</span>
            <span className="block text-[13px] font-bold leading-snug text-slate-900">{plan.places.length} sources, and the places the plan lists for each</span>
          </span>
          <PlusMinus />
        </summary>
        <dl className="mt-2 divide-y divide-slate-200/70 border-t border-slate-200/70">
          {plan.places.map(([source, where]) => (
            <div key={source} className="py-1.5">
              <dt className="text-[11px] font-semibold text-slate-900">{source}</dt>
              <dd className="text-[12px] leading-snug text-slate-600">{where}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-1.5 text-[10px] leading-snug text-slate-500">{plan.plan}, {plan.places_table}. Where each source is, as the plan lists it.</p>
      </details>

      {units.length > 0 && (
        <div data-plan-units>
          <ChartHead kicker="Industrial units in the plan">{`The plan lists ${units.length} industrial units ${plan.units_area ?? ''}`.trim()}</ChartHead>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a unit, product or place" aria-label="Find a unit, product or place in the plan’s list"
            className="focus-ring mb-1 min-h-[34px] w-full rounded border border-slate-300 bg-white px-2 text-[12px] text-slate-900 placeholder:text-slate-400" />
          {mapped > 0 && (
            <button type="button" aria-pressed={shown === '*'} onClick={() => (shown === '*' ? setHighlight(null) : pickHighlight({ kind: 'unit', district: plan.district, unit: '*', name: 'Works named in the clean-air plans' }))}
              className="focus-ring mb-2 min-h-[32px] text-[12px] font-semibold text-accent-600 hover:underline">
              {shown === '*' ? 'Shown on the map · hide' : `Show ${works} ${works === 1 ? 'work' : 'works'} from this list on the map`}
            </button>
          )}
          {needle ? (
            <div role="status" aria-live="polite">
              <p className="mb-1 text-[11px] text-slate-600">{found.length === 0 ? 'No unit matches.' : `${unitCount(found.length)} match${found.length === 1 ? 'es' : ''}.`}</p>
              <ul className="space-y-2 border-l border-slate-200 pl-3">{found.slice(0, 40).map((u) => <UnitCard key={u.n} u={u} district={plan.district} shown={shown} />)}</ul>
              {found.length > 40 && <p className="mt-1 text-[11px] text-slate-500">The first 40 are shown; type more to narrow them.</p>}
            </div>
          ) : (
            <ul className="divide-y divide-slate-200/70 border-y border-slate-200/70">
              {groups.map((g) => (
                <li key={g.sector}>
                  <details className="group">
                    <summary className="focus-ring flex min-h-[32px] cursor-pointer list-none items-center gap-2 rounded py-1">
                      <span className="w-[9.5rem] shrink-0 text-[12px] font-semibold leading-tight text-slate-900">{g.sector}</span>
                      <span aria-hidden className="flex min-w-0 flex-1 items-center">
                        <span className="h-2.5 rounded-[2px] bg-slate-400" style={{ width: `${(g.units.length / most) * 100}%`, minWidth: 3 }} />
                      </span>
                      <span className="w-6 shrink-0 text-right text-[12px] font-semibold tabular-nums text-slate-700">{g.units.length}</span>
                      <PlusMinus />
                    </summary>
                    <ul className="mb-2 mt-1 space-y-2 border-l border-slate-200 pl-3">{g.units.map((u) => <UnitCard key={u.n} u={u} district={plan.district} shown={shown} />)}</ul>
                  </details>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-1.5 text-[10px] leading-snug text-slate-500">
            {plan.plan}, {plan.units_table}. The units the plan lists in 2021, not a list of polluters; some are not factories. The groups are ours, made from the printed product.
            {mapped > 0 && ` ${works} ${works === 1 ? 'work' : 'works'} could be matched by name and place to an outline mapped in OpenStreetMap (ODbL), which may hold more than the unit listed; the plan’s own coordinates are not used.`}
          </p>
        </div>
      )}
    </div>
  )
}
