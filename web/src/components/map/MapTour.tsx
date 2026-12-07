import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { layoutMode } from '../../lib/layoutFlag'

/**
 * The guided look around the map. It opens by itself the first time someone visits (never again after that), and again whenever the
 * "Guide" button is pressed (the browser event `vg:tour`). One spotlight glides from part to part of the screen, a card writes its
 * sentence beside it, and a pointer shows where to look. Nothing here clicks anything for the visitor, and nothing is sent anywhere:
 * the only thing kept is a note in the browser that the tour has been seen.
 *
 * Steps point at the real controls by their attributes; a step whose control is not on screen (the assistant, when it is switched off)
 * is left out. Wide screens and phones have their own steps; the in-between layout has no tour.
 */
const SEEN_KEY = 'vg.tour.v1'
export const TOUR_EVENT = 'vg:tour'

type Box = { x: number; y: number; w: number; h: number }
type Step = { id: string; title: string; text: string; find: () => Box | null; tap?: boolean }

const visible = (e: Element | null): e is HTMLElement => {
  if (!(e instanceof HTMLElement)) return false
  const r = e.getBoundingClientRect()
  return r.width > 4 && r.height > 4 && r.bottom > 0 && r.right > 0 && r.top < window.innerHeight && r.left < window.innerWidth
}
const q = (selector: string) => {
  const e = document.querySelector(selector)
  return visible(e) ? e : null
}
const buttonNamed = (text: string) => [...document.querySelectorAll('button')].find((b) => visible(b) && b.textContent?.trim() === text) ?? null
const union = (els: (Element | null)[], pad = 6): Box | null => {
  const rs = els.filter(visible).map((e) => e.getBoundingClientRect())
  if (!rs.length) return null
  const x0 = Math.min(...rs.map((r) => r.left)) - pad
  const y0 = Math.min(...rs.map((r) => r.top)) - pad
  const x1 = Math.max(...rs.map((r) => r.right)) + pad
  const y1 = Math.max(...rs.map((r) => r.bottom)) + pad
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}
const mapBox = (): Box | null => {
  const m = q('canvas[aria-label="Map"]')
  if (!m) return null
  const r = m.getBoundingClientRect()
  return { x: r.left + r.width * 0.14, y: r.top + r.height * 0.14, w: r.width * 0.72, h: r.height * 0.62 }
}

const WIDE: Step[] = [
  { id: 'area', title: 'Area', text: 'Select a district, or draw a circle, box or free shape.', find: () => union([q('select[aria-label^="Show one district"]'), q('[data-draw="free"]')], 8) },
  {
    id: 'layers', title: 'Layers', text: 'Switch water, forest, mining, town and other layers on or off. Each one states its source.',
    find: () => {
      const side = q('aside[aria-label="Area and layers"]')
      const first = buttonNamed('Defaults')
      if (!side || !first) return null
      const s = side.getBoundingClientRect()
      const top = first.getBoundingClientRect().top - 52
      return { x: s.left + 4, y: top, w: s.width - 8, h: s.bottom - top - 4 }
    },
  },
  { id: 'map', title: 'Details', text: 'Click a district, town, mine or river to open its details.', find: mapBox },
  { id: 'view', title: 'Views', text: 'Use a flat map, a tilted view or a 3D model of a district.', find: () => union([buttonNamed('2D'), buttonNamed('Tilt'), buttonNamed('3D')], 6) },
  { id: 'compare', title: 'Compare', text: 'Compare the 24 districts side by side.', find: () => union([q('[data-compare-button]')], 6) },
  { id: 'ask', title: 'Ask the map', text: 'Ask a question in plain language, or tell the map what to show.', find: () => union([q('[data-ask-button]')], 6) },
  { id: 'take', title: 'Export and sources', text: 'Export a map picture, a district report or the figures. Sources lists where everything comes from.', find: () => union([q('[data-export-button]'), buttonNamed('Sources')], 6) },
  { id: 'guide', title: 'Guide', text: 'Reopen this walkthrough at any time.', find: () => union([q('[data-guide-button]')], 6) },
]

