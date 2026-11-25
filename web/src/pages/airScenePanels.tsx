/**
 * Small pieces of the "3D slab" panels: the platform's own white cards (slate text, one blue accent) around the slab.
 * A big number with its sentence as the legend, rows with a checkbox and a swatch, and a day curve of the published mixing height.
 */
import type { ReactNode } from 'react'

/** Colours of the light panels (paper, ink, rules). */
export const INK = '#0f172a' // slate-900
export const MUTED = '#64748b' // slate-500
export const RULE = '#e2e8f0' // slate-200
export const ACCENT = '#0F6CBD' // the platform's one blue (tailwind accent-500)
export const PAPER = '#ffffff'

/** The platform's card: white, rounded, a thin ring and its soft shadow (same as .card in index.css). */
export const card = 'rounded-2xl p-4 text-sm shadow-card ring-1 ring-ink-900/5'
export const cardStyle = { background: PAPER, color: INK }

export function Kicker({ children }: { children: ReactNode }) {
  return <p className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: MUTED }}>{children}</p>
}

/** A thin rule with a small heading, to split a card into parts. */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-3 pt-3" style={{ borderTop: `1px solid ${RULE}` }}>
      <Kicker>{title}</Kicker>
      <div className="mt-1.5">{children}</div>
    </section>
  )
}

/** An arrow that points the way the wind blows. `from` is the compass bearing the wind comes from, in degrees. */
export function WindArrow({ from, size = 34 }: { from: number; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="-20 -20 40 40" role="img" aria-label={`Wind blowing from ${Math.round(from)} degrees`}>
      <circle r="18" fill="none" stroke={RULE} strokeWidth="1.5" />
      <text y="-9.5" textAnchor="middle" fontSize="6" fill={MUTED} fontWeight="600">N</text>
      <g transform={`rotate(${from + 180})`}>
        <line x1="0" y1="9" x2="0" y2="-9" stroke={ACCENT} strokeWidth="2" strokeLinecap="round" />
        <polygon points="0,-13 -4.5,-6 4.5,-6" fill={ACCENT} />
      </g>
    </svg>
  )
}

/** The mixing height over every hour loaded, with the shown hour marked (the model's own numbers, drawn as they are). */
export function DayCurve({ values, index, onPick }: { values: (number | null)[]; index: number; onPick: (i: number) => void }) {
  const w = 280
  const h = 44
  const nums = values.filter((v): v is number => v != null)
  if (nums.length < 2) return null
  const top = Math.max(...nums)
  const x = (i: number) => (i / (values.length - 1)) * w
  const y = (v: number) => h - 3 - (v / top) * (h - 8)
  let d = ''
  let pen = false
  values.forEach((v, i) => {
    if (v == null) {
      pen = false
      return
    }
    d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)} `
    pen = true
  })
  const cur = values[index]
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="block w-full cursor-pointer"
      role="img"
      aria-label={`Mixing height over the loaded hours, highest ${Math.round(top)} metres`}
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        onPick(Math.round(((e.clientX - r.left) / r.width) * (values.length - 1)))
      }}
    >
      <path d={`${d} L${w} ${h} L0 ${h} Z`} fill={ACCENT} opacity="0.12" stroke="none" />
      <path d={d} fill="none" stroke={ACCENT} strokeWidth="1.6" />
      <line x1={x(index)} x2={x(index)} y1="0" y2={h} stroke={MUTED} strokeWidth="1" opacity="0.5" />
      {cur != null && <circle cx={x(index)} cy={y(cur)} r="3.4" fill={ACCENT} stroke="#fff" strokeWidth="1.2" />}
    </svg>
  )
}

export type SwatchKind = 'line' | 'square' | 'dot' | 'sheet' | 'outline' | 'text'

function Swatch({ kind, colour }: { kind: SwatchKind; colour: string }) {
  const box = 'inline-block shrink-0 align-middle'
  if (kind === 'dot') return <span className={`${box} h-2.5 w-2.5 rounded-full`} style={{ background: colour }} />
  if (kind === 'square') return <span className={`${box} h-2.5 w-2.5`} style={{ background: colour }} />
  if (kind === 'sheet') return <span className={`${box} h-2.5 w-4 rounded-sm`} style={{ background: colour, opacity: 0.55 }} />
  if (kind === 'outline') return <span className={`${box} h-2.5 w-4 rounded-sm`} style={{ border: `1.5px solid ${colour}` }} />
  if (kind === 'text') return <span className={`${box} w-4 text-center text-[10px] font-bold leading-none`} style={{ color: colour }}>Aa</span>
  return <span className={`${box} h-0.5 w-4 rounded`} style={{ background: colour }} />
}

/** One legend row: checkbox, swatch, name, and (when there is one) a plain count on the right. */
export function LegendRow({ label, checked, onChange, swatch, colour, count, sub }: {
  label: string
  checked: boolean
  onChange: () => void
  swatch: SwatchKind
  colour: string
  count?: number
  sub?: { swatch: SwatchKind; colour: string; label: string; count: number }[]
}) {
  return (
    <div>
      <label className="flex cursor-pointer items-center gap-2 py-1">
        <input type="checkbox" className="h-3.5 w-3.5 shrink-0" style={{ accentColor: ACCENT }} checked={checked} onChange={onChange} />
        <Swatch kind={swatch} colour={colour} />
        <span className="flex-1 leading-tight">{label}</span>
        {count != null && <span className="tabular-nums font-semibold">{count}</span>}
      </label>
      {sub?.map((s) => (
        <p key={s.label} className="flex items-center gap-2 py-0.5 pl-[1.65rem] text-xs" style={{ color: MUTED, opacity: checked ? 1 : 0.5 }}>
          <Swatch kind={s.swatch} colour={s.colour} />
          <span className="flex-1">{s.label}</span>
          <span className="tabular-nums font-semibold" style={{ color: INK }}>{s.count}</span>
        </p>
      ))}
    </div>
  )
}

/** A light button for the panels. */
export function PanelButton({ children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...rest}
      className={`focus-ring rounded-lg py-1.5 text-xs font-medium hover:bg-slate-50 ${rest.className ?? ''}`}
      style={{ border: `1px solid ${RULE}`, background: '#fff', color: INK }}
    >
      {children}
    </button>
  )
}
