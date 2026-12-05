/**
 * New desktop layout: everything about the open district as one page to scroll, in sections. Each section reads the same way: a title,
 * a chart, a few large figures with small labels, then its source. Sections fold, download on their own (CSV), and the row under the
 * name jumps to them. Type and thin rules carry the order: no icons or tinted boxes (the owner found them generic).
 * Figures are shown as published; the data is lib/areaFigures.ts and lib/geography.ts.
 */
import { forgetOpenedFromCompare, fromCompareFor, sectionFor } from '../../lib/compareReturn'
import { COMPARE_FIELDS } from '../../lib/compare'
import { ringSlices } from '../../lib/donut'
import { GROUPS_NOTE, groupsOf, type GroupKind } from '../../lib/communities'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { DamList, DistrictProtected, Fact, Go, GroundWater, Quotes, Rows } from '../geography/content'
import { districtCharts, downloadDistrictCsv, type Chart, type ChartPart, type Topic } from '../../lib/areaFigures'
import { quotesFor, type Geography } from '../../lib/geography'
import { recordSlug } from '../../lib/records'
import { currentHighlight, onHighlight, pickHighlight, setHighlight } from '../../lib/mapHighlight'
import { compareDistricts } from '../../lib/compare'
import { FIELD_DEFS, type FactField, type ProfilesDoc as FactsDoc } from '../../lib/jhFacts'
import { loadProfiles, type ProfilesDoc } from './context/profiles'

const nf = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 })
const int = (v: number) => v.toLocaleString('en-IN')
/** one colour for the charts that have no published colours of their own (the platform's blue), a darker one for the peak */
const BAR = '#71AFE5'
const PEAK = '#0A4A82'

// ---- the pieces every section is made of ------------------------------------------------------------------------------------

interface Meta { id: string; title: string; jump: string }
const META = {
  people: { id: 'people', title: 'People and land', jump: 'People' },
  air: { id: 'air', title: 'Air and power', jump: 'Air' },
  water: { id: 'water', title: 'Water', jump: 'Water' },
  land: { id: 'land', title: 'Land and forest', jump: 'Land' },
  words: { id: 'words', title: 'District websites', jump: 'Websites' },
} satisfies Record<string, Meta>

function Section({ meta, onDownload, children }: { meta: Meta; onDownload?: () => void; children: ReactNode }) {
  const [open, setOpen] = useState(true)
  return (
    <section data-section={meta.id} aria-label={meta.title} className="scroll-mt-24 border-b border-slate-200 px-4 py-4 [html[data-vg-layout=phone]_&]:py-2.5">
      <div className="flex items-baseline gap-2">
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="focus-ring flex min-w-0 flex-1 items-baseline gap-2 text-left">
          <h2 className="truncate text-[15px] font-bold text-slate-900">{meta.title}</h2>
          <span aria-hidden className="ml-auto text-base leading-none text-slate-400">{open ? '−' : '+'}</span>
        </button>
        {onDownload && (
          <button type="button" onClick={onDownload} aria-label={`Download the ${meta.title} figures`} title="Download these figures (CSV)"
            className="focus-ring shrink-0 text-[11px] font-semibold text-accent-600 hover:underline">CSV</button>
        )}
      </div>
      {open && <div className="mt-3 space-y-4 text-xs text-slate-700">{children}</div>}
    </section>
  )
}

const Sub = ({ children }: { children: ReactNode }) => <h3 className="mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-slate-500">{children}</h3>
const From = ({ children }: { children: ReactNode }) => <p className="mt-1.5 text-[10px] leading-snug text-slate-500">{children}</p>

/** Large figures, small labels under them. A published zero is a fact but not a headline: it is drawn quietly. */
function Figures({ items }: { items: { value: string; label: string }[] }) {
  return (
    <dl className="grid grid-cols-3 gap-x-3 gap-y-3">
      {items.map((f) => (
        <div key={f.label} className="flex min-w-0 flex-col-reverse justify-end">
          <dt className="mt-0.5 text-[11px] leading-snug text-slate-500">{f.label}</dt>
          <dd className={`text-[19px] font-bold leading-tight tabular-nums ${f.value === '0' || f.value === 'NA' ? 'text-slate-400' : 'text-slate-900'}`}>{f.value}</dd>
        </div>
      ))}
    </dl>
  )
}

