/**
 * New desktop layout: everything about the open district as one page to scroll, in sections. Each section reads the same way: a title,
 * a chart, a few large figures with small labels, then its source. Sections fold, download on their own (CSV), and the row under the
 * name jumps to them. Type and thin rules carry the order: no icons or tinted boxes (the owner found them generic).
 * Figures are shown as published; the data is lib/areaFigures.ts and lib/geography.ts.
 */
import { forgetOpenedFromCompare, fromCompareFor, sectionFor } from '../../lib/compareReturn'
import { COMPARE_FIELDS } from '../../lib/compare'
import { ChartHead, GroundWaterStrip, MonitorMap, PartsBar, RankBars, Waffle } from '../charts/district'
import { forestHeading, groundWaterHeading, groupHeading, landHeading, rankHeading, squares } from '../../lib/charts'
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
import { AirIndex, AirPart, PlanMonitors, PlanSources, Pm10Line, useCityPlan } from './AirPlan'

const nf = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 })
const int = (v: number) => v.toLocaleString('en-IN')
/** the largest named groups, darkest first; the rest of the whole is the pale one */
const SHADES = ['#0A4A82', '#1F6FBF', '#4E95D9', '#85B8EA', '#BAD8F4']
const OTHERS = '#E2E8F0'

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

function Key({ parts }: { parts: ChartPart[] }) {
  return (
    <ul className="space-y-1">
      {parts.map((p) => (
        <li key={p.label} className="flex items-center gap-1.5">
          <Swatch colour={p.color} />
          <span className="min-w-0 flex-1 truncate">{p.label}</span>
          <span className="font-semibold tabular-nums text-slate-900">{p.shown}</span>
        </li>
      ))}
    </ul>
  )
}

/** One published figure for all 24 districts as named bars, with this district picked out. The same figures as "Compare". */
function Standing({ doc, field, subject, name, kicker }: { doc: ProfilesDoc; field: FactField; subject: 'population' | 'forest'; name: string; kicker: string }) {
  const c = compareDistricts(doc as unknown as FactsDoc, field, 'desc')
  const rows = c.rows.filter((r): r is typeof r & { value: number } => r.value != null)
  const here = rows.find((r) => r.district === name)
  if (!here) return null
  return (
    <div data-standing={field}>
      <ChartHead kicker={kicker}>{rankHeading(subject, name, here.text, here.place!, rows.length)}</ChartHead>
      <RankBars key={name} rows={rows} name={name} label={c.label} />
      {here.areaDiffers && <From>The forest report measured this share on its own area for the district.</From>}
    </div>
  )
}