const PHONE: Step[] = [
  { id: 'area', title: 'Area', text: 'Tap to select a district or draw an area.', find: () => union([q('[data-place]')], 4), tap: true },
  { id: 'layers', title: 'Layers', text: 'Switch water, forest, mining, town and other layers on or off.', find: () => union([q('[data-bar="layers"]')], 2), tap: true },
  { id: 'map', title: 'Details', text: 'Tap a district, town, mine or river to open its details.', find: mapBox, tap: true },
  { id: 'view', title: 'Views', text: 'Use the flat map or a 3D model of a district.', find: () => union([q('[data-phone-view]')], 4), tap: true },
  { id: 'compare', title: 'Compare', text: 'Compare the 24 districts side by side.', find: () => union([q('[data-bar="compare"]')], 2), tap: true },
  { id: 'ask', title: 'Ask the map', text: 'Ask a question in plain language, or tell the map what to show.', find: () => union([q('[data-bar="ask"]')], 2), tap: true },
  { id: 'sources', title: 'Sources', text: 'Tap for every source, and to reopen this walkthrough.', find: () => union([q('[aria-label^="Show all the sources"]')], 2), tap: true },
]

type Phase = 'closed' | 'intro' | 'steps' | 'ending'

/**
 * The three basic forms and their colours, as the Bauhaus paired them: blue circle, red square, yellow triangle. Each form is drawn with
 * the same 24 points, so that one turns into the next as the walkthrough moves on.
 */
function polygon(corners: number, radius: number, firstCorner: number, dropY = 0): string {
  const part = (2 * Math.PI) / corners
  const points = Array.from({ length: 24 }, (_, k) => {
    const angle = -Math.PI / 2 + (k * Math.PI) / 12
    const along = (((angle - firstCorner) % part) + part) % part
    const r = corners ? (radius * Math.cos(part / 2)) / Math.cos(along - part / 2) : radius
    return `${(50 + r * Math.cos(angle)).toFixed(2)}% ${(50 + dropY + r * Math.sin(angle)).toFixed(2)}%`
  })
  return `polygon(${points.join(', ')})`
}
const FORMS = [
  { name: 'circle', colour: '#1f4e9c', ink: '#ffffff', shape: `polygon(${Array.from({ length: 24 }, (_, k) => `${(50 + 50 * Math.cos(-Math.PI / 2 + (k * Math.PI) / 12)).toFixed(2)}% ${(50 + 50 * Math.sin(-Math.PI / 2 + (k * Math.PI) / 12)).toFixed(2)}%`).join(', ')})` },
  { name: 'square', colour: '#c7372c', ink: '#ffffff', shape: polygon(4, 64, Math.PI / 4) },
  { name: 'triangle', colour: '#f0b400', ink: '#111111', shape: polygon(3, 60, -Math.PI / 2, 9) },
]

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

/** Where the card goes: beside the spotlight on the side with room, or inside the map when the spotlight is most of the screen. */
function cardSpot(box: Box, cw: number, ch: number, vw: number, vh: number, phone: boolean): { x: number; y: number } {
  const m = 12
  const gap = 16
  if (phone) {
    const below = vh - (box.y + box.h)
    const y = box.y > below ? Math.max(m, box.y - gap - ch) : Math.min(vh - ch - m, box.y + box.h + gap)
    return { x: (vw - cw) / 2, y }
  }
  const cx = clamp(box.x + box.w / 2 - cw / 2, m, vw - cw - m)
  const cy = clamp(box.y + box.h / 2 - ch / 2, m, vh - ch - m)
  if (box.w > vw * 0.5 && box.h > vh * 0.4) return { x: clamp(box.x + box.w / 2 - cw / 2, m, vw - cw - m), y: Math.min(vh - ch - m, box.y + box.h - ch - 24) }
  if (box.y + box.h + gap + ch <= vh - m) return { x: cx, y: box.y + box.h + gap }
  if (box.y - gap - ch >= m) return { x: cx, y: box.y - gap - ch }
  if (box.x + box.w + gap + cw <= vw - m) return { x: box.x + box.w + gap, y: cy }
  if (box.x - gap - cw >= m) return { x: box.x - gap - cw, y: cy }
  return { x: (vw - cw) / 2, y: (vh - ch) / 2 }
}

