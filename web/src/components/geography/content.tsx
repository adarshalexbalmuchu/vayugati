/**
 * What is said about a river, dam, district or basin, in the plainest terms the sources allow. Used beside the map ("Learn more") and on
 * the /geography pages. Every block names its source; what is not known is said to be not known.
 */
import { plainOwner } from '../../lib/damOwner'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { loadProfiles, type ProfilesDoc } from '../map/context/profiles'
import { GROUND_WATER_BANDS, byConcern, groundWaterColor, quotesFor, type Dam, type Geography, type Quote } from '../../lib/geography'
import type { LearnSubject } from '../../lib/learnBus'
import { isRecordKind, recordSlug } from '../../lib/records'
import RecordStory from './RecordStory'
import { ChartHead, GroundWaterStrip } from '../charts/district'
import { groundWaterHeading } from '../../lib/charts'
import { openSlab } from '../../lib/circleSlabBus'

/** Set beside the map, where a name opens its story in place; unset on the pages, where it is a link. */
export const GeoNav = createContext<((subject: LearnSubject) => void) | null>(null)

const slugOf = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
const list = (items: ReactNode[]) => items.map((x, i) => <span key={i}>{i === 0 ? '' : i === items.length - 1 ? ' and ' : ', '}{x}</span>)
const plain = (purpose: string) => purpose.split(' / ').join(', ')

/** The buttons either side of the name when the story is beside the map (Back, Close). */
export const HeaderControls = createContext<{ leading?: ReactNode; trailing?: ReactNode; noSources?: boolean }>({})

const inline = 'focus-ring font-medium text-accent-600 underline decoration-accent-200 underline-offset-2 hover:decoration-accent-500'

export function Go({ to, children, className = inline }: { to: LearnSubject; children: ReactNode; className?: string }) {
  const open = useContext(GeoNav)
  if (open) return <button type="button" onClick={() => open(to)} className={`${className} text-left`}>{children}</button>
  return <Link to={`/geography/${to.kind}/${to.slug}`} className={className}>{children}</Link>
}

// The pieces below are the ones of the map's district panel (components/map/context/profilePanel.ts), so the two read as one product.
const Label = ({ children }: { children: ReactNode }) => <h2 className="mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-slate-500">{children}</h2>
const Note = ({ children }: { children: ReactNode }) => <p className="mt-1.5 text-[11px] leading-snug text-slate-500">{children}</p>
const From = ({ children }: { children: ReactNode }) => <p className="mt-1.5 text-[10px] leading-snug text-slate-500">{children}</p>
export const Rows = ({ children }: { children: ReactNode }) => <ul className="divide-y divide-slate-200/70 overflow-hidden rounded-md bg-slate-50">{children}</ul>
const action = 'focus-ring block w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-center text-xs font-semibold text-slate-700 hover:bg-slate-50'

