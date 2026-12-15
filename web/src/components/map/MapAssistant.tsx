import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowUp, X } from 'lucide-react'
import { answerMarks, type AnswerItem } from '../../lib/answerMarks'
import { GROUPS_SOURCE, groupAnswer, type GroupAnswer } from '../../lib/communities'
import { askAssistant, type AssistantAction, type AssistantTurn, type MapStateForAssistant } from '../../lib/jhAssistant'
import { storedLang, toHindi } from '../../lib/i18n/translate'
import { DISTRICTS_HI } from '../../lib/i18n/hi'
import { factsFor, fieldSource, FIELD_DEFS, rankDistricts, stateOverview, type FactRow, type FactField, type OverviewRow, type ProfilesDoc, type RankRow } from '../../lib/jhFacts'

/** What the assistant's actions do on the map; supplied by CityContextLayers. */
export interface AssistantHandlers {
  setLayers: (patch: Record<string, boolean>) => void
  goDistrict: (name: string | null) => void
  goPlace: (lng: number, lat: number, name: string, zoom?: number) => void
  /** fly to a site and open its details card (the layer is switched on by the same answer) */
  openCard?: (lng: number, lat: number) => void
  /** What is on screen now, sent with every message so "I can't see it" and "this" make sense. */
  getState: () => MapStateForAssistant
  /** Tell the map whether answers are being shown in the side panel (it folds the layers away). */
  onResults: (has: boolean) => void
  /** Shade and name the districts, and label the places, an answer is about (null removes the marks). */
  markDistricts: (marks: { name: string; rank: number | null }[] | null, places?: { name: string; lng: number; lat: number }[]) => void
  /** Make one marked district stand out. */
  hoverDistrict: (name: string | null) => void
  zoom: (direction: 'in' | 'out') => void
  /** Trace the water at a point (fly there first); with no point, the next click on the map is traced. */
  followWater: (lng: number | null, lat: number | null) => void
  /** Change how layers are drawn (opacity, order); returns a sentence per change made. */
  styleLayers: (items: Extract<AssistantAction, { type: 'style_layers' }>['items'], reset: boolean) => string[]
  /** On a phone: let go of the full-height chat so the map the answer changes can be seen. */
  revealMap?: () => void
  /** On a phone: the chat opens at half height; this gives it the whole height. */
  growChat?: () => void
}


type Card =
  | { kind: 'facts'; district: string; rows: FactRow[] }
  | { kind: 'rank'; field: FactField; order: 'desc' | 'asc'; rows: RankRow[] }
  | { kind: 'overview'; rows: OverviewRow[] }
  | ({ kind: 'groups' } & GroupAnswer)
  | { kind: 'note'; text: string }
  | { kind: 'done'; text: string }

interface Msg {
  role: 'user' | 'assistant'
  text: string
  cards?: Card[]
  /** Data cards were shown in the left card's answers section. */
  moved?: boolean
}

/** The assistant's face, in the platform's blue: a map pin with two eyes and a smile cut out of it, and a small spark. Not a speech bubble. */
function AskMascot({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path d="M23 43c-1.2 0-12-10.2-12-20.2C11 15.5 16.4 10 23 10s12 5.5 12 12.8C35 32.8 24.2 43 23 43z" className="fill-accent-500" />
      <circle cx="19.2" cy="22" r="2" fill="#FBF6EE" />
      <circle cx="26.8" cy="22" r="2" fill="#FBF6EE" />
      <path d="M18.8 26.6c2.2 2.3 5.2 2.3 8.4 0" fill="none" stroke="#FBF6EE" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M38 5 39.3 8.5 42.8 9.8 39.3 11.1 38 14.6 36.7 11.1 33.2 9.8 36.7 8.5z" className="fill-accent-500" />
    </svg>
  )
}

const changesMap = (actions: AssistantAction[]) => actions.some((a) => ['go_to', 'set_layers', 'rank', 'follow_water', 'style_layers', 'zoom'].includes(a.type))