function Words({ text, from = 0, step = 28 }: { text: string; from?: number; step?: number }) {
  return (
    <>
      {text.split(' ').map((w, i) => (
        <span key={i} className="vg-tour-word" style={{ animationDelay: `${from + i * step}ms` }}>
          {w}
          {' '}
        </span>
      ))}
    </>
  )
}

export default function MapTour() {
  const mode = useMemo(() => layoutMode(), [])
  const phone = mode === 'phone'
  const all = useMemo(() => (mode === 'desktop' ? WIDE : mode === 'phone' ? PHONE : []), [mode])
  const [phase, setPhase] = useState<Phase>('closed')
  const [steps, setSteps] = useState<Step[]>([])
  const [at, setAt] = useState(0)
  const [box, setBox] = useState<Box | null>(null)
  const [spot, setSpot] = useState<{ x: number; y: number } | null>(null)
  const [leaving, setLeaving] = useState(false)
  const [moves, setMoves] = useState(false)
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight })
  const cardRef = useRef<HTMLDivElement>(null)
  const nextRef = useRef<HTMLButtonElement>(null)
  const returnTo = useRef<HTMLElement | null>(null)

  const open = useCallback(
    (withIntro: boolean) => {
      if (!all.length) return
      const list = all.filter((s) => s.find())
      if (list.length < 2) return
      // the phone's one-line first hint says the same thing less well: the tour takes its place
      document.querySelector('[data-first-hint]')?.remove()
      try {
        localStorage.setItem('vg-first-hint', '1')
      } catch {
        /* nothing to remember it in */
      }
      returnTo.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      setMoves(false)
      setSteps(list)
      setAt(0)
      setBox(null)
      setSpot(null)
      setPhase(withIntro ? 'intro' : 'steps')
    },
    [all],
  )

  const close = useCallback(() => {
    setPhase((p) => (p === 'closed' || p === 'ending' ? p : 'ending'))
    window.setTimeout(() => {
      setPhase('closed')
      returnTo.current?.focus?.()
    }, 650)
  }, [])

  // the first visit: open by itself once the map's controls are on screen
  useEffect(() => {
    if (!all.length || navigator.webdriver) return
    try {
      if (localStorage.getItem(SEEN_KEY)) return
    } catch {
      return // storage blocked: no way to remember, so never nag
    }
    let tries = 0
    const timer = window.setInterval(() => {
      tries += 1
      const ready = all.filter((s) => s.find()).length >= Math.min(4, all.length - 1)
      if (ready) {
        window.clearInterval(timer)
        window.setTimeout(() => {
          try {
            localStorage.setItem(SEEN_KEY, '1')
          } catch {
            /* nothing to remember */
          }
          open(true)
        }, 900)
      } else if (tries > 40) window.clearInterval(timer)
    }, 500)
    return () => window.clearInterval(timer)
  }, [all, open])

  // the Guide button
  useEffect(() => {
    const again = () => open(false)
    window.addEventListener(TOUR_EVENT, again)
    return () => window.removeEventListener(TOUR_EVENT, again)
  }, [open])

  // where the spotlight goes for this step (and again when the window changes)
  const step = steps[at]
  useLayoutEffect(() => {
    if (phase !== 'steps' || !step) return
    const here = () => {
      setVp({ w: window.innerWidth, h: window.innerHeight })
      const b = step.find()
      if (b) setBox(b)
    }
    // the first spotlight starts as a point and opens out; later ones glide from where the last one was
    const first = window.setTimeout(here, box ? 0 : 60)
    window.addEventListener('resize', here)
    return () => {
      window.clearTimeout(first)
      window.removeEventListener('resize', here)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, step])

  // the card goes beside the spotlight
  useLayoutEffect(() => {
    if (phase !== 'steps' || !box || !cardRef.current) return
    const c = cardRef.current
    const next = cardSpot(box, c.offsetWidth, c.offsetHeight, window.innerWidth, window.innerHeight, phone)
    setSpot(next)
  }, [phase, box, at, phone])

  useEffect(() => {
    if (phase === 'steps' && spot) nextRef.current?.focus({ preventScroll: true })
  }, [phase, at, spot])

  const go = useCallback(
    (d: 1 | -1) => {
      if (phase === 'intro') {
        if (d === 1) {
          setLeaving(true)
          window.setTimeout(() => setLeaving(false), 900)
          setPhase('steps')
        }
        return
      }
      if (d === 1 && at >= steps.length - 1) return close()
      // a step whose control has gone from the screen is passed over
      let n = at + d
      while (n > 0 && n < steps.length - 1 && !steps[n].find()) n += d
      setAt(clamp(n, 0, steps.length - 1))
    },
    [phase, at, steps, close],
  )

  // keys: arrows and Enter move on, Esc leaves, Tab stays inside the card
  useEffect(() => {
    if (phase === 'closed' || phase === 'ending') return
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        close()
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        go(1)
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        go(-1)
      } else if (e.key === 'Tab') {
        const root = document.querySelector('[data-vg-tour]')
        const items = root ? [...root.querySelectorAll<HTMLElement>('button')].filter((b) => b.offsetParent !== null) : []
        if (!items.length) return
        const i = items.indexOf(document.activeElement as HTMLElement)
        e.preventDefault()
        items[(i + (e.shiftKey ? -1 : 1) + items.length) % items.length].focus()
      }
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [phase, go, close])

  if (phase === 'closed' || !all.length) return null

  const ending = phase === 'ending'
  const hole: Box =
    ending ? { x: -60, y: -60, w: vp.w + 120, h: vp.h + 120 } : phase === 'steps' && box ? box : { x: vp.w / 2 - 2, y: vp.h / 2 - 2, w: 4, h: 4 }
  const small = !!box && box.w < 330 && box.h < 120
  const aim = box ? (small ? { x: box.x + box.w * 0.55, y: box.y + box.h * 0.58 } : { x: box.x + Math.min(box.w * 0.3, 160), y: box.y + Math.min(box.h * 0.32, 120) }) : { x: vp.w / 2, y: vp.h / 2 }
  const last = at >= steps.length - 1
  const form = FORMS[at % FORMS.length]

  return (
    <div data-vg-tour className={`vg-tour fixed inset-0 z-[3000] ${ending ? 'vg-tour-out' : ''}`} role="presentation" style={{ '--vg-form': form.colour } as CSSProperties}>
      {/* a screen that catches every click so that nothing behind is pressed by accident */}
      <div className="absolute inset-0" />

      <div
        className="vg-tour-hole"
        style={{ transform: `translate3d(${hole.x}px, ${hole.y}px, 0)`, width: hole.w, height: hole.h, opacity: phase === 'intro' ? 0 : 1 }}
        aria-hidden="true"
      >
        <span className="vg-tour-ring" />
        <span className="vg-tour-corner" style={{ transform: `rotate(${at * 90}deg)` }} />
      </div>

      {phase === 'steps' && (
        <>
          <div className="vg-tour-cursor-x" style={{ transform: `translate3d(${aim.x}px, 0, 0)` }} aria-hidden="true" data-fine={phone ? 'no' : 'yes'}>
            <div className="vg-tour-cursor-y" style={{ transform: `translate3d(0, ${aim.y}px, 0)` }}>
              <svg className="vg-tour-pointer" width="22" height="22" viewBox="0 0 24 24" fill="none">
                <path d="M4 3l15 7.5-6.2 1.9L10.5 19 4 3z" fill="#111111" stroke="#ffffff" strokeWidth="1.5" strokeLinejoin="round" />
              </svg>
              <span key={`r${at}`} className="vg-tour-ripple" />
            </div>
          </div>

          <div
            ref={cardRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="vg-tour-title"
            className={`vg-tour-card ${spot ? 'vg-tour-card-on' : ''} ${moves ? 'vg-tour-card-moves' : ''}`}
            style={{ transform: `translate3d(${spot?.x ?? 0}px, ${spot?.y ?? 0}px, 0)`, width: phone ? vp.w - 24 : 380 }}
            onTransitionEnd={() => setMoves(true)}
          >
            {/* the left column: the form for this step, and its number */}
            <div className="vg-tour-side" style={{ color: form.ink }} aria-hidden="true">
              <span className="vg-tour-form" style={{ clipPath: form.shape, background: form.ink }} />
              <span key={at} className="vg-tour-number">
                {String(at + 1).padStart(2, '0')}
              </span>
              <span className="text-[10px] font-bold tabular-nums tracking-[0.12em] opacity-80">OF {String(steps.length).padStart(2, '0')}</span>
            </div>
            <div className="flex min-w-0 flex-col">
              <div className="flex gap-[3px] px-5 pt-4" aria-hidden="true">
                {steps.map((s, k) => (
                  <span key={s.id} className="vg-tour-seg">
                    <span className="vg-tour-seg-fill" style={{ transform: `scaleX(${k <= at ? 1 : 0})`, transitionDelay: k === at ? '300ms' : '0ms' }} />
                  </span>
                ))}
              </div>
              <div key={step?.id} aria-live="polite" className="px-5 pb-4 pt-4">
                <h2 id="vg-tour-title" className="text-[19px] font-bold uppercase leading-tight tracking-[0.04em] text-[#111]">
                  <Words text={step?.title ?? ''} from={280} step={60} />
                </h2>
                <span className="vg-tour-underline" aria-hidden="true" />
                <p className="mt-3 text-sm leading-relaxed text-[#2b2b2b]">
                  <Words text={step?.text ?? ''} from={380} step={18} />
                </p>
              </div>
              <div className="mt-auto flex items-stretch border-t-2 border-[#111]">
                <button type="button" onClick={close} className="vg-tour-btn mr-auto px-5 text-[#555] hover:text-[#111]">
                  Skip
                </button>
                {at > 0 && (
                  <button type="button" onClick={() => go(-1)} className="vg-tour-btn border-l-2 border-[#111] px-4 text-[#111] hover:bg-[#e9e7e0]">
                    Back
                  </button>
                )}
                <button ref={nextRef} type="button" onClick={() => go(1)} className="vg-tour-btn bg-[#111] px-5 text-white hover:bg-[#333]">
                  {last ? 'Done' : 'Next →'}
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {(phase === 'intro' || leaving) && (
        <div className={`vg-tour-intro ${phase === 'intro' ? '' : 'vg-tour-intro-out'}`} role="dialog" aria-modal="true" aria-labelledby="vg-tour-welcome">
          {/* a composition of the three forms with two rules, each sliding into its place */}
          <div className="vg-tour-art" aria-hidden="true">
            <span className="vg-art vg-art-circle" />
            <span className="vg-art vg-art-square" />
            <span className="vg-art vg-art-triangle" />
            <span className="vg-art vg-art-bar" />
            <span className="vg-art vg-art-line" />
          </div>
          <div className="vg-tour-words">
            <p className="vg-tour-fade border-t-[6px] border-[#111] pt-3 text-xs font-bold uppercase tracking-[0.3em] text-[#111]" style={{ animationDelay: '150ms' }}>
              Vayu Gati
            </p>
            <h2 id="vg-tour-welcome" className="mt-6 text-[30px] font-bold uppercase leading-[1.08] tracking-[-0.005em] text-[#111] sm:text-[46px]">
              <Words text="A public map of Jharkhand’s air, water, land and people." from={300} step={55} />
            </h2>
            <p className="vg-tour-fade mt-5 max-w-md text-[15px] leading-relaxed text-[#3a3a3a]" style={{ animationDelay: '1000ms' }}>
              A brief walkthrough of the main controls.
            </p>
            <div className="vg-tour-fade mt-8 inline-flex items-stretch self-start border-2 border-[#111]" style={{ animationDelay: '1200ms' }}>
              <button ref={nextRef} type="button" autoFocus onClick={() => go(1)} className="vg-tour-btn bg-[#111] px-6 text-white hover:bg-[#333]">
                Start walkthrough {'\u2192'}
              </button>
              <button type="button" onClick={close} className="vg-tour-btn px-5 text-[#111] hover:bg-[#e9e7e0]">
                Skip
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