/** A link to a 3D model. Beside the map the map decides where it opens (in its own place, in the new layout). */
function See3D({ to, children }: { to: string; children: ReactNode }) {
  const beside = useContext(GeoNav)
  return (
    <Link to={to} className={action} onClick={(e) => {
      if (!beside || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      e.preventDefault()
      openSlab(to)
    }}>{children}</Link>
  )
}

function Section({ title, source, children }: { title?: string; source?: string; children: ReactNode }) {
  return (
    <section>
      {title && <Label>{title}</Label>}
      {children}
      {source && <From>{source}</From>}
    </section>
  )
}

/** A name on the left, what is said of it on the right. A long value goes under its name, full width: beside it, it becomes a tall stack
 *  of words. */
export const Fact = ({ name, value, long = typeof value === 'string' && value.length > 28 }: { name: ReactNode; value: ReactNode; long?: boolean }) => (
  <li className={long ? 'px-2.5 py-1.5' : 'flex items-baseline justify-between gap-4 px-2.5 py-1.5'}>
    <span className={`min-w-0 break-words text-xs text-slate-600 ${long ? 'block' : 'flex-[1_1_50%]'}`}>{name}</span>
    <span className={`min-w-0 break-words text-xs font-semibold text-slate-900 ${long ? 'mt-0.5 block leading-snug' : 'flex-[1_1_40%] text-right'}`}>{value}</span>
  </li>
)

/** A row that opens something else. */
const Open = ({ to, name, side, sub }: { to: LearnSubject; name: string; side?: ReactNode; sub?: string }) => (
  <li>
    <Go to={to} className="focus-ring flex w-full items-center gap-3 px-2.5 py-1.5 hover:bg-slate-100">
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-semibold text-slate-900">{name}</span>
        {sub && <span className="block text-[11px] leading-snug text-slate-500">{sub}</span>}
      </span>
      {side && <span className="text-xs tabular-nums text-slate-500">{side}</span>}
      <span aria-hidden className="text-slate-400">›</span>
    </Go>
  </li>
)

const Figures = ({ items, source }: { items: { label: string; value: string }[]; source: string }) => (
  <Section source={source}>
    <dl className="grid grid-cols-3 gap-1">
      {items.map((t) => (
        <div key={t.label} className="rounded-md bg-slate-50 px-2.5 py-1.5">
          <dt className="text-[10px] font-medium uppercase tracking-wide text-slate-500">{t.label}</dt>
          <dd className="text-[15px] font-bold leading-tight tabular-nums text-slate-900">{t.value}</dd>
        </div>
      ))}
    </dl>
  </Section>
)

interface Tab { name: string; body: ReactNode }

/** Name and tabs stay put at the top; the chosen tab scrolls under them. */
function Frame({ kind, name, drawing, tabs: all }: { kind: string; name: string; drawing?: ReactNode; tabs: Tab[] }) {
  const { leading, trailing, noSources } = useContext(HeaderControls)
  // where the page has its own list of sources, the story does not repeat it
  const tabs = noSources ? all.filter((t) => t.name !== 'Sources') : all
  const [at, setAt] = useState(0)
  return (
    <article className="bg-white">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white px-4 pb-2.5 pt-3">
        <div className="flex items-center gap-2.5">
          {leading}
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-base font-bold leading-tight text-slate-900">{name}</h1>
            <p className="text-[11px] text-slate-500">{kind}</p>
          </div>
          {trailing}
        </div>
        <div role="tablist" className="mt-2.5 flex gap-0.5 rounded-md bg-slate-100 p-0.5">
          {tabs.map((t, i) => (
            <button key={t.name} type="button" role="tab" aria-selected={i === at}
              onClick={(e) => { setAt(i); e.currentTarget.closest('[data-learn-scroll]')?.scrollTo(0, 0) }}
              className={`focus-ring flex-1 whitespace-nowrap rounded px-2 py-1 text-[11px] font-semibold transition ${i === at ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:bg-white/60'}`}>
              {t.name}
            </button>
          ))}
        </div>
      </header>
      <div role="tabpanel" className="space-y-5 px-4 py-4 text-[13px] leading-relaxed text-slate-700">
        {at === 0 && drawing}
        {tabs[at].body}
      </div>
    </article>
  )
}

/** Where everything on this story comes from, in full. */
function Sources({ items }: { items: [string, string][] }) {
  return (
    <Section title="Where this comes from">
      <ul className="space-y-2 text-[11px] leading-snug text-slate-500">
        {items.map(([label, text]) => (<li key={label}><span className="font-semibold text-slate-600">{label}: </span>{text}</li>))}
      </ul>
    </Section>
  )
}

/** Dams, oldest first. */
export function DamList({ dams, title, current }: { dams: Dam[]; title: string; current?: string }) {
  const ordered = [...dams].sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999) || a.name.localeCompare(b.name))
  return (
    <Section title={title} source="National Register of Large Dams. The year is when each was completed.">
      <Rows>
        {ordered.map((d) => d.slug === current
          ? <li key={d.slug} className="flex items-center gap-3 bg-accent-50 px-2.5 py-1.5 text-xs"><span className="flex-1 font-semibold text-slate-900">{d.name} <span className="font-normal text-slate-500">(this dam)</span></span><span className="tabular-nums text-slate-500">{d.year ?? '—'}</span><span aria-hidden className="invisible">›</span></li>
          : <Open key={d.slug} to={{ kind: 'dam', slug: d.slug }} name={d.name} side={d.year ?? '—'} sub={d.purpose ? plain(d.purpose) : undefined} />)}
      </Rows>
    </Section>
  )
}

