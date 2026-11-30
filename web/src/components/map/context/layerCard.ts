/**
 * The small card under a layer in the list: what its colours mean, who it comes from, its date, how see-through it is drawn, and the
 * layer's full note. Everything on it is the layer's own published wording (lib/contextLayers.ts).
 */
import { CONTEXT_LAYER_DEFS, CONTEXT_SOURCES, LAYER_DATES, type CityContextLayerKey } from '../../../lib/contextLayers'
import { OPACITY_MIN } from '../../../lib/layerStack'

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
  if (def) {
    const more = el('details', '') as HTMLDetailsElement
    more.append(el('summary', 'focus-ring cursor-pointer font-semibold text-accent-600', 'About this layer'), el('p', 'mt-1', def.note))
    card.appendChild(more)
  }
  return card
}
