/**
 * The same stories as beside the map ("Learn more"), each at its own address for sharing: /geography/:kind/:slug. Not linked from the
 * site's menu. Data: lib/geography.ts; text: components/geography/content.tsx.
 */
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import SketchMap from '../components/geography/SketchMap'
import { Missing, Story } from '../components/geography/content'
import { loadGeography, search, type Geography } from '../lib/geography'
import type { LearnKind, LearnSubject } from '../lib/learnBus'

// the pages by address are for geography only; the record pages open beside the map
const KINDS: Partial<Record<LearnKind, string>> = { district: 'District', river: 'River', dam: 'Dam', basin: 'Basin' }

function Home({ g }: { g: Geography }) {
  const [text, setText] = useState('')
  const found = search(g, text)
  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Jharkhand’s geography</h1>
        <p className="mt-1 text-sm text-slate-600">Rivers, dams and water by district, each statement with its source. Search a name, or tap a district on the map.</p>
        <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search a district, river or dam" aria-label="Search a district, river or dam"
          className="focus-ring mt-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
        {text.trim() && (
          <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
            {found.length === 0 && <li className="px-3 py-2 text-sm text-slate-500">Nothing by that name here.</li>}
            {found.map((f) => (
              <li key={f.kind + f.slug}><Link to={`/geography/${f.kind}/${f.slug}`} className="focus-ring flex justify-between px-3 py-2 text-sm hover:bg-sky-50"><span>{f.label}</span><span className="text-slate-400">{KINDS[f.kind]}</span></Link></li>
            ))}
          </ul>
        )}
      </div>
      <SketchMap label="Map of Jharkhand's districts and major rivers" />
    </>
  )
}

/** The small drawn map that stands in for the real one on these pages. */
function drawingFor(g: Geography, s: LearnSubject) {
  const marks = (slugs: string[]) => g.dams.filter((d) => slugs.includes(d.slug)).map((d) => ({ lon: d.lon, lat: d.lat, name: d.name, to: `/geography/dam/${d.slug}` }))
  if (s.kind === 'river') {
    const r = g.rivers.find((x) => x.slug === s.slug)
    return r && <SketchMap rivers={[r]} dams={marks(r.dams)} label={`Map showing the ${r.label} river`} />
  }
  if (s.kind === 'dam') {
    const d = g.dams.find((x) => x.slug === s.slug)
    return d && <SketchMap district={d.district} rivers={g.rivers.filter((r) => r.slug === d.river_slug)} dams={marks([d.slug])} label={`Map showing where ${d.name} dam is`} />
  }
  if (s.kind === 'district') {
    const d = g.districts.find((x) => x.slug === s.slug)
    return d && <SketchMap district={d.name} close rivers={g.rivers.filter((r) => d.rivers.includes(r.slug))} dams={marks(d.dams)} label={`Map of ${d.name} district`} />
  }
  const b = g.basins.find((x) => x.slug === s.slug)
  return b && <SketchMap basin={b.name} dams={marks(b.dams)} label={`Map showing the rivers of the ${b.name} basin in Jharkhand`} />
}

export default function GeographyPage() {
  const { kind, slug = '' } = useParams()
  const [g, setG] = useState<Geography | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let live = true
    loadGeography().then((d) => live && setG(d)).catch(() => live && setFailed(true))
    return () => { live = false }
  }, [])
  useEffect(() => {
    window.scrollTo(0, 0)
    const named = g && kind ? [...g.rivers, ...g.dams, ...g.districts, ...g.basins].find((x) => x.slug === slug) : null
    document.title = named ? `${'label' in named ? named.label : named.name} · Jharkhand geography` : 'Jharkhand geography · DISUM by Vayugati'
  }, [g, kind, slug])
  const subject = kind && kind in KINDS ? { kind: kind as LearnKind, slug } : null

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3 text-sm">
          <Link to="/geography" className="focus-ring font-semibold text-slate-900">Jharkhand geography</Link>
          <Link to="/disum?state=jharkhand" className="focus-ring text-accent-600">Open the map</Link>
        </div>
      </header>
      <main className="mx-auto max-w-2xl space-y-3 px-4 py-4">
        {failed && <p className="text-sm text-slate-600">The pages could not be loaded just now.</p>}
        {!g && !failed && <p className="text-sm text-slate-500">Loading…</p>}
        {g && (subject ? <div className="overflow-clip rounded-lg border border-slate-200 bg-white"><Story g={g} subject={subject} drawing={drawingFor(g, subject)} /></div> : kind ? <Missing /> : <Home g={g} />)}
      </main>
    </div>
  )
}