export function Quotes({ quotes }: { quotes: Quote[] }) {
  if (quotes.length === 0) return <Section title="What district websites say"><Note>We have not found a description on a district website yet. Nothing is filled in from elsewhere.</Note></Section>
  return (
    <Section title={quotes.some((q) => q.source) ? 'What official sources say' : 'What district websites say'}>
      <ul className="divide-y divide-slate-100">
        {quotes.map((q) => (
          <li key={q.id} className="py-2 first:pt-0 last:pb-0">
            <p>“{q.quote}”</p>
            {q.note && <Note>Note: {q.note}</Note>}
            <From>
              <a href={q.url} target="_blank" rel="noreferrer" className="focus-ring underline underline-offset-2 hover:text-slate-700">{q.source ?? `${q.district} district website`}</a>
              {q.updated ? `, page updated ${q.updated}` : ''}
              {q.dated ? `, dated ${q.dated}` : ''}
            </From>
          </li>
        ))}
      </ul>
    </Section>
  )
}

const damsOf = (g: Geography, slugs: string[]): Dam[] => slugs.flatMap((s) => g.dams.filter((d) => d.slug === s))
const riversOf = (g: Geography, slugs: string[]) => slugs.flatMap((s) => g.rivers.filter((r) => r.slug === s))

function River({ g, slug, drawing }: { g: Geography; slug: string; drawing?: ReactNode }) {
  const r = g.rivers.find((x) => x.slug === slug)
  if (!r) return <Missing />
  const dams = damsOf(g, r.dams)
  const basin = g.basins.find((b) => b.name === r.basin)
  return (
    <Frame kind="River" name={r.label} drawing={drawing} tabs={[
      { name: 'Overview', body: (
        <>
          <p>The {r.name} belongs to the {basin ? <Go to={{ kind: 'basin', slug: basin.slug }}>{r.basin} basin</Go> : `${r.basin} basin`}, the land whose rain drains into one river system.</p>
          {r.note && <p className="rounded-md bg-amber-50 px-2.5 py-2 text-xs leading-snug text-amber-900">{r.note}</p>}
          <Section title="Districts it runs in or along" source="India-WRIS. Read from the mapped line, which is a map drawing and not a survey.">
            <p>{list(r.districts.map((d) => <Go key={d} to={{ kind: 'district', slug: slugOf(d) }}>{d}</Go>))}</p>
            {r.sub_basin && <Note>Sub-basin: {r.sub_basin}</Note>}
          </Section>
          {/* the names only, in a line or two: years and uses are on the Dams tab */}
          {dams.length > 0 && (
            <Section title="Large dams on this river" source="National Register of Large Dams.">
              <p>{list(dams.slice(0, 6).map((d) => <Go key={d.slug} to={{ kind: 'dam', slug: d.slug }}>{d.name}</Go>))}{dams.length > 6 ? '; more under Dams' : ''}</p>
            </Section>
          )}
          <Quotes quotes={quotesFor(g, r.quotes)} />
          <Note>{r.quotes.length > 0
            ? 'We have not checked any figure for how long the river is, where it starts or how much water it carries. The sentences quoted above are their sources’ own, as written there.'
            : 'We have no description from an official source for this river, and no official figure for how long it is, where it starts or how much water it carries.'}</Note>
        </>
      ) },
      { name: 'Dams', body: dams.length > 0
        ? <DamList dams={dams} title="Large dams on this river" />
        : <Section title="Large dams on this river" source="National Register of Large Dams."><p>The register names no large dam on this river. Most of its records do not say which river a dam is on, so there may be some.</p></Section> },
      { name: 'Sources', body: <Sources items={[['River and basin', g.sources.rivers], ['Dams', g.sources.dams], ['Descriptions', `${g.sources.quotes}. Spelling is as on the page.`]]} /> },
    ]} />
  )
}

