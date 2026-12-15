import { type DownstreamResult, type PathHit, type UpstreamResult, CORRIDOR_KM } from '../../../lib/waterUse'

/**
 * The two questions the traced water answers, as two sections of the water card:
 *  - Downstream: if something were spilled or let out at this point, what would the surface water pass, in the order it reaches it?
 *  - Upstream: what lies on the land whose water reaches this point?
 * Plain words, only mapped features by their own names and their own Census figures, nothing added up into a number of people, and the
 * limits said where they apply. Pure DOM: the numbers come from lib/waterUse.ts.
 */

export const el = (tag: string, cls: string, text?: string) => {
  const n = document.createElement(tag)
  n.className = cls
  if (text != null) n.textContent = text
  return n
}
export const km = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 1 })
export const people = (n: number) => n.toLocaleString('en-IN')
const SHOWN = 5

export function heading(text: string, sub: string): HTMLElement {
  const box = el('div', 'mb-1')
  box.append(el('p', 'text-[10px] font-semibold uppercase tracking-widest text-slate-500', text), el('p', 'mt-0.5 text-[11px] leading-snug text-slate-600', sub))
  return box
}

/**
 * A group of rows: a small title, then the first SHOWN lines (name left, detail right). When there are more, the line "and N more" is a button that
 * opens the rest of the list in the same order (every name is reachable) and, once open, reads "Show fewer". The rest is built on the first opening.
 */
export function group(title: string, rows: { name: string; detail: string }[], moreText: (n: number) => string, unnamed = 0): HTMLElement | null {
  if (!rows.length && !unnamed) return null
  const g = el('div', 'mt-1.5')
  g.append(el('p', 'text-[11px] font-medium text-slate-700', title))
  const line = (r: { name: string; detail: string }) => {
    const row = el('div', 'py-0.5')
    row.append(el('p', 'text-xs font-medium leading-snug text-slate-900', r.name), el('p', 'text-[11px] leading-snug text-slate-500', r.detail))
    return row
  }
  for (const r of rows.slice(0, SHOWN)) g.append(line(r))
  if (rows.length > SHOWN) {
    const rest = rows.slice(SHOWN)
    const label = moreText(rest.length)
    const more = el('div', '')
    more.hidden = true
    const btn = el('button', 'block py-0.5 text-left text-[11px] text-slate-500 underline decoration-slate-300 underline-offset-2 hover:text-slate-800', label) as HTMLButtonElement
    btn.type = 'button'
    btn.setAttribute('aria-expanded', 'false')
    btn.addEventListener('click', () => {
      if (!more.childElementCount) more.append(...rest.map(line))
      more.hidden = !more.hidden
      btn.setAttribute('aria-expanded', String(!more.hidden))
      btn.textContent = more.hidden ? label : 'Show fewer'
    })
    g.append(more, btn)
  }
  if (unnamed) g.append(el('p', 'py-0.5 text-[11px] text-slate-500', `${rows.length ? 'and ' : ''}${unnamed} without a name on the map`))
  return g
}

const alongText = (h: PathHit) => `${h.alongKm < 0.1 ? 'at the start' : `${km(h.alongKm)} km down`}${h.offKm >= 0.3 ? `, ${km(h.offKm)} km off the path` : ''}`
/** A town's line: whether the path runs through its boundary, passes within the corridor of it, or (no boundary mapped) near its centre point. */
const townText = (h: PathHit) => {
  const where = h.how === 'through' ? `the path runs through it, ${km(h.alongKm)} km down`
    : h.how === 'centre' ? `${km(h.alongKm)} km down, centre point ${km(h.offKm)} km off the path (no boundary mapped)`
    : `${km(h.alongKm)} km down, boundary ${km(h.offKm)} km off the path`
  return where + popText(h)
}
const popText = (h: PathHit) => (h.pop == null ? '' : h.pop === 0 ? ', no one counted in 2011' : `, ${people(h.pop)} people in 2011`)

