/**
 * The district's charts. Each is headed by what it shows in a sentence, marks one thing and leaves the rest grey, and shows the place it
 * is being compared with. Words and layout come from lib/charts.ts; figures are as published.
 */
import { useState } from 'react'
import { JHARKHAND } from '../../site/geo/jharkhand'
import { monitorHeading, rankWindow, squares, swarm } from '../../lib/charts'
import { GROUND_WATER_BANDS, groundWaterColor } from '../../lib/geography'

/** The sentence a chart is headed with, under a small line saying what is charted. */
export function ChartHead({ kicker, children }: { kicker: string; children: string }) {
  return (
    <div className="mb-2">
      <h3 className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">{kicker}</h3>
      <p data-chart-heading className="mt-0.5 text-[13px] font-bold leading-snug text-slate-900">{children}</p>
    </div>
  )
}

const INK = '#0f172a'
const GREY = '#CBD5E1'
const HERE = '#0F6CBD'

// ---- ground water: every block in the state, one dot each ----------------------------------------------------------------------

export interface StripBlock { block: string; district: string; category: string | null; stage_pct: number | null }

export function GroundWaterStrip({ blocks, district, picked, onPick }: { blocks: StripBlock[]; district: string; picked?: string | null; onPick?: (block: string) => void }) {
  const rated = blocks.filter((b): b is StripBlock & { stage_pct: number } => b.stage_pct != null)
  if (!rated.length) return null
  const W = 320
  const max = Math.max(120, ...rated.map((b) => b.stage_pct))
  const x = (v: number) => 6 + (v / max) * (W - 12)
  const r = 2.2
  const ys = swarm(rated.map((b) => x(b.stage_pct)), r, 0.3)
  const reach = Math.max(14, ...ys.map(Math.abs)) + r + 1
  const mine = rated.filter((b) => b.district === district).length
  return (
    // kept narrow on a wide page, or its small labels grow with it
    <figure data-gw-strip className="max-w-[26rem]">
      <svg viewBox={`0 ${-reach - 11} ${W} ${2 * reach + 24}`} className="block w-full" role="img"
        aria-label={`Share of a year’s ground water drawn, one dot for each of ${rated.length} blocks in Jharkhand, with ${mine} in ${district} picked out`}>
        {[70, 90, 100].map((v) => (
          <line key={v} x1={x(v)} x2={x(v)} y1={-reach} y2={reach} stroke={v === 100 ? '#64748B' : '#94A3B8'} strokeWidth={0.8} strokeDasharray={v === 100 ? undefined : '2 2'} />
        ))}
        {rated.map((b, i) => (b.district === district ? null : <circle key={`${b.district}|${b.block}`} cx={x(b.stage_pct)} cy={ys[i]} r={r} fill={GREY}><title>{`${b.block}, ${b.district}: ${b.stage_pct}%`}</title></circle>))}
        {rated.map((b, i) => (b.district !== district ? null : (
          <circle key={`${b.district}|${b.block}`} data-gw-dot={b.block} cx={x(b.stage_pct)} cy={ys[i]} r={picked === b.block ? 4.6 : 3.2}
            fill={groundWaterColor(b.category ?? 'Not assessed')} stroke={INK} strokeWidth={picked === b.block ? 1.4 : 0.9}
            className={onPick ? 'cursor-pointer' : undefined} onClick={onPick ? () => onPick(b.block) : undefined}>
            <title>{`${b.block}: ${b.stage_pct}% (${b.category})`}</title>
          </circle>
        )))}
        {[[0, '0'], [70, '70%'], [100, '100%']].map(([v, label]) => (
          <text key={label} x={x(v as number)} y={reach + 10} textAnchor={v === 0 ? 'start' : 'middle'} fontSize="8.5" fill="#64748B">{label}</text>
        ))}
        <text x={x(0)} y={-reach - 3} fontSize="8.5" fill="#64748B">{GROUND_WATER_BANDS[0].category.toLowerCase()}</text>
        <text x={x(100) + 3} y={-reach - 3} fontSize="8.5" fill="#64748B">over-exploited</text>
      </svg>
      <figcaption className="mt-1 text-[11px] leading-snug text-slate-500">Each dot is a block of Jharkhand, placed by the share of a year’s ground water drawn. Outlined: this district’s.</figcaption>
    </figure>
  )
}

// ---- where this district stands among the 24 ------------------------------------------------------------------------------------