function DamView({ g, slug, drawing }: { g: Geography; slug: string; drawing?: ReactNode }) {
  const d = g.dams.find((x) => x.slug === slug)
  if (!d) return <Missing />
  const river = g.rivers.find((r) => r.slug === d.river_slug)
  const siblings = river ? damsOf(g, river.dams) : []
  const quotes = quotesFor(g, d.quotes)
  return (
    <Frame kind="Large dam" name={d.name} drawing={drawing} tabs={[
      { name: 'Overview', body: (
        <>
          <p>
            A dam {d.district ? <>in <Go to={{ kind: 'district', slug: slugOf(d.district) }}>{d.district}</Go> district</> : 'in Jharkhand'}
            {river ? <> on the <Go to={{ kind: 'river', slug: river.slug }}>{river.label}</Go></> : d.river ? <> on the {d.river}</> : null}
            {d.year ? `, completed in ${d.year}` : ''}.
          </p>
          <div>
            <Figures source="National Register of Large Dams. Values as registered." items={[
              { label: 'Completed', value: d.year ? String(d.year) : 'Not stated' },
              { label: 'Height', value: d.height_m == null ? 'Not stated' : `${d.height_m} m` },
              { label: 'Storage', value: d.storage_mcm == null ? 'Not stated' : `${d.storage_mcm} MCM` },
            ]} />
            {d.storage_mcm != null && <Note>Storage is the water it can hold, not today’s level. 1 MCM is one million cubic metres, or 100 crore litres.</Note>}
          </div>
          <Rows>
            <Fact name="Used for" value={d.purpose ? plain(d.purpose) : 'Not stated'} />
            <Fact name="Owner" value={d.owner ? plainOwner(d.owner) : 'Not stated'} />
            <Fact name="Register number" value={d.register_no ?? 'Not stated'} />
          </Rows>
          <See3D to={`/air-scene?lat=${d.lat.toFixed(4)}&lon=${d.lon.toFixed(4)}&km=4`}>See the land around it in 3D</See3D>
          {quotes.length > 0 && <Quotes quotes={quotes} />}
        </>
      ) },
      ...(siblings.length > 1 ? [{ name: 'Same river', body: <DamList dams={siblings} current={d.slug} title={`Large dams on the ${river?.label}`} /> }] : []),
      { name: 'Sources', body: <Sources items={[['Dam', `${g.sources.dams}. The owner is sometimes a short office code.`], ...(quotes.length > 0 ? [['Descriptions', `${g.sources.quotes}. Spelling is as on the page.`] as [string, string]] : [])]} /> },
    ]} />
  )
}