interface Town { name: string; pop: number; district: string; outline: boolean }
let townsOnce: Promise<Town[]> | null = null
function loadTowns(base: string): Promise<Town[]> {
  townsOnce ??= fetch(`${base}/places.geojson`)
    .then((r) => r.json() as Promise<{ features: { properties: { kind: string; name: string; pop?: number; district: string; outline?: number } }[] }>)
    .then((d) => d.features.flatMap((f) => (f.properties.kind !== 'village' && f.properties.pop ? [{ name: f.properties.name, pop: f.properties.pop, district: f.properties.district, outline: !!f.properties.outline }] : [])))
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
      <ChartHead kicker="Towns, 2011">{`Largest town here: ${towns[0].name}, ${int(towns[0].pop)} people`}</ChartHead>
      <ul className="mt-1.5">
        {towns.map((t) => (
          <li key={`${t.name}|${t.pop}`}> {/* the Census lists two towns of one name in some districts */}
            <button type="button" data-town={t.name} aria-pressed={picked === t.name} onClick={() => onPick(t.name)} title="Show this town on the map"
              className={`focus-ring flex w-full items-baseline justify-between gap-2 rounded px-1 py-0.5 text-left ${picked === t.name ? 'bg-accent-100' : 'hover:bg-slate-100'}`}>
              <span className="min-w-0 flex-1 truncate" title={t.name}>{t.name}</span>
              {!t.outline && <span className="text-[10px] text-slate-400">no outline</span>}
              <span className="font-semibold tabular-nums text-slate-900">{int(t.pop)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** The district's named Scheduled Tribes or Castes: the largest few, the rest on asking. */
function Communities({ doc, district }: { doc: ProfilesDoc; district: string }) {
  const here = doc.districts[district]
  const [kind, setKind] = useState<GroupKind>('st')
  const [all, setAll] = useState(false)
  const list = groupsOf(doc, district, kind)
  const total = kind === 'st' ? here?.st_2011 : here?.sc_2011
  if (!groupsOf(doc, district, 'st').length && !groupsOf(doc, district, 'sc').length) return null
  const shown = all ? list : list.slice(0, 6)
  return (
    <div data-communities>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <Sub>By name, 2011</Sub>
        <Toggle value={kind} options={[['st', 'Tribes'], ['sc', 'Castes']]} onChange={(v) => { setKind(v); setAll(false) }} />
      </div>
      {list.length > 0 && <p data-chart-heading className="mb-2 text-[13px] font-bold leading-snug text-slate-900">{groupHeading(kind, list[0][0], int(list[0][1]))}</p>}
      {total != null && total > 0 && list.length > 0 && (
        <>
          <PartsBar label={kind === 'st' ? 'Scheduled Tribe people by name' : 'Scheduled Caste people by name'}
            parts={[...list.slice(0, SHADES.length).map(([label, people], i) => ({ label, value: people, shown: int(people), color: SHADES[i] })),
              { label: 'All others', value: Math.max(0, total - list.slice(0, SHADES.length).reduce((a, [, n]) => a + n, 0)), color: OTHERS }]} />
          <p className="mb-2 mt-1 text-[11px] text-slate-500">{`The whole bar is the ${int(total)} ${kind === 'st' ? 'Scheduled Tribe' : 'Scheduled Caste'} people counted here. Pale: all others.`}</p>
        </>
      )}
      <ul>
        {shown.map(([label, people], i) => (
          <li key={label} className="flex items-center gap-1.5 px-1 py-0.5">
            {/* only the groups drawn in the bar carry its colour */}
            {SHADES[i] ? <Swatch colour={SHADES[i]} /> : <span aria-hidden className="h-2.5 w-2.5 shrink-0" />}
            <span className="min-w-0 flex-1 truncate" title={label}>{label}</span>
            <span className="font-semibold tabular-nums text-slate-900">{int(people)}</span>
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
  const { plan, doc: planDoc } = useCityPlan(base, name)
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
            {doc && <Standing doc={doc} field="population" subject="population" name={name} kicker="People by district" />}
            <From>{FIELD_DEFS.population.source}; town populations from the Primary Census Abstract, their outlines from Survey of India boundaries via India-WRIS; Scheduled Tribe and Caste from the Primary Census Abstract, their names from the appendices to Tables A-10 and A-11 · {FIELD_DEFS.forest_pct.source} · ESA WorldCover 2021</From>
          </Section>

          <Section meta={META.air} onDownload={get(['Air and power'])}>
            {(() => {
              const coalRows = coal.length > 0 && (
                <div>
                  <Sub>Coal power plants</Sub>
                  <Rows>{coal.map((x) => (
                    <li key={x.name} className="flex items-start justify-between gap-3 px-2.5 py-1.5">
                      <span className="min-w-0 text-slate-600"><Go to={{ kind: 'coalplant', slug: recordSlug(x.name) }}>{x.name}</Go></span>
                      <span className="shrink-0 font-semibold tabular-nums text-slate-900">{x.mw ? `${int(Math.round(x.mw))} MW` : 'NA'}</span>
                    </li>
                  ))}</Rows>
                </div>
              )
              const planned = !!p.monitors_planned_jspcb && <p>{p.monitors_planned_jspcb === 1 ? '1 place here is' : `${p.monitors_planned_jspcb} places here are`} listed for new live monitors (JSPCB tender, February 2026)</p>
              const monitorMap = doc && <MonitorMap district={name} counts={Object.fromEntries(Object.entries(doc.districts).map(([n, x]) => [n, { live: x.monitors_continuous_in_feed ?? 0, manual: x.monitors_manual_namp ?? 0 }]))} />
              // a district with a clean-air plan: three questions in order, each with a picture, and an index to jump between them
              if (plan && planDoc) {
                return (
                  <>
                    <AirIndex root={root} />
                    <AirPart id="quality" title="How is the air?"><Pm10Line plan={plan} doc={planDoc} /></AirPart>
                    <AirPart id="monitors" title="Who is measuring it?">
                      <PlanMonitors plan={plan} live={p.monitors_continuous_in_feed} manual={p.monitors_manual_namp} />
                      {planned}
                      {monitorMap}
                      {coalRows}
                    </AirPart>
                    <AirPart id="sources" title="What the plan names"><PlanSources plan={plan} /></AirPart>
                  </>
                )
              }
              return (
                <>
                  <Figures items={[
                    { value: p.monitors_continuous_in_feed == null ? 'NA' : String(p.monitors_continuous_in_feed), label: p.monitors_continuous_in_feed === 1 ? 'monitor in the CPCB live feed' : 'monitors in the CPCB live feed' },
                    { value: p.monitors_manual_namp == null ? 'NA' : String(p.monitors_manual_namp), label: p.monitors_manual_namp === 1 ? 'manual air monitor' : 'manual air monitors' },
                    // a district with no coal plant does not give a third of the row to a zero
                    ...(coal.length > 0 ? [{ value: String(coal.length), label: coal.length === 1 ? 'coal power plant' : 'coal power plants' }] : []),
                  ]} />
                  {coalRows}
                  {planned}
                  {monitorMap}
                </>
              )
            })()}
            <From>{FIELD_DEFS.monitors_continuous.source} · {FIELD_DEFS.monitors_manual.source}{coal.length > 0 ? ' · Global Energy Monitor (coal plants and their operating capacity)' : ''}</From>
          </Section>
        </>
      )}

      {g && d && (
        <Section meta={META.water} onDownload={get(['Water', 'Ground water'])}>
          <div>
            <Sub>Where its water comes from</Sub>
            <p>The streams that bring water in and take it out, the land that sends it, and the dams, canals and places on the way: a terrain-based estimate, drawn on the map.</p>
            <button type="button" data-district-water onClick={() => window.dispatchEvent(new CustomEvent('vg:district-water', { detail: name }))}
              className="focus-ring mt-1.5 min-h-11 w-full rounded-md border border-accent-500 bg-white px-3 text-sm font-semibold text-accent-700 hover:bg-accent-50">{`Where does ${name}’s water come from?`}</button>
          </div>
          <div>
            <Sub>Rivers</Sub>
            {rivers.length > 0
              ? <p className="flex flex-wrap gap-x-4 gap-y-1">{rivers.map((r) => <Go key={r.slug} to={{ kind: 'river', slug: r.slug }} className="focus-ring text-[13px] font-semibold text-accent-600 underline decoration-accent-200 underline-offset-2 hover:decoration-accent-500">{r.label}</Go>)}</p>
              : <p>No major river is mapped through this district.</p>}
            <From>India-WRIS</From>
          </div>
          {dams.length > 0 ? <DamList dams={dams} title="Large dams" /> : <div><Sub>Large dams</Sub><p>None in the National Register of Large Dams. Smaller dams are not in it.</p></div>}
          <div>
            <ChartHead kicker="Ground water by block">{groundWaterHeading(d.ground_water.map((b) => b.category))}</ChartHead>
            <GroundWaterStrip blocks={g.districts.flatMap((x) => x.ground_water.map((b) => ({ ...b, district: x.name })))} district={name}
              picked={mine?.kind === 'block' ? mine.block : null} onPick={(block) => pickHighlight({ kind: 'block', district: name, block })} />
            <p className="my-2 text-[11px] text-slate-500">Press a class or a block to see it on the map.</p>
            <GroundWater blocks={d.ground_water} picked={mine?.kind === 'block' ? mine.block : null} onPick={(block) => pickHighlight({ kind: 'block', district: name, block })}
              pickedClass={mine?.kind === 'class' ? mine.category : null} onPickClass={(category) => pickHighlight({ kind: 'class', district: name, category })} />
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
              <ChartHead kicker="Land cover · estimate">{landHeading(charts.landcover.parts.map((x) => x.label), squares(charts.landcover.parts.map((x) => x.value)))}</ChartHead>
              <Waffle parts={charts.landcover.parts} label={charts.landcover.title} />
              <div className="mt-2"><Key parts={charts.landcover.parts} /></div>
              <From>Our estimate from the European Space Agency&rsquo;s satellite land map (ESA WorldCover 2021). Its tree cover is a different measure from the official forest figure below, so the two do not match: the Forest Survey of India counts patches of at least 1 hectare with more than 10% canopy, from its own satellite pictures.</From>
            </div>
          )}
          {charts.forest && (
            <div data-chart="forest">
              <ChartHead kicker={`${charts.forest.title} by density`}>{forestHeading(charts.forest.parts)}</ChartHead>
              <PartsBar parts={charts.forest.parts} label={charts.forest.title} />
              <div className="mt-2"><Key parts={charts.forest.parts} /></div>
            </div>
          )}
          {doc && <Standing doc={doc} field="forest_pct" subject="forest" name={name} kicker="Forest cover by district" />}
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