/** Named bars, largest first: the top three, this district among its neighbours, the last; all of them on asking. */
export function RankBars({ rows, name, label }: { rows: { district: string; value: number; text: string; place: number | null }[]; name: string; label: string }) {
  const [all, setAll] = useState(false)
  const at = rows.findIndex((r) => r.district === name)
  if (at < 0) return null
  const max = Math.max(...rows.map((r) => r.value)) || 1
  const shown = all ? rows.map((_, i) => i) : rankWindow(rows.length, at)
  return (
    <div data-rank-bars>
      <ol aria-label={`${label}, largest first`}>
        {shown.map((i, k) => {
          if (i < 0) return <li key={`gap-${k}`} aria-hidden className="pl-7 leading-3 text-slate-400">⋮</li>
          const r = rows[i]
          const here = i === at
          return (
            <li key={r.district} className={`grid grid-cols-[1.25rem_minmax(0,7.5rem)_minmax(0,1fr)_auto] items-center gap-1.5 py-[3px] ${here ? 'font-bold text-slate-900' : ''}`}>
              <span className="text-right text-[10px] tabular-nums text-slate-400">{r.place}</span>
              <span className="truncate" title={r.district}>{r.district}</span>
              <span className="block h-2"><span className="block h-full rounded-r" style={{ width: `${(r.value / max) * 100}%`, background: here ? HERE : GREY }} /></span>
              <span className="text-right tabular-nums text-slate-900">{r.text}</span>
            </li>
          )
        })}
      </ol>
      <button type="button" onClick={() => setAll(!all)} className="focus-ring mt-1 rounded text-[11px] font-semibold text-accent-600 hover:underline">
        {all ? 'Show fewer' : `Show all ${rows.length} districts`}
      </button>
    </div>
  )
}

// ---- air monitors: which districts have one --------------------------------------------------------------------------------------

export interface MonitorCounts { [district: string]: { live: number; manual: number } }

const LIVE = HERE
const MANUAL = '#F9C795'
const NONE = '#E8EBEF'

export function MonitorMap({ counts, district, heading = true }: { counts: MonitorCounts; district: string | null; heading?: boolean }) {
  const names = Object.keys(counts)
  const liveDistricts = names.filter((n) => counts[n].live > 0).length
  const here = district ? counts[district] : null
  const text = monitorHeading(district, here?.live ?? 0, here?.manual ?? 0, liveDistricts, names.length)
  const picked = district ? JHARKHAND.districts.find((d) => d.name === district) : null
  return (
    <figure data-monitor-map>
      {heading && <ChartHead kicker="Air monitors by district">{text}</ChartHead>}
      <svg viewBox={`0 0 ${JHARKHAND.width} ${JHARKHAND.height}`} className="block w-full" role="img" aria-label={text}>
        {JHARKHAND.districts.map((d) => {
          const c = counts[d.name]
          const fill = c?.live ? LIVE : c?.manual ? MANUAL : NONE
          return (
            <path key={d.name} d={d.d} fill={fill} stroke="#fff" strokeWidth={2}>
              <title>{`${d.name}: ${c?.live ?? 0} in the live feed, ${c?.manual ?? 0} manual`}</title>
            </path>
          )
        })}
        {picked && <path d={picked.d} fill="none" stroke={INK} strokeWidth={4} pointerEvents="none" />}
      </svg>
      <figcaption className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-600">
        {([[LIVE, 'In the national live feed'], [MANUAL, 'Manual stations only'], [NONE, 'Neither']] as const).map(([c, label]) => (
          <span key={label} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: c }} />{label}</span>
        ))}
      </figcaption>
    </figure>
  )
}

// ---- 100 squares ----------------------------------------------------------------------------------------------------------------

export function Waffle({ parts, label }: { parts: { label: string; value: number; shown: string; color: string }[]; label: string }) {
  const counts = squares(parts.map((p) => p.value))
  const cells = parts.flatMap((p, i) => Array.from({ length: counts[i] }, (_, n) => ({ key: `${p.label}-${n}`, color: p.color, title: `${p.label}: ${p.shown}` })))
  return (
    <div data-waffle role="img" aria-label={`${label}: ${parts.map((p) => `${p.label} ${p.shown}`).join(', ')}`} className="mx-auto grid w-48 grid-cols-10 gap-0.5">
      {cells.map((c) => <span key={c.key} title={c.title} className="aspect-square rounded-[2px] border border-slate-900/10" style={{ background: c.color }} />)}
    </div>
  )
}

// ---- one bar of a whole ----------------------------------------------------------------------------------------------------------

export function PartsBar({ parts, label }: { parts: { label: string; value: number; color: string; shown?: string }[]; label: string }) {
  return (
    <div data-parts-bar role="img" aria-label={`${label}: ${parts.map((p) => `${p.label} ${p.shown ?? ''}`).join(', ')}`} className="flex h-6 gap-0.5">
      {parts.filter((p) => p.value > 0).map((p) => (
        <span key={p.label} title={p.shown ? `${p.label}: ${p.shown}` : p.label} className="min-w-px rounded-[2px]" style={{ flexGrow: p.value, flexBasis: 0, background: p.color }} />
      ))}
    </div>
  )
}