/** The blocks under the official band each is in, the most drawn first. */
export function GroundWater({ blocks, picked, onPick, pickedClass, onPickClass }: {
  blocks: Geography['districts'][number]['ground_water']
  /** the block picked out on the map, and the way to pick one (only where a map stands beside the list) */
  picked?: string | null
  onPick?: (block: string) => void
  /** the same for a whole class, by its heading */
  pickedClass?: string | null
  onPickClass?: (category: string) => void
}) {
  const ordered = byConcern(blocks)
  const widest = Math.max(120, ...ordered.map((b) => b.stage_pct ?? 0))
  const at = (v: number) => `${(v / widest) * 100}%`
  const bands = [...GROUND_WATER_BANDS].reverse().map((band) => ({ ...band, blocks: ordered.filter((b) => b.category === band.category) }))
  const unrated = ordered.filter((b) => !GROUND_WATER_BANDS.some((band) => band.category === b.category))
  const head = (band: (typeof bands)[number]) => (
    <>
      <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: groundWaterColor(band.category) }} />
      {band.category} <span className="font-normal text-slate-500">{band.range}</span>
      <span className="ml-auto font-normal tabular-nums text-slate-500">{`${band.blocks.length} ${band.blocks.length === 1 ? 'block' : 'blocks'}`}</span>
    </>
  )
  return (
    <div className="space-y-4">
      {bands.filter((band) => band.blocks.length > 0).map((band) => (
        <section key={band.category}>
          <h2 className="mb-1 text-xs font-semibold text-slate-900">
            {onPickClass
              ? <button type="button" data-class={band.category} aria-pressed={pickedClass === band.category} onClick={() => onPickClass(band.category)} title="Show these on the map"
                  className={`focus-ring flex w-full items-center gap-1.5 rounded px-1 py-0.5 text-left ${pickedClass === band.category ? 'bg-accent-100' : 'hover:bg-slate-100'}`}>{head(band)}</button>
              : <span className="flex items-center gap-1.5">{head(band)}</span>}
          </h2>
          <ul className="rounded-md bg-slate-50 px-2.5 py-1">
            {band.blocks.map((b) => {
              const cells = (
                <>
                <span className="truncate" title={b.block}>{b.block}</span>
                <span className="relative h-1.5 rounded-full bg-slate-200/70">
                  {b.stage_pct != null && <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: at(b.stage_pct), background: groundWaterColor(b.category) }} />}
                  {/* the 100% line: as much drawn as comes back */}
                  <span className="absolute -top-1 h-3.5 w-px bg-slate-400" style={{ left: at(100) }} />
                </span>
                <span className="text-right font-semibold tabular-nums text-slate-900">{b.stage_pct == null ? '—' : `${b.stage_pct}%`}</span>
                </>
              )
              const grid = 'grid grid-cols-[7.5rem_1fr_3.5rem] items-center gap-2 py-1 text-xs'
              return (
                <li key={b.block}>
                  {onPick
                    ? <button type="button" data-block={b.block} aria-pressed={picked === b.block} onClick={() => onPick(b.block)} title="Show this block on the map"
                        className={`focus-ring w-full rounded text-left ${grid} ${picked === b.block ? 'bg-accent-100 font-semibold' : 'hover:bg-white'}`}>{cells}</button>
                    : <div className={grid}>{cells}</div>}
                </li>
              )
            })}
          </ul>
        </section>
      ))}
      {unrated.length > 0 && <Note>Not assessed: {unrated.map((b) => b.block).join(', ')}.</Note>}
      <div>
        <Note>Line: 100%. Quantity only, not quality.</Note>
        <From>Central Ground Water Board, 2025.</From>
      </div>
    </div>
  )
}

type DistrictFacts = Geography['districts'][number]

/** Two or three sentences that sum a district up from the facts below them. */
function DistrictSummary({ g, d }: { g: Geography; d: DistrictFacts }) {
  const dams = damsOf(g, d.dams)
  const rivers = riversOf(g, d.rivers)
  const worst = byConcern(d.ground_water).filter((b) => b.category === 'Over Exploited' || b.category === 'Critical')
  return (
    <p>
      {rivers.length > 0 ? <>The map shows {list(rivers.map((r) => <Go key={r.slug} to={{ kind: 'river', slug: r.slug }}>{r.label}</Go>))} running in or along {d.name}. </> : <>No major river is mapped through {d.name}. </>}
      {dams.length > 0 ? <>Its large dams in the register include {list(dams.slice(0, 3).map((x) => <Go key={x.slug} to={{ kind: 'dam', slug: x.slug }}>{x.name}</Go>))}. </> : 'The register lists no large dam here. '}
      {worst.length > 0 ? <>Ground water is rated Critical or Over Exploited in {list(worst.map((b) => b.block))}.</> : 'No block here is rated Critical or Over Exploited for ground water.'}
    </p>
  )
}

