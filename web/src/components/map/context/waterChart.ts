/** A tested well's chart: for fluoride and for nitrate, a bar before and after the monsoon against a line at the limit. */
import { english, type Say } from '../../../lib/i18n/say'
import { WATER_TEST_NOTE, waterGauges } from '../../../lib/waterTests'

const WITHIN = '#7FA8C9'

const el = (tag: string, cls: string, text?: string) => {
  const n = document.createElement(tag)
  n.className = cls
  if (text != null) n.textContent = text
  return n
}

/** `say` writes it in a language of its own (the report); on the map the page's translator does that. */
export function waterChart(props: Record<string, unknown>, opts: { note?: boolean; say?: Say } = {}): HTMLElement {
  const say = opts.say ?? english
  const box = el('div', 'space-y-3 text-slate-700')
  box.setAttribute('data-water-chart', '')
  for (const g of waterGauges(props)) {
    const part = el('div', '')
    const head = el('div', 'flex items-baseline justify-between gap-3')
    head.append(el('p', 'text-[13px] font-bold text-slate-900', say(g.label)), el('p', 'text-[11px] text-slate-500', say('limit {n} mg/L', { n: g.limit })))
    part.appendChild(head)
    const at = `${(g.limit / g.max) * 100}%`
    for (const t of g.tests) {
      const row = el('div', 'grid grid-cols-[6.4rem_1fr_3.8rem] items-center gap-2')
      const track = el('div', 'relative h-5')
      const base = el('div', 'absolute inset-x-0 top-1 h-3 bg-slate-100')
      track.appendChild(base)
      if (t.value != null) {
        const bar = el('div', 'absolute left-0 top-1 h-3')
        bar.style.width = `${Math.max(1, (t.value / g.max) * 100)}%`
        bar.style.background = t.over ? g.colour : WITHIN
        track.appendChild(bar)
      }
      // the limit, drawn across both rows so that the eye can follow it down
      const limit = el('div', 'absolute inset-y-0 border-l-2 border-dashed border-slate-700')
      limit.style.left = at
      track.appendChild(limit)
      const value = el('span', `whitespace-nowrap text-right text-[12px] tabular-nums ${t.over ? 'font-bold' : 'font-medium'}`, t.value == null ? say('not tested') : String(t.value))
      value.style.color = t.over ? g.colour : '#0f172a'
      row.append(el('span', 'whitespace-nowrap text-[11px] text-slate-600', say(t.when)), track, value)
      part.appendChild(row)
    }
    const verdict = el('p', `mt-0.5 text-[12px] ${g.over ? 'font-bold' : 'font-medium text-slate-600'}`, say(g.verdict))
    if (g.over) verdict.style.color = g.colour
    part.appendChild(verdict)
    box.appendChild(part)
  }
  if (opts.note) box.appendChild(el('p', 'border-t border-slate-200/80 pt-1.5 text-[11px] leading-snug text-slate-500', say(WATER_TEST_NOTE)))
  return box
}
