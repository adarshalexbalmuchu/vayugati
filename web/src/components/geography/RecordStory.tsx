/**
 * The page of a protected area, canal project, mine or plant, beside the map: the same published fields as its card on the map, the
 * others of its kind in the same district and in the state, and what the map layer does and does not cover.
 */
import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { CONTEXT_LAYER_DEFS } from '../../lib/contextLayers'
import { loadGeography, type Geography } from '../../lib/geography'
import { RECORD_KINDS, loadRecords, recordItems, withListedDistricts, type RecordItem, type RecordKind } from '../../lib/records'
import { districtAt } from '../map/context/geo'
import { popupNode } from '../map/context/popups'
import { Go, HeaderControls, Rows } from './content'

const BASE = '/city-packs/jharkhand'

function List({ kind, items }: { kind: RecordKind; items: RecordItem[] }) {
  return (
    <Rows>
      {items.map((x) => (
        <li key={x.slug} className="flex items-baseline justify-between gap-3 px-2.5 py-1.5">
          <Go to={{ kind, slug: x.slug }}>{x.name}</Go>
          <span className="shrink-0 text-[11px] text-slate-500">{x.districts.length > 2 ? `${x.districts[0]} and others` : x.districts.join(', ')}</span>
        </li>
      ))}
    </Rows>
  )
}

/** The card's own rows, note and source, drawn once (the card is built in plain DOM). */
function Published({ kind, item }: { kind: RecordKind; item: RecordItem }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const host = box.current
    if (!host) return
    const props = (item.features[0].properties ?? {}) as Record<string, unknown>
    const node = popupNode(props, RECORD_KINDS[kind].layerId, item.districts[0] ?? null, null, 'card')
    // the page has its own heading controls, and is itself the fuller view
    node.querySelectorAll('[data-info-close], [data-learn]').forEach((n) => n.remove())
    node.classList.remove('max-w-[250px]')
    host.replaceChildren(node)
  }, [kind, item])
  return <div ref={box} data-record-published />
}

export default function RecordStory({ kind, slug }: { kind: RecordKind; slug: string }) {
  const info = RECORD_KINDS[kind]
  const controls = useContext(HeaderControls)
  const [data, setData] = useState<Awaited<ReturnType<typeof loadRecords>> | null>(null)
  const [failed, setFailed] = useState(false)
  const [geography, setGeography] = useState<Geography | null>(null)
  useEffect(() => {
    let live = true
    loadGeography(BASE).then((g) => { if (live) setGeography(g) }).catch(() => {})
    return () => { live = false }
  }, [])
  useEffect(() => {
    let live = true
    setData(null)
    loadRecords(BASE, kind).then((d) => { if (live) setData(d) }).catch(() => { if (live) setFailed(true) })
    return () => { live = false }
  }, [kind])
  const items = useMemo(() => (data ? withListedDistricts(kind, recordItems(kind, data.file, (x, y) => districtAt(data.districts, x, y)), geography) : []), [kind, data, geography])
  const item = items.find((x) => x.slug === slug)
  const note = CONTEXT_LAYER_DEFS.find((d) => d.key === info.layer)?.note
  const near = item ? items.filter((x) => x.slug !== slug && x.districts.some((d) => item.districts.includes(d))) : []
  const heading = 'mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-slate-500'

  return (
    <div data-record-story={kind} className="text-[13px] text-slate-700">
      <header className="flex items-start gap-2 border-b border-slate-200 p-4">
        {controls.leading}
        <div className="min-w-0 flex-1">
          <p className={heading}>{info.one}</p>
          <h1 className="text-xl font-bold leading-tight text-slate-900">{item?.name ?? (data ? 'Not found' : failed ? 'Could not be loaded' : 'Loading…')}</h1>
          {item && item.districts.length > 0 && (
            <p className="mt-1 text-xs text-slate-600">
              In {item.districts.map((d, i) => (
                <span key={d}>{i === 0 ? '' : i === item.districts.length - 1 ? ' and ' : ', '}<Go to={{ kind: 'district', slug: d.toLowerCase().replace(/[^a-z0-9]+/g, '-') }}>{d}</Go></span>
              ))}
            </p>
          )}
        </div>
        {controls.trailing}
      </header>
      {item && (
        <div className="space-y-4 p-4">
          {kind === 'canal' ? (
            <section>
              <h2 className={heading}>Its canals on the map</h2>
              <Rows>
                {item.features.filter((f) => f.properties?.name).map((f, i) => (
                  <li key={i} className="flex items-baseline justify-between gap-3 px-2.5 py-1.5">
                    <span>{String(f.properties?.name)}</span>
                    <span className="shrink-0 text-[11px] text-slate-500">{String(f.properties?.kind ?? '').toLowerCase()}</span>
                  </li>
                ))}
              </Rows>
              <p className="mt-1.5 text-[10px] leading-snug text-slate-500">India-WRIS (Central Water Commission), water-resource project canals. A mapped canal does not mean water is flowing in it.</p>
            </section>
          ) : <Published kind={kind} item={item} />}

          {near.length > 0 && (
            <section>
              <h2 className={heading}>Others in {item.districts.length === 1 ? item.districts[0] : 'these districts'}</h2>
              <List kind={kind} items={near} />
            </section>
          )}
          <details>
            <summary className="focus-ring cursor-pointer text-xs font-semibold text-accent-600">All {info.many.toLowerCase()} on the map</summary>
            <div className="mt-2"><List kind={kind} items={items} /></div>
          </details>
          {note && (
            <section>
              <h2 className={heading}>What this map layer covers</h2>
              <p className="text-xs leading-snug">{note}</p>
            </section>
          )}
        </div>
      )}
    </div>
  )
}