function DistrictRivers({ g, d }: { g: Geography; d: DistrictFacts }) {
  const rivers = riversOf(g, d.rivers)
  return (
    <Section title="Rivers" source="India-WRIS.">
      {rivers.length ? <Rows>{rivers.map((r) => <Open key={r.slug} to={{ kind: 'river', slug: r.slug }} name={r.label} side={`${r.basin} basin`} />)}</Rows> : <p>No major river is mapped through this district.</p>}
    </Section>
  )
}

export function DistrictProtected({ d }: { d: DistrictFacts }) {
  return (
      <Section title="Protected areas" source="India-WRIS.">
        {d.protected.length ? (
          <Rows>{d.protected.map((x) => (<Fact key={x.name} name={<Go to={{ kind: 'protected', slug: recordSlug(x.name) }}>{x.name}</Go>} value={`${x.category}${x.tiger_reserve ? ', tiger reserve' : ''}${x.year ? `, notified ${x.year}` : ''}${x.notified_km2 ? `, ${x.notified_km2} sq km notified` : ''}`} />))}</Rows>
        ) : <p>None in the list runs in this district.</p>}
      </Section>
  )
}

function DistrictDams({ g, d }: { g: Geography; d: DistrictFacts }) {
  const dams = damsOf(g, d.dams)
  return (
    <>
      {dams.length > 0 ? <DamList dams={dams} title="Large dams" /> : <Section title="Large dams" source="National Register of Large Dams."><p>The register lists no large dam in this district. Smaller dams are not in the register.</p></Section>}
      <Section title="Projects with canals here" source="India-WRIS. A mapped canal does not mean water is flowing in it.">
        {d.canals.length ? <Rows>{d.canals.map((c) => <Fact key={c.project} long={c.kinds.join(', ').length > 28} name={<Go to={{ kind: 'canal', slug: recordSlug(c.project) }}>{c.project.replace(/_/g, ' ')}</Go>} value={<span className="font-normal text-slate-500">{c.kinds.join(', ').toLowerCase()}</span>} />)}</Rows> : <p>No canal of a recorded project is mapped here.</p>}
      </Section>
    </>
  )
}

