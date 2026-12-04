/**
 * The small card under a layer in the list, in reading order: what its colours mean, what it shows, what it cannot tell, who it comes from
 * and its date, how see-through it is drawn, and the rest of its note. Everything on it is the layer's own published wording
 * (lib/contextLayers.ts). Where the layer's sections have not been assigned by hand (lib/noteParts.ts) the note stays whole.
 */
import { CONTEXT_LAYER_DEFS, CONTEXT_SOURCES, LAYER_DATES, type CityContextLayerKey } from '../../../lib/contextLayers'
import { OPACITY_MIN } from '../../../lib/layerStack'
import { noteParts } from '../../../lib/noteParts'

const el = (tag: string, cls: string, text?: string) => {
  const n = document.createElement(tag)
  n.className = cls
  if (text != null) n.textContent = text
  return n
}

export function layerCard(key: CityContextLayerKey, o: {
  /** rows for the colour key; none for pictures that need none */
  colourKey: HTMLElement[]
  on: boolean
  opacity: number
  onOpacity: (value: number) => void
}): HTMLElement {
  const def = CONTEXT_LAYER_DEFS.find((d) => d.key === key)
  const card = el('div', 'mb-1 ml-1 space-y-2 rounded-md border border-slate-200 bg-slate-50 p-2 text-[11px] leading-snug text-slate-600')
  card.setAttribute('data-layer-card', key)
  if (o.colourKey.length) {
    const box = el('div', 'space-y-1')
    box.append(...o.colourKey)
    card.appendChild(box)
  }
  const line = (label: string, text: string) => {
    const p = el('p', '')
    p.append(el('span', 'font-semibold text-slate-800', `${label}: `), document.createTextNode(text))
    return p
  }
  // the notes are written with "click"; a phone is tapped
  const said = (t: string) => (document.documentElement.dataset.vgLayout === 'phone' ? t.replace(/\bClick\b/g, 'Tap').replace(/\bclick\b/g, 'tap') : t)
  const group = (title: string, texts: string[]) => {
    const box = el('div', 'space-y-1')
    box.appendChild(el('p', 'font-semibold text-slate-800', title))
    for (const t of texts) box.appendChild(el('p', '', said(t)))
    return box
  }
  const parts = def ? noteParts(key, def.note) : null
  if (parts?.shows) card.appendChild(group('What it shows', [parts.shows]))
  if (parts?.limits.length) card.appendChild(group('Limits', parts.limits))
  card.append(line('Source', CONTEXT_SOURCES[key].join('; ')), line('Date', LAYER_DATES[key] ?? 'not stated by the source'))

  const slide = el('label', 'flex items-center gap-2')
  const input = document.createElement('input')
  input.type = 'range'
  input.min = String(OPACITY_MIN * 100)
  input.max = '100'
  input.step = '5'
  input.value = String(Math.round(o.opacity * 100))
  input.className = 'min-w-0 flex-1 accent-accent-500'
  input.setAttribute('aria-label', `How solid ${def?.label ?? key} is drawn`)
  const shown = el('span', 'w-9 text-right tabular-nums text-slate-800', `${input.value}%`)
  input.addEventListener('input', () => {
    shown.textContent = `${input.value}%`
    o.onOpacity(Number(input.value) / 100)
  })
  slide.append(el('span', 'shrink-0 font-semibold text-slate-800', 'Opacity'), input, shown)
  card.appendChild(slide)
  if (!o.on) card.appendChild(el('p', 'text-slate-500', 'Switch the layer on to see it.'))
  const rest = parts ? parts.read : def ? [def.note] : []
  if (rest.length) {
    const more = el('details', '') as HTMLDetailsElement
    const body = el('div', 'mt-1 space-y-1')
    for (const t of rest) body.appendChild(el('p', '', said(t)))
    more.append(el('summary', 'focus-ring cursor-pointer py-3 font-semibold text-accent-600 sm:py-0', parts ? 'How to read it' : 'About this layer'), body)
    card.appendChild(more)
  }
  return card
}