export function renderDownstream(into: HTMLElement, d: DownstreamResult): void {
  into.append(heading('Downstream: what the water passes', `Mapped features within ${CORRIDOR_KM} km of the modelled surface-water path, ordered by distance downstream.`))
  const groups = [
    group('Towns', d.towns.map((t) => ({ name: t.name ?? 'Town', detail: townText(t) })), (n) => `and ${n} more further down`),
    group('Villages', d.villages.map((t) => ({ name: t.name ?? 'Village', detail: alongText(t) + popText(t) })), (n) => `and ${n} more further down`),
    group('Lakes and reservoirs', d.lakes.map((t) => ({ name: t.name ?? 'Unnamed lake or pond', detail: t.offKm === 0 ? `the path runs through it, ${km(t.alongKm)} km down` : alongText(t) })), (n) => `and ${n} more`),
    group('Dams', d.dams.map((t) => ({ name: t.name ?? 'Dam', detail: `${km(t.alongKm)} km down${t.extra ? `, on ${t.extra}` : ''}` })), (n) => `and ${n} more`),
    group('Protected areas', d.protectedAreas.map((t) => ({ name: t.name ?? 'Protected area', detail: t.offKm === 0 ? `the path runs through it, ${km(t.alongKm)} km down` : alongText(t) })), (n) => `and ${n} more`),
    ...d.sites.map((s) => group(s.label, s.items.filter((t) => t.name != null).map((t) => ({ name: t.name as string, detail: alongText(t) })), (n) => `and ${n} more`, s.items.filter((t) => t.name == null).length)),
  ].filter((g): g is HTMLElement => g != null)
  if (!groups.length) into.append(el('p', 'text-xs text-slate-600', `Nothing mapped lies within ${CORRIDOR_KM} km of the path.`))
  else groups.forEach((g) => into.append(g))
  into.append(el('p', 'mt-1.5 text-[10px] leading-snug text-slate-400', `The path is about ${km(d.pathKm)} km long. Only what is mapped is listed (mines, plants and yards are a partial list). A town is tested by its mapped boundary (which can take in farmland or forest) where it has one, otherwise (and for every village) by its centre point. Population is Census 2011 for the whole settlement, not the corridor. It shows where surface water goes, not how much, and not whether anything reaches the people or places named: it is not a measure of pollution or flooding.`))
}

export function renderUpstream(into: HTMLElement, u: UpstreamResult, subject: 'point' | 'area' = 'point', withHeading = true): void {
  if (withHeading) into.append(heading(`Upstream: what drains into this ${subject}`, `The land inside the blue area sends its water ${subject === 'area' ? 'into the area' : 'here'}${u.lowerBound ? ' (and more beyond the mapped area)' : ''}.`))
  const rows: HTMLElement[] = []
  const line = (k: string, v: string) => {
    const d = el('div', 'py-0.5')
    d.append(el('p', 'text-[11px] leading-snug text-slate-500', k), el('p', 'text-xs font-medium leading-snug text-slate-900', v))
    rows.push(d)
  }
  if (u.towns.length) line(u.towns.length === 1 ? 'Town' : 'Towns', u.towns.slice(0, 4).map((t) => t.name).join(', ') + (u.towns.length > 4 ? ` and ${u.towns.length - 4} more` : ''))
  if (u.villageCount) line('Villages', `${people(u.villageCount)} (largest: ${u.villagesLargest.slice(0, 3).map((v) => v.name).join(', ')})`)
  if (u.dams.length) line(u.dams.length === 1 ? 'Dam' : 'Dams', u.dams.slice(0, 3).map((d) => d.name).join(', ') + (u.dams.length > 3 ? ` and ${u.dams.length - 3} more` : ''))
  for (const s of u.sites) {
    if (!s.items.length) continue
    const names = s.items.filter((n): n is string => n != null)
    line(s.label, `${people(s.items.length)}${names.length ? ` (${names.slice(0, 3).join(', ')}${s.items.length > 3 ? ', ...' : ''})` : ''}`)
  }
  if (!rows.length) into.append(el('p', 'text-xs text-slate-600', `Nothing mapped lies on the land that drains to this ${subject}.`))
  else rows.forEach((r) => into.append(r))
  into.append(el('p', 'mt-1.5 text-[10px] leading-snug text-slate-400', `Counted by each place’s centre point inside the blue area. Villages and towns are from Census 2011; mines, plants and yards are what is mapped, a partial list. Being upstream does not mean a place sends anything to this ${subject}.`))
}

/** One plain sentence for the top of the card: how far the water goes and what is mapped within the corridor of its path. */
export function downstreamSummary(endText: string, d: DownstreamResult): string {
  const n = (count: number, one: string, many: string) => (count ? `${people(count)} ${count === 1 ? one : many}` : null)
  const sites = d.sites.reduce((t, s) => t + s.items.length, 0)
  const parts = [
    n(d.towns.length, 'town', 'towns'), n(d.villages.length, 'village', 'villages'), n(d.lakes.length, 'lake or pond', 'lakes or ponds'),
    n(d.dams.length, 'dam', 'dams'), n(d.protectedAreas.length, 'protected area', 'protected areas'), n(sites, 'mine, plant or yard', 'mines, plants or yards'),
  ].filter((x): x is string => x != null)
  const list = parts.length ? parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : null
  return `Water that falls here runs ${endText}. ${list ? `Within ${CORRIDOR_KM} km of that path the map shows ${list}.` : `The map shows nothing within ${CORRIDOR_KM} km of that path.`}`
}