const districtWaterSources = (g: Geography): [string, string][] => [
  ['Rivers', g.sources.rivers], ['Dams', g.sources.dams], ['Canals', g.sources.canals], ['Protected areas', g.sources.protected],
  ['Ground water', `${g.sources.ground_water}. Bands: Ground Water Resource Estimation Committee (2015), used by CGWB, which also checks them against water-level trends.`],
  ['Descriptions', `${g.sources.quotes}. Spelling is as on the page.`],
]
function DistrictView({ g, slug, drawing }: { g: Geography; slug: string; drawing?: ReactNode }) {
  const d = g.districts.find((x) => x.slug === slug)
  const [profiles, setProfiles] = useState<ProfilesDoc | null>(null)
  useEffect(() => {
    let live = true
    void loadProfiles('/city-packs/jharkhand').then((p) => live && setProfiles(p))
    return () => { live = false }
  }, [])
  if (!d) return <Missing />
  const p = profiles?.districts[d.name]
  const number = (v: number) => v.toLocaleString('en-IN')
  return (
    <Frame kind="District" name={d.name} drawing={drawing} tabs={[
      { name: 'Overview', body: (
        <>
          <DistrictSummary g={g} d={d} />
          {p && <Figures source="Census of India 2011 (today’s population is higher); India State of Forest Report 2023." items={[
            ...(p.population_2011 != null ? [{ label: 'People (2011)', value: number(p.population_2011) }] : []),
            ...(p.st_2011 != null ? [{ label: 'Scheduled Tribe (2011)', value: number(p.st_2011) }] : []),
            ...(p.sc_2011 != null ? [{ label: 'Scheduled Caste (2011)', value: number(p.sc_2011) }] : []),
            ...(p.area_km2 != null ? [{ label: 'Area', value: `${number(p.area_km2)} km²` }] : []),
            ...(p.forest_pct != null ? [{ label: 'Forest cover', value: `${p.forest_pct}%` }] : []),
          ]} />}
          <See3D to={`/air-scene?area=${d.slug}`}>See the district in 3D</See3D>
          <DistrictRivers g={g} d={d} />
          <Quotes quotes={quotesFor(g, d.quotes)} />
          <DistrictProtected d={d} />
        </>
      ) },
      { name: 'Dams & canals', body: <DistrictDams g={g} d={d} /> },
      { name: 'Ground water', body: (
        <>
          <div>
            <ChartHead kicker="Ground water by block">{groundWaterHeading(d.ground_water.map((b) => b.category))}</ChartHead>
            <GroundWaterStrip blocks={g.districts.flatMap((x) => x.ground_water.map((b) => ({ ...b, district: x.name })))} district={d.name} />
          </div>
          <GroundWater blocks={d.ground_water} />
        </>
      ) },
      { name: 'Sources', body: <Sources items={[['People', 'Census of India 2011'], ['Area and forest', 'Survey of India area; forest cover from the India State of Forest Report 2023'], ...districtWaterSources(g)]} /> },
    ]} />
  )
}

function BasinView({ g, slug, drawing }: { g: Geography; slug: string; drawing?: ReactNode }) {
  const b = g.basins.find((x) => x.slug === slug)
  if (!b) return <Missing />
  const dams = damsOf(g, b.dams)
  return (
    <Frame kind="River basin" name={b.name} drawing={drawing} tabs={[
      { name: 'Overview', body: (
        <>
          <p>A basin is all the land whose water drains into one river system. What is shown here is the part of the {b.name} basin that lies in Jharkhand.</p>
          <Section title="Its major rivers in Jharkhand" source="India-WRIS.">
            <Rows>{riversOf(g, b.rivers).map((r) => <Open key={r.slug} to={{ kind: 'river', slug: r.slug }} name={r.label} />)}</Rows>
          </Section>
          {b.sub_basins.length > 0 && <Section title="Sub-basins (smaller parts of it)" source="India-WRIS."><p>{b.sub_basins.join(', ')}</p></Section>}
        </>
      ) },
      { name: 'Dams', body: dams.length > 0 ? <DamList dams={dams} title="Large dams" /> : <Section title="Large dams" source="National Register of Large Dams."><p>The register lists none here.</p></Section> },
      { name: 'Sources', body: <Sources items={[['Rivers and basins', g.sources.rivers], ['Dams', g.sources.dams]]} /> },
    ]} />
  )
}

export function Missing() {
  const { trailing } = useContext(HeaderControls)
  return <div className="flex items-start justify-between gap-3 p-4"><p className="text-[13px] text-slate-600">There is nothing here by that name.</p>{trailing}</div>
}

export function Story({ g, subject, drawing }: { g: Geography; subject: LearnSubject; drawing?: ReactNode }) {
  if (isRecordKind(subject.kind)) return <RecordStory key={`${subject.kind}/${subject.slug}`} kind={subject.kind} slug={subject.slug} />
  const View = subject.kind === 'river' ? River : subject.kind === 'dam' ? DamView : subject.kind === 'district' ? DistrictView : BasinView
  // a new subject starts on its first tab
  return <View key={`${subject.kind}/${subject.slug}`} g={g} slug={subject.slug} drawing={drawing} />
}