function Toggle<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex gap-0.5 rounded-md bg-slate-100 p-0.5">
      {options.map(([v, label]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}
          className={`focus-ring rounded px-3 py-1 text-[11px] font-semibold ${v === value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:bg-white/60'}`}>
          {label}
        </button>
      ))}
    </div>
  )
}

// ---- charts -----------------------------------------------------------------------------------------------------------------

const Swatch = ({ colour }: { colour: string }) => <span className="h-2.5 w-2.5 shrink-0 rounded-sm border border-slate-900/10" style={{ background: colour }} />

function Key({ parts, bars, picked, onPick }: { parts: ChartPart[]; bars?: boolean; picked?: string | null; onPick?: (label: string) => void }) {
  const total = parts.reduce((a, p) => a + p.value, 0)
  return (
    <ul className="space-y-1">
      {parts.map((p) => (
        <li key={p.label}>
          {onPick ? (
            <button type="button" data-class={p.label} aria-pressed={picked === p.label} onClick={() => onPick(p.label)} title="Show these on the map"
              className={`focus-ring flex w-full items-center gap-1.5 rounded px-1 py-0.5 text-left ${picked === p.label ? 'bg-accent-100' : 'hover:bg-slate-100'}`}>
              <Swatch colour={p.color} />
              <span className="min-w-0 flex-1 truncate">{p.label}</span>
              <span className="font-semibold tabular-nums text-slate-900">{p.shown}</span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <Swatch colour={p.color} />
              <span className="min-w-0 flex-1 truncate">{p.label}</span>
              <span className="font-semibold tabular-nums text-slate-900">{p.shown}</span>
            </div>
          )}
          {bars && <div className="mt-0.5 h-1.5 rounded-full bg-slate-100"><div className="h-1.5 rounded-full" style={{ width: `${total ? (p.value / total) * 100 : 0}%`, background: p.color }} /></div>}
        </li>
      ))}
    </ul>
  )
}

/** One bar split into its parts, as wide as each part. */
function Split({ chart, counts }: { chart: Chart; counts?: boolean }) {
  const parts = chart.parts.filter((p) => p.value > 0)
  return (
    <div role="img" aria-label={`${chart.title}: ${chart.parts.map((p) => `${p.label} ${p.shown}`).join(', ')}`} className="flex h-5 gap-px overflow-hidden rounded-md bg-slate-100">
      {parts.map((p) => (
        <span key={p.label} title={`${p.label}: ${p.shown}`} className="flex items-center justify-center text-[10px] font-bold text-slate-900" style={{ flexGrow: p.value, flexBasis: 0, background: p.color }}>
          {counts && <span className="rounded bg-white/80 px-1 leading-4">{p.value}</span>}
        </span>
      ))}
    </div>
  )
}

function Donut({ chart }: { chart: Chart }) {
  const total = chart.parts.reduce((a, p) => a + p.value, 0)
  const top = chart.parts[0]
  const slices = total ? ringSlices(chart.parts.map((p) => p.value)) : []
  return (
    <div className="relative mx-auto h-40 w-40">
      <svg viewBox="0 0 100 100" className="h-full w-full" role="img" aria-label={`${chart.title}: ${chart.parts.map((p) => `${p.label} ${p.shown}`).join(', ')}`}>
        {chart.parts.map((p, i) => (slices[i] ? (
          <path key={p.label} d={slices[i]!} fill={p.color}>
            <title>{`${p.label}: ${p.shown}`}</title>
          </path>
        ) : null))}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-lg font-bold leading-none tabular-nums text-slate-900">{top.shown}</span>
        <span className="mt-0.5 max-w-[5.5rem] text-[10px] leading-tight text-slate-500">{top.label}</span>
      </div>
    </div>
  )
}