const SUGGESTIONS = [
  'Where does the water from Bokaro go?',
  'Show coal mines and rivers in Hazaribagh',
  'Which district has the most forest?',
  'Tell me about Ranchi',
  'Likely pollution sources around Bokaro',
  'Where is ground water most over-used?',
  'Take me to Jhumri Tilaiya',
]

const label = (key: string, layers: { key: string; label: string }[]) => layers.find((l) => l.key === key)?.label ?? key

/** The short lines that say what the map was just made to do, in the language chosen (the layer and district names come from the Hindi lists). */
const hindi = () => storedLang() === 'hi'
const inHindi = (t: string) => (hindi() ? toHindi(t) ?? t : t)
const districtHindi = (n: string) => (hindi() ? DISTRICTS_HI[n] ?? n : n)


export default function MapAssistant({
  container,
  slot,
  docked = false,
  launcher = true,
  phone = false,
  resultsSlot,
  open,
  onOpenChange,
  layers,
  profiles,
  handlers,
}: {
  /** The map container: the launcher button lives here. */
  container: HTMLElement
  /** The dock's chat slot: the chat panel renders here while open. */
  slot: HTMLElement | null
  /** The chat fills a side column (full height) instead of a floating card. */
  docked?: boolean
  /** Whether a button on the map opens the chat; the desktop and phone layouts have their own in the header or the bar. */
  launcher?: boolean
  /** The phone layout: one panel over the map, even when the phone is held sideways (and so is 768 px or more wide). */
  phone?: boolean
  /** The left card's answers section; on wide screens the data cards render here instead of in the chat. */
  resultsSlot: HTMLElement | null
  open: boolean
  onOpenChange: (open: boolean) => void
  layers: { key: string; label: string; note?: string }[]
  profiles: ProfilesDoc | null
  handlers: AssistantHandlers
}) {
  // the panel's own words follow the language choice (the model's replies and the data cards are left as they are)
  const say = (t: string) => (storedLang() === 'hi' ? toHindi(t) ?? t : t)
  const [msgs, setMsgs] = useState<Msg[]>([])
  // an empty chat opens at half height, with the map in view; a conversation that is come back to opens fully
  useEffect(() => {
    if (!open || !phone || msgs.length === 0) return
    const t = window.setTimeout(() => handlers.growChat?.(), 80) // after the panel has taken its first height
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  // three examples to start from (about the open district when there is one); the rest on request
  const [more, setMore] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  // Answers (rankings, facts, overview) go to the left card on wide screens; the chat keeps the conversation.
  const [results, setResults] = useState<{ q: string; cards: Card[] }[]>([])
  const here = open ? handlers.getState().district : null
  const first = here ? [`Tell me about ${here}`, `Show coal mines and rivers in ${here}`, `Where does the water from ${here} go?`] : SUGGESTIONS.slice(0, 3)
  const examples = more ? [...first, ...SUGGESTIONS.filter((x) => !first.includes(x))] : first
  const wide = !phone && typeof window !== 'undefined' && window.innerWidth >= 768
  const sideResults = wide && resultsSlot != null
  // Show or hide the Answers section and fold the layers away, directly on the card's DOM, so it does not depend on
  // a reference held in another component.
  useEffect(() => {
    const has = sideResults && results.length > 0
    handlers.onResults(has)
    const wrap = resultsSlot?.closest('details') as HTMLDetailsElement | null
    const layersEl = wrap?.parentElement?.querySelector('details[data-layers]') as HTMLDetailsElement | null | undefined
    if (!wrap) return
    wrap.style.display = has ? '' : 'none'
    if (has) {
      wrap.open = true
      if (layersEl) layersEl.open = false
    } else if (layersEl) layersEl.open = true
  }, [results.length, sideResults, resultsSlot])
  const endRef = useRef<HTMLDivElement>(null)
  const answerRef = useRef<HTMLDivElement>(null)
  // A new answer is read from its top (its cards can be taller than the panel); the question being asked, "Thinking" and a
  // reopened panel go to the end. The panel may still be settling its height when it opens, so the end is tried again.
  useEffect(() => {
    const last = msgs[msgs.length - 1]
    if (!last && !busy) return // an empty chat is read from its top: the words on what to ask, then the examples
    if (last?.role === 'assistant' && !busy && answerRef.current) answerRef.current.scrollIntoView({ block: 'start' })
    else endRef.current?.scrollIntoView({ block: 'end' })
  }, [msgs, busy])
  useEffect(() => {
    if (!open || msgs.length === 0) return
    const again = () => endRef.current?.scrollIntoView({ block: 'end' })
    const timers = [window.setTimeout(again, 60), window.setTimeout(again, 350)]
    return () => timers.forEach((t) => window.clearTimeout(t))
    // only when the chat is opened: new messages are scrolled by the effect above
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  /** Carry out the actions in order and describe each result with data from the checked profiles. */
  async function execute(actions: AssistantAction[]): Promise<Card[]> {
    const cards: Card[] = []
    const seen: AnswerItem[] = []
    // a map that is still loading, or whose background failed, can refuse a change; the answer is told all the same
    let missed = false
    const onMap = (change: () => void): boolean => {
      try {
        change()
        return true
      } catch (err) {
        console.warn('[assistant] the map could not do this', err)
        missed = true
        return false
      }
    }
    let wasOpen: string | null = null
    onMap(() => { wasOpen = handlers.getState().district })
    // an answer that changes the map must not stay hidden under a full-height chat (done first, so the view is framed for the smaller panel)
    if (changesMap(actions)) onMap(() => handlers.revealMap?.())
    for (const a of actions) {
      if (a.type === 'go_to') {
        const { name, lng, lat } = a
        if (a.kind === 'state') { if (onMap(() => handlers.goDistrict(null))) cards.push({ kind: 'done', text: hindi() ? 'पूरा झारखंड दिखा रहा हूँ' : 'Showing the whole of Jharkhand' }) }
        else if (a.kind === 'district' && name) { seen.push({ type: 'open', district: name }); if (onMap(() => handlers.goDistrict(name))) cards.push({ kind: 'done', text: hindi() ? `${districtHindi(name)} ज़िला दिखा रहा हूँ` : `Showing ${name} district` }) }
        else if (a.kind === 'place' && name && lng != null && lat != null && a.card && handlers.openCard) {
          // a named site: its layer is switched on first (set_layers below the map answer is not needed), then its card opens as a click would open it
          seen.push({ type: 'place', name, lng, lat })
          onMap(() => handlers.setLayers({ [a.card as string]: true }))
          if (onMap(() => handlers.openCard?.(lng, lat))) cards.push({ kind: 'done', text: hindi() ? `${name} का ब्योरा खोल रहा हूँ` : `Opening the details of ${name}` })
        }
        else if (a.kind === 'place' && name && lng != null && lat != null) { seen.push({ type: 'place', name, lng, lat }); if (onMap(() => handlers.goPlace(lng, lat, name))) cards.push({ kind: 'done', text: hindi() ? `${name} पर जा रहा हूँ` : `Flying to ${name}` }) }
      } else if (a.type === 'set_layers') {
        const patch: Record<string, boolean> = {}
        if (a.only) for (const l of layers) patch[l.key] = false
        for (const k of a.off) patch[k] = false
        for (const k of a.on) patch[k] = true
        if (!onMap(() => handlers.setLayers(patch))) continue
        if (a.on.length) cards.push({ kind: 'done', text: `${hindi() ? 'चालू किया' : 'Switched on'}: ${a.on.map((k) => inHindi(label(k, layers))).join(', ')}` })
        if (a.off.length) cards.push({ kind: 'done', text: `${hindi() ? 'बंद किया' : 'Switched off'}: ${a.off.map((k) => inHindi(label(k, layers))).join(', ')}` })
        if (a.only) cards.push({ kind: 'done', text: hindi() ? 'बाक़ी सभी परतें बंद हैं' : 'All other layers are off' })
      } else if (a.type === 'facts') {
        const rows = profiles ? factsFor(profiles, a.district, a.fields) : null
        cards.push(rows ? { kind: 'facts', district: a.district, rows } : { kind: 'note', text: 'The district data has not loaded yet. Please try again.' })
        if (rows) seen.push({ type: 'facts', district: a.district })
      } else if (a.type === 'communities') {
        const answer = profiles ? groupAnswer(profiles, a) : 'The district data has not loaded yet. Please try again.'
        if (typeof answer === 'string') cards.push({ kind: 'note', text: answer })
        else {
          for (const g of answer) cards.push({ kind: 'groups', ...g })
          if (a.district) seen.push({ type: 'facts', district: a.district })
        }
      } else if (a.type === 'rank') {
        const rows = profiles ? rankDistricts(profiles, a.field, a.order, a.limit) : []
        cards.push(rows.length ? { kind: 'rank', field: a.field, order: a.order, rows } : { kind: 'note', text: 'No data to rank for that.' })
        if (rows.length) seen.push({ type: 'rank', districts: rows.map((r) => r.district), opened: a.open_top === true })
        if (a.open_top && rows.length && onMap(() => handlers.goDistrict(rows[0].district))) cards.push({ kind: 'done', text: `Showing ${rows[0].district} district` })
      } else if (a.type === 'follow_water') {
        if (!onMap(() => handlers.followWater(a.lng ?? null, a.lat ?? null))) continue
        seen.push({ type: 'moved' })
        cards.push({
          kind: 'done',
          text: a.lng != null
            ? `Tracing the water from ${a.place ?? 'that point'}${a.river_name ? `, on the ${a.river_name}` : ''}: the answer is on the map`
            : (hindi() ? 'पानी का रास्ता देखने के लिए नक्शे पर एक जगह छुएँ' : 'Tap a point on the map to follow its water'),
        })
      } else if (a.type === 'style_layers') {
        onMap(() => { for (const text of handlers.styleLayers(a.items ?? [], a.reset === true)) cards.push({ kind: 'done', text }) })
      } else if (a.type === 'zoom') {
        if (!onMap(() => handlers.zoom(a.direction))) continue
        cards.push({ kind: 'done', text: hindi() ? (a.direction === 'in' ? 'नक्शा बड़ा किया' : 'नक्शा छोटा किया') : `Zoomed ${a.direction}` })
      } else if (a.type === 'overview') {
        seen.push({ type: 'moved' })
        cards.push(profiles ? { kind: 'overview', rows: stateOverview(profiles) } : { kind: 'note', text: 'The district data has not loaded yet. Please try again.' })
      } else if (a.type === 'unsupported') {
        cards.push({ kind: 'note', text: a.reason })
      }
    }
    // one mark-up for the whole answer; an answer that names nowhere leaves the last marks as they are
    if (seen.length) {
      const marks = answerMarks(seen, wasOpen)
      onMap(() => handlers.markDistricts(marks.districts.length ? marks.districts : null, marks.places))
    }
    if (missed) cards.push({ kind: 'note', text: hindi() ? 'नक्शा अभी यह सब नहीं दिखा सका।' : 'The map could not show all of this just now.' })
    return cards
  }

  async function send(q: string) {
    const question = q.trim()
    if (!question || busy) return
    setText('')
    const history: AssistantTurn[] = msgs.map((m) => ({ role: m.role, text: m.text }))
    setMsgs((m) => [...m, { role: 'user', text: question }])
    setBusy(true)
    const r = await askAssistant(question, history, layers, handlers.getState())
    setBusy(false)
    if (!r.ok) {
      setText((now) => now || question) // keep what was typed, so a dropped connection costs one tap and not a retype
      setMsgs((m) => [...m, { role: 'assistant', text: r.reason }])
      return
    }
    let cards: Card[]
    try {
      cards = await execute(r.data.actions)
    } catch (err) {
      console.warn('[assistant] the answer could not be carried out', err)
      cards = [{ kind: 'note', text: hindi() ? 'इस उत्तर को दिखाते समय कुछ गड़बड़ हुई। कृपया फिर पूछें।' : 'Something went wrong while showing this answer. Please ask again.' }]
    }
    // The model's wording carries no figures (enforced server-side); every number is in the cards below.
    const onlyNotes = r.data.actions.every((a) => a.type === 'unsupported')
    // an answer that is there to be read gets the room; one that changed the map has already stepped down (execute)
    if (!changesMap(r.data.actions) && cards.some((c) => c.kind === 'facts' || c.kind === 'overview' || c.kind === 'groups')) handlers.growChat?.()
    const isData = (c: Card) => c.kind === 'facts' || c.kind === 'rank' || c.kind === 'overview' || c.kind === 'groups'
    const dataCards = sideResults ? cards.filter(isData) : []
    if (dataCards.length) setResults((rs) => [{ q: question, cards: dataCards }, ...rs].slice(0, 8))
    setMsgs((m) => [...m, { role: 'assistant', text: onlyNotes ? '' : r.data.reply, cards: sideResults ? cards.filter((c) => !isData(c)) : cards, moved: dataCards.length > 0 }])
  }

  const panel = (
    <div data-no-translate className={docked ? 'flex h-full flex-col' : 'flex h-[min(34rem,calc(100svh-15rem))] min-h-0 shrink flex-col md:h-[min(34rem,calc(100svh-14rem))]'}>
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-3 py-2">
        <div>
          {!phone && <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">Vayu Gati</p>}
          <p className="text-base font-bold leading-none text-slate-900">{say('Map assistant')}</p>
        </div>
        <div className="flex items-center gap-1">
          {msgs.length > 0 && !busy && (
            <button type="button" onClick={() => setMsgs([])} className="focus-ring rounded-md px-2 py-2 text-sm font-medium text-accent-700 hover:underline">
              {say('Start again')}
            </button>
          )}
          <button type="button" onClick={() => onOpenChange(false)} aria-label="Close" className="focus-ring rounded-md p-1 text-slate-500 hover:bg-slate-50">
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div className="min-h-[7rem] flex-1 space-y-2.5 overflow-y-auto px-3 py-3">
        {msgs.length === 0 && (
          <div className="flex flex-col gap-2">
            {/* a phone's short panel: the examples to press come first, the words about them under them */}
            <p className={`text-slate-600 ${phone ? 'order-last' : ''}`}>
              {say('Ask for a place, a district, a comparison, or tell me what to show. Every figure comes from checked data and names its source. I do not have air-quality readings.')}
            </p>
            <div className="flex flex-col border-t border-slate-200">
              {examples.map((s) => (
                <button key={s} type="button" onClick={() => send(s)} data-example
                  className="focus-ring flex min-h-11 items-center border-b border-slate-200 text-left text-sm font-medium text-slate-800 hover:bg-slate-50">

                  {say(s)}
                </button>
              ))}
              {!more && (
                <button type="button" onClick={() => setMore(true)} className="focus-ring min-h-11 self-start text-sm font-semibold text-accent-700 hover:underline">
                  {say('More examples')}
                </button>
              )}
            </div>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} ref={i === msgs.length - 1 && m.role === 'assistant' ? answerRef : undefined} className={m.role === 'user' ? 'flex justify-end' : ''}>
            {m.role === 'user' ? (
              <p className="max-w-[85%] rounded-lg bg-accent-500 px-3 py-1.5 text-white">{m.text}</p>
            ) : (
              <div className="space-y-2">
                {m.text && <p className="text-slate-900">{m.text}</p>}
                {m.cards?.map((c, j) => <ResultCard key={j} card={c} onMap={handlers} />)}
                {m.moved && <p className="text-[11px] text-slate-400">Shown under Details.</p>}
              </div>
            )}
          </div>
        ))}
        {busy && <p className="text-slate-600">{say('Thinking…')}</p>}
        <div ref={endRef} />
      </div>
      <form
        className="flex items-center gap-2 border-t border-slate-200 px-3 py-2"
        onSubmit={(e) => { e.preventDefault(); void send(text) }}
      >
        <input
          onFocus={() => handlers.growChat?.()} // the keyboard takes half the screen: the chat needs the rest
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={400}
          placeholder={say('Ask about Jharkhand…')}
          aria-label="Ask the Jharkhand map"
          className="focus-ring min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 placeholder:text-slate-500"
        />
        <button type="submit" disabled={busy || !text.trim()} aria-label="Send"
          className="focus-ring flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-500 text-white disabled:opacity-40">
          <ArrowUp className="h-4 w-4" />
        </button>
      </form>
    </div>
  )

  const resultsPanel = (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-[11px] text-slate-400">{results.length} {results.length === 1 ? 'answer' : 'answers'}, newest first</p>
        <button type="button" onClick={() => { setResults([]); handlers.markDistricts(null) }}
          className="focus-ring rounded-md border border-slate-300 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50">Clear</button>
      </div>
      {results.map((r, i) => (
        <div key={i} className="space-y-1.5">
          <p className="text-[11px] font-semibold text-slate-600">“{r.q}”</p>
          {r.cards.map((c, j) => <ResultCard key={j} card={c} onMap={handlers} />)}
        </div>
      ))}
    </div>
  )

  return (
    <>
      {sideResults && results.length > 0 && resultsSlot && createPortal(resultsPanel, resultsSlot)}
      {open && slot && createPortal(panel, slot)}
      {!open && launcher && createPortal(
        <button type="button" onClick={() => onOpenChange(true)} data-ask-launcher title="Ask the map" aria-label="Ask the map: ask about a place or a district, or tell the map what to show"
          className="focus-ring group absolute bottom-[calc(var(--src-bar-h,0px)+4rem)] left-3 z-20 flex h-10 w-10 items-center justify-center rounded-full border border-ink-700/25 bg-white/90 shadow-[0_1px_3px_rgba(66,43,27,0.14)] backdrop-blur-sm transition hover:border-accent-500 hover:bg-white md:bottom-[calc(var(--src-bar-h,0px)+0.625rem)] md:left-auto md:right-[0.625rem] md:[.has-compass_&]:bottom-[calc(var(--src-bar-h,0px)+3.625rem)]">
          <AskMascot className="h-8 w-8" />
        </button>,
        container,
      )}
    </>
  )
}

function ResultCard({ card, onMap }: { card: Card; onMap: Pick<AssistantHandlers, 'goDistrict' | 'markDistricts' | 'hoverDistrict'> }) {
  if (card.kind === 'done') {
    return <p className="flex items-start gap-1.5 text-slate-600"><span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600" />{card.text}</p>
  }
  if (card.kind === 'note') {
    return <p className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-slate-600">{card.text}</p>
  }
  if (card.kind === 'overview') {
    return (
      <div className="rounded-lg border border-slate-200 bg-white">
        <p className="border-b border-slate-200 px-2.5 py-1.5 text-sm font-bold leading-none text-slate-900">Jharkhand at a glance</p>
        <dl className="divide-y divide-slate-100">
          {card.rows.map((r) => (
            <div key={r.label} className="px-2.5 py-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-slate-500">{r.label}</dt>
                <dd className="text-right font-semibold tabular-nums text-slate-900">{r.value}</dd>
              </div>
              <p className="text-[10px] leading-snug text-slate-400">{r.source}</p>
            </div>
          ))}
        </dl>
      </div>
    )
  }
  if (card.kind === 'groups') {
    const top = Math.max(...card.rows.map((r) => r.value), 1)
    return (
      <div className="rounded-lg border border-slate-200 bg-white">
        <p className="border-b border-slate-200 px-2.5 py-1.5 text-sm font-bold leading-tight text-slate-900">{card.title}</p>
        <ul className="space-y-1.5 px-2.5 py-2">
          {card.rows.map((r) => (
            <li key={r.label}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-slate-600">{r.label}</span>
                <span className="font-semibold tabular-nums text-slate-900">{r.value.toLocaleString('en-IN')}</span>
              </div>
              <div className="h-1.5 bg-slate-100"><div className="h-1.5 bg-accent-500" style={{ width: `${(r.value / top) * 100}%` }} /></div>
            </li>
          ))}
        </ul>
        {card.note && <p className="px-2.5 pb-1.5 text-[10px] leading-snug text-slate-500">{card.note}</p>}
        <p className="px-2.5 pb-2 text-[10px] leading-snug text-slate-400">{GROUPS_SOURCE}</p>
      </div>
    )
  }
  if (card.kind === 'facts') {
    return (
      <div className="rounded-lg border border-slate-200 bg-white">
        <button
          type="button"
          title={`Open ${card.district} district on the map`}
          className="focus-ring block w-full border-b border-slate-200 px-2.5 py-1.5 text-left text-sm font-bold leading-none text-slate-900 hover:bg-accent-50"
          onClick={() => onMap.goDistrict(card.district)}
          onMouseEnter={() => onMap.hoverDistrict(card.district)}
          onMouseLeave={() => onMap.hoverDistrict(null)}
        >
          {card.district}
        </button>
        <dl className="divide-y divide-slate-100">
          {card.rows.map((r) => (
            <div key={r.field} className="px-2.5 py-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-slate-500">{r.label}</dt>
                <dd className={`font-semibold tabular-nums ${r.value === 'NA' ? 'text-slate-300' : 'text-slate-900'}`}>{r.value}</dd>
              </div>
              <p className="text-[10px] leading-snug text-slate-400">{r.source}</p>
              {r.note && <p className="text-[10px] leading-snug text-slate-500">{r.note}</p>}
            </div>
          ))}
        </dl>
      </div>
    )
  }
  const max = Math.max(...card.rows.map((r) => r.value), 1)
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-2">
      <p className="mb-1.5 text-slate-500">
        {FIELD_DEFS[card.field].label}, {card.order === 'desc' ? 'highest first' : 'lowest first'}
      </p>
      <ol className="space-y-0.5">
        {card.rows.map((r, i) => (
          <li key={r.district}>
            <button
              type="button"
              title={`Open ${r.district} district on the map`}
              className="focus-ring block w-full rounded-md px-1 py-0.5 text-left hover:bg-accent-50"
              onClick={() => onMap.goDistrict(r.district)}
              onMouseEnter={() => onMap.hoverDistrict(r.district)}
              onMouseLeave={() => onMap.hoverDistrict(null)}
              onFocus={() => onMap.hoverDistrict(r.district)}
              onBlur={() => onMap.hoverDistrict(null)}
            >
              <span className="flex items-baseline justify-between gap-2">
                <span className="text-slate-900">{i + 1}. {r.district}{r.areaDiffers ? ' *' : ''}</span>
                <span className="font-semibold tabular-nums text-slate-900">{r.text}</span>
              </span>
              <span className="mt-0.5 block h-1.5 rounded-full bg-slate-100"><span className="block h-1.5 rounded-full bg-accent-500" style={{ width: `${Math.max(3, (r.value / max) * 100)}%` }} /></span>
            </button>
          </li>
        ))}
      </ol>
      <button
        type="button"
        className="focus-ring mt-1.5 rounded px-1 text-[11px] font-medium text-accent-600 hover:underline"
        onClick={() => onMap.markDistricts(card.rows.map((r, i) => ({ name: r.district, rank: i + 1 })))}
      >
        Show these on the map
      </button>
      {card.rows.some((r) => r.areaDiffers) && (
        <p className="mt-1 text-[10px] leading-snug text-slate-500">* The forest report measured this share on its own area for the district, which differs from the area the district website gives.</p>
      )}
      <p className="mt-1.5 text-[10px] leading-snug text-slate-400">{fieldSource(card.field)}</p>
    </div>
  )
}