const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`

/** One published figure for all 24 districts, largest first, with this district picked out. The same figures as "Compare". */
function Standing({ doc, field, name, title }: { doc: ProfilesDoc; field: FactField; name: string; title: string }) {
  const c = compareDistricts(doc as unknown as FactsDoc, field, 'desc')
  const rows = c.rows.filter((r) => r.value != null)
  const here = rows.find((r) => r.district === name)
  if (!here) return null
  return (
    <div data-standing={field}>
      <div className="flex items-baseline justify-between gap-2">
        <Sub>{title}</Sub>
        <p className="text-[11px] text-slate-600">{here.value === 0 ? 'none here' : `${ordinal(here.place!)} of ${rows.length}`}</p>
      </div>
      <div role="img" aria-label={`${c.label}, all districts, largest first. ${name}: ${here.text}`} className="flex h-14 items-end gap-px border-b border-slate-300">
        {rows.map((r) => (
          <span key={r.district} title={`${r.district}: ${r.text}`} className="min-w-0 flex-1" style={{ height: r.value ? `${Math.max(4, r.share * 100)}%` : '2px', background: r.district === name ? PEAK : '#CBD5E1' }} />
        ))}
      </div>
      <div className="mt-0.5 flex justify-between text-[10px] tabular-nums text-slate-500">
        <span>{rows[0].district === name ? '' : `${rows[0].district}, ${rows[0].text}`}</span>
        <span className="font-semibold text-slate-900">{name}: {here.text}</span>
      </div>
      {here.areaDiffers && <From>The forest report measured this share on its own area for the district.</From>}
    </div>
  )
}

interface Town { name: string; pop: number; district: string }
let townsOnce: Promise<Town[]> | null = null
function loadTowns(base: string): Promise<Town[]> {
  townsOnce ??= fetch(`${base}/places.geojson`)
    .then((r) => r.json() as Promise<{ features: { properties: { kind: string; name: string; pop?: number; district: string } }[] }>)
    .then((d) => d.features.flatMap((f) => (f.properties.kind !== 'village' && f.properties.pop ? [{ name: f.properties.name, pop: f.properties.pop, district: f.properties.district }] : [])))
  townsOnce.catch(() => { townsOnce = null })
  return townsOnce
}

/** The district's largest towns, each with its own Census count. */
function Towns({ base, district, picked, onPick }: { base: string; district: string; picked: string | null; onPick: (town: string) => void }) {
  const [all, setAll] = useState<Town[]>([])
  useEffect(() => {
    let live = true
    loadTowns(base).then((t) => { if (live) setAll(t) }).catch(() => {})
    return () => { live = false }
  }, [base])
  const towns = all.filter((t) => t.district === district).sort((a, b) => b.pop - a.pop).slice(0, 6)
  if (towns.length < 2) return null
  return (
    <div data-towns>
      <Sub>Largest towns, 2011</Sub>
      <ul className="space-y-1.5">
        {towns.map((t) => (
          <li key={`${t.name}|${t.pop}`}> {/* the Census lists two towns of one name in some districts */}
            <button type="button" data-town={t.name} aria-pressed={picked === t.name} onClick={() => onPick(t.name)} title="Show this town on the map"
              className={`focus-ring grid w-full grid-cols-[6.5rem_1fr_4.5rem] items-center gap-2 rounded text-left ${picked === t.name ? 'bg-accent-100' : 'hover:bg-slate-100'}`}>
              <span className="truncate" title={t.name}>{t.name}</span>
              <span className="h-2.5 bg-slate-100"><span className="block h-2.5" style={{ width: `${(t.pop / towns[0].pop) * 100}%`, background: BAR }} /></span>
              <span className="text-right font-semibold tabular-nums text-slate-900">{int(t.pop)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** The district's named Scheduled Tribes or Castes: the largest few, the rest on asking. */
function Communities({ doc, district }: { doc: ProfilesDoc; district: string }) {
  const [kind, setKind] = useState<GroupKind>('st')
  const [all, setAll] = useState(false)
  const list = groupsOf(doc, district, kind)
  if (!groupsOf(doc, district, 'st').length && !groupsOf(doc, district, 'sc').length) return null
  const shown = all ? list : list.slice(0, 6)
  return (
    <div data-communities>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <Sub>By name, 2011</Sub>
        <Toggle value={kind} options={[['st', 'Tribes'], ['sc', 'Castes']]} onChange={(v) => { setKind(v); setAll(false) }} />
      </div>
      <ul className="space-y-1.5">
        {shown.map(([label, people]) => (
          <li key={label} className="grid grid-cols-[6.5rem_1fr_4.5rem] items-center gap-2">
            <span className="truncate" title={label}>{label}</span>
            <span className="h-2.5 bg-slate-100"><span className="block h-2.5" style={{ width: `${(people / list[0][1]) * 100}%`, background: BAR }} /></span>
            <span className="text-right font-semibold tabular-nums text-slate-900">{int(people)}</span>
          </li>
        ))}
      </ul>
      {list.length > 6 && (
        <button type="button" onClick={() => setAll(!all)} className="focus-ring mt-1.5 rounded text-[11px] font-semibold text-accent-600 hover:underline">
          {all ? 'Show the largest only' : `Show all ${list.length} ${kind === 'st' ? 'tribes' : 'castes'}`}
        </button>
      )}
      <p className="mt-1.5 text-[11px] leading-snug text-slate-500">{GROUPS_NOTE}</p>
    </div>
  )
}

// ---- the sheet --------------------------------------------------------------------------------------------------------------

export default function DistrictSheet({ g, name, base, onClose, onBackToCompare }: { g: Geography | null; name: string; base: string; onClose: () => void; onBackToCompare?: () => void }) {
  const [doc, setDoc] = useState<ProfilesDoc | null>(null)
  const [land, setLand] = useState<'pie' | 'bar'>('pie')
  const root = useRef<HTMLDivElement>(null)
  // opened from the ranking of districts: start at the part of the page the ranking was about, and offer the way back
  const fromCompare = fromCompareFor(name)
  useEffect(() => {
    let live = true
    void loadProfiles(base).then((d) => { if (live) setDoc(d) })
    return () => { live = false }
  }, [base])
  // the link of the section being read is underlined
  const [at, setAt] = useState('people')
  useEffect(() => {
    const box = root.current?.closest('[data-side-details]')
    if (!box) return
    const read = () => {
      const edge = (root.current?.querySelector('header')?.getBoundingClientRect().bottom ?? 0) + 24
      const passed = [...(root.current?.querySelectorAll<HTMLElement>('[data-section]') ?? [])].filter((n) => n.getBoundingClientRect().top <= edge)
      const atEnd = box.scrollTop + box.clientHeight >= box.scrollHeight - 4
      const now = atEnd ? [...(root.current?.querySelectorAll<HTMLElement>('[data-section]') ?? [])].pop() : passed.pop()
      setAt(now?.dataset.section ?? 'people')
    }
    box.addEventListener('scroll', read, { passive: true })
    return () => box.removeEventListener('scroll', read)
  }, [name])
  // what the charts have picked out on the map; it goes when the page does
  const [hl, setHl] = useState(currentHighlight)
  useEffect(() => onHighlight(setHl), [])
  useEffect(() => () => setHighlight(null), [name])
  const mine = hl?.district === name ? hl : null
  // another district starts at the top
  useEffect(() => { root.current?.closest('[data-side-details]')?.scrollTo(0, 0) }, [name])

  const p = doc?.districts[name]
  const d = g?.districts.find((x) => x.name === name)
  const charts = doc ? Object.fromEntries(districtCharts(name, doc).map((c) => [c.key, c])) as Partial<Record<Chart['key'], Chart>> : {}
  const get = (topics: Topic[]) => () => { if (doc) void downloadDistrictCsv(name, doc, topics) }
  const coal = p?.coal_plants ?? []
  const rivers = g && d ? g.rivers.filter((r) => d.rivers.includes(r.slug)) : []
  const dams = g && d ? g.dams.filter((x) => d.dams.includes(x.slug)) : []
  const quotes = g && d ? quotesFor(g, d.quotes) : []
  const shown: Meta[] = [META.people, META.air, META.water, META.land, ...(quotes.length > 0 ? [META.words] : [])]
  const toSection = (id: string) => root.current?.querySelector(`[data-section="${id}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  const jump = (id: string) => {
    // a phone: Land opens on a chart, and a panel too short to show the whole of it is taken to full height first
    const chart = id === 'land' ? root.current?.querySelector(`[data-section="land"] [data-chart]`) : null
    const section = chart?.closest('[data-section]')
    const box = root.current?.closest('[data-side-details]')
    const head = root.current?.querySelector('header')
    if (chart && section && box && head && document.documentElement.dataset.vgLayout === 'phone'
      && chart.getBoundingClientRect().bottom - section.getBoundingClientRect().top > box.clientHeight - head.offsetHeight) {
      window.dispatchEvent(new Event('vg:sheet-full'))
      window.setTimeout(() => toSection(id), 80) // the panel has its new height by then
    } else toSection(id)
  }
  const arrived = useRef<string | null>(null)
  useEffect(() => {
    if (!fromCompare || !p || arrived.current === name) return
    arrived.current = name
    const section = sectionFor(fromCompare.field)
    if (section !== 'people') window.setTimeout(() => jump(section), 350)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromCompare?.field, p, name])

  return (
    <div ref={root} data-district-sheet className="-mx-2.5 -mt-2.5 -mb-2.5 bg-white">
      <header className="sticky -top-2.5 z-10 border-b border-slate-300 bg-white px-4 pt-3 [html[data-vg-layout=phone]_&]:pt-0.5">
        <div className="flex items-start gap-3 [html[data-vg-layout=phone]_&]:items-center [html[data-vg-layout=phone]_&]:gap-2">
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold leading-tight text-slate-900 [html[data-vg-layout=phone]_&]:text-xl">{name}</h1>
            {p?.area_km2 != null && <p className="text-xs tabular-nums text-slate-500">District · {int(p.area_km2)} km²</p>}
          </div>
          {/* the lowest panel height shows the name only: this says there is more, and opens it (index.css shows it there, in Save's place) */}
          <button type="button" data-peek-expand onClick={() => window.dispatchEvent(new CustomEvent('vg:sheet-half'))}
            className="focus-ring min-h-11 shrink-0 px-1.5 text-sm font-semibold text-accent-700 hover:underline">Show details</button>
          {/* saving is a second thought: it stands by the close button and does not take a line before the information */}
          {p && (
            <button type="button" data-save-jump aria-label="Save or print this page" onClick={() => root.current?.querySelector('[data-district-export]')?.scrollIntoView({ block: 'end', behavior: 'smooth' })}
              className="focus-ring min-h-11 shrink-0 px-1.5 text-xs font-semibold text-accent-700 hover:underline">Save</button>
          )}
          <button type="button" onClick={() => { forgetOpenedFromCompare(); onClose() }} aria-label="Close the district and go back to the whole state" title="Close (back to the whole state)"
            className="focus-ring text-xl leading-none text-slate-500 hover:text-slate-900 [html[data-vg-layout=phone]_&]:h-11 [html[data-vg-layout=phone]_&]:w-11">×</button>
        </div>
        <nav aria-label="Jump to a section" className="mt-2 flex [html[data-vg-layout=phone]_&]:mt-0">
          {shown.map((m) => (
            <button key={m.id} type="button" onClick={() => jump(m.id)} data-jump={m.id} aria-current={m.id === at ? 'true' : undefined}
              className={`focus-ring min-h-11 flex-1 border-b-2 pb-2 text-xs font-semibold ${m.id === at ? 'border-accent-500 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-900'}`}>
              {m.jump}
            </button>
          ))}
        </nav>
      </header>

      {!p && <p className="px-4 py-3 text-xs text-slate-500">{doc ? 'No figures for this district.' : 'Loading…'}</p>}

      {p && fromCompare && onBackToCompare && (
        <div className="px-4 pt-1">
          <button type="button" onClick={() => { forgetOpenedFromCompare(); onBackToCompare() }} className="focus-ring min-h-11 text-sm font-semibold text-accent-700 hover:underline">
            ‹ Back to the comparison: {COMPARE_FIELDS.find((f) => f.field === fromCompare.field)?.short ?? ''}
          </button>
        </div>
      )}
      {p && (
        <>
          <Section meta={META.people} onDownload={get(['District', 'Forest', 'Land cover'])}>
            <Figures items={[
              { value: p.population_2011 == null ? 'NA' : int(p.population_2011), label: 'people (2011)' },
              { value: p.forest_pct == null ? 'NA' : `${p.forest_pct}%`, label: 'forest' },
              { value: p.landcover_pct?.['Built-up'] == null ? 'NA' : `${nf.format(p.landcover_pct['Built-up'])}%`, label: 'built-up (estimate)' },
            ]} />
            {p.st_2011 != null && p.sc_2011 != null && (
              <Figures items={[
                { value: int(p.st_2011), label: 'Scheduled Tribe (2011)' },
                { value: int(p.sc_2011), label: 'Scheduled Caste (2011)' },
              ]} />
            )}
            {doc && <Communities key={name} doc={doc} district={name} />}
            <Towns base={base} district={name} picked={mine?.kind === 'town' ? mine.town : null} onPick={(town) => pickHighlight({ kind: 'town', district: name, town })} />
            {doc && <Standing doc={doc} field="population" name={name} title="People by district" />}
            <From>{FIELD_DEFS.population.source}; towns from the town directory, via India-WRIS; Scheduled Tribe and Caste from the Primary Census Abstract, their names from the appendices to Tables A-10 and A-11 · {FIELD_DEFS.forest_pct.source} · ESA WorldCover 2021</From>
          </Section>

          <Section meta={META.air} onDownload={get(['Air and power'])}>
            <Figures items={[
              { value: p.monitors_continuous_in_feed == null ? 'NA' : String(p.monitors_continuous_in_feed), label: 'monitors in the CPCB live feed' },
              { value: p.monitors_manual_namp == null ? 'NA' : String(p.monitors_manual_namp), label: 'manual air monitors' },
              { value: String(coal.length), label: 'coal power plants' },
            ]} />
            {coal.length > 0 && (
              <Rows>{coal.map((x) => (
                <li key={x.name} className="flex items-start justify-between gap-3 px-2.5 py-1.5">
                  <span className="min-w-0 text-slate-600"><Go to={{ kind: 'coalplant', slug: recordSlug(x.name) }}>{x.name}</Go></span>
                  <span className="shrink-0 font-semibold tabular-nums text-slate-900">{x.mw ? `${int(Math.round(x.mw))} MW` : 'NA'}</span>
                </li>
              ))}</Rows>
            )}
            {!!p.monitors_planned_jspcb && <p>{p.monitors_planned_jspcb === 1 ? '1 more live monitor' : `${p.monitors_planned_jspcb} more live monitors`} planned (JSPCB tender, Dec 2025)</p>}
            {doc && <Standing doc={doc} field="monitors_continuous" name={name} title="CPCB live feed monitors by district" />}
            {doc && <Standing doc={doc} field="monitors_manual" name={name} title="Manual monitors by district" />}
            <From>{FIELD_DEFS.monitors_continuous.source} · {FIELD_DEFS.monitors_manual.source} · Global Energy Monitor (coal plants)</From>
          </Section>
        </>
      )}

      {g && d && (
        <Section meta={META.water} onDownload={get(['Water', 'Ground water'])}>
          <div>
            <Sub>Rivers</Sub>
            {rivers.length > 0
              ? <p className="flex flex-wrap gap-x-4 gap-y-1">{rivers.map((r) => <Go key={r.slug} to={{ kind: 'river', slug: r.slug }} className="focus-ring text-[13px] font-semibold text-accent-600 underline decoration-accent-200 underline-offset-2 hover:decoration-accent-500">{r.label}</Go>)}</p>
              : <p>No major river is mapped through this district.</p>}
            <From>India-WRIS</From>
          </div>
          {dams.length > 0 ? <DamList dams={dams} title="Large dams" /> : <div><Sub>Large dams</Sub><p>None in the National Register of Large Dams. Smaller dams are not in it.</p></div>}
          <div>
            <Sub>Ground water by block</Sub>
            <p className="mb-2 text-[11px] text-slate-500">Press a class or a block to see it on the map.</p>
            {charts.groundwater && (
              <div className="mb-3 space-y-2">
                <Split chart={charts.groundwater} counts />
                <Key parts={charts.groundwater.parts} picked={mine?.kind === 'class' ? mine.category : null} onPick={(category) => pickHighlight({ kind: 'class', district: name, category })} />
              </div>
            )}
            <GroundWater blocks={d.ground_water} picked={mine?.kind === 'block' ? mine.block : null} onPick={(block) => pickHighlight({ kind: 'block', district: name, block })} />
          </div>
          <div>
            <Sub>Projects with canals</Sub>
            {d.canals.length ? <Rows>{d.canals.map((c) => <Fact key={c.project} long={c.kinds.join(', ').length > 28} name={<Go to={{ kind: 'canal', slug: recordSlug(c.project) }}>{c.project.replace(/_/g, ' ')}</Go>} value={<span className="font-normal text-slate-500">{c.kinds.join(', ').toLowerCase()}</span>} />)}</Rows> : <p>No canal of a recorded project is mapped here.</p>}
            <From>India-WRIS. A mapped canal does not mean water is flowing in it.</From>
          </div>
        </Section>
      )}

      {p && (
        <Section meta={META.land} onDownload={get(['Land cover', 'Forest'])}>
          {charts.landcover && (
            <div data-chart="landcover">
              <div className="mb-2 flex items-center justify-between gap-2"><Sub>Land cover · estimate</Sub><Toggle value={land} options={[['pie', 'Pie'], ['bar', 'Bar']]} onChange={setLand} /></div>
              {land === 'pie' && <Donut chart={charts.landcover} />}
              <div className={land === 'pie' ? 'mt-2' : ''}><Key parts={charts.landcover.parts} bars={land === 'bar'} /></div>
              <From>ESA WorldCover 2021</From>
            </div>
          )}
          {charts.forest && (
            <div data-chart="forest">
              <Sub>{charts.forest.title} by density</Sub>
              <Split chart={charts.forest} />
              <div className="mt-2"><Key parts={charts.forest.parts} /></div>
            </div>
          )}
          {doc && <Standing doc={doc} field="forest_pct" name={name} title="Forest cover by district" />}
          <From>{FIELD_DEFS.forest_pct.source}</From>
          {d && <DistrictProtected d={d} />}
        </Section>
      )}

      {quotes.length > 0 && <Section meta={META.words}><Quotes quotes={quotes} /></Section>}

      {p && (
        <div data-district-export className="flex flex-wrap gap-2 px-4 py-4">
          {([['report', 'Report (PDF)'], ['picture', 'Map picture']] as const).map(([what, label]) => (
            <button key={what} type="button" data-district-take={what} onClick={() => window.dispatchEvent(new CustomEvent('vg:export', { detail: what }))}
              className="focus-ring rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50">{label}</button>
          ))}
          <button type="button" onClick={() => { if (doc) void downloadDistrictCsv(name, doc) }}
            className="focus-ring rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50">All figures (CSV)</button>
        </div>
      )}
    </div>
  )
}
