import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DownstreamResult, PathHit } from '../../../lib/waterUse'
import { renderDownstream } from './waterUseCard'

/** The smallest stand-in for the page that the card code uses (the tests run without a browser). */
class Node_ {
  tag: string; className = ''; hidden = false; type = ''; children: Node_[] = []; attrs: Record<string, string> = {}; listeners: Record<string, (() => void)[]> = {}
  private text = ''
  constructor(tag: string) { this.tag = tag }
  get textContent(): string { return this.children.length ? this.children.map((c) => c.textContent).join('') : this.text }
  set textContent(v: string) { this.children = []; this.text = v }
  get childElementCount() { return this.children.length }
  append(...n: Node_[]) { this.children.push(...n) }
  setAttribute(k: string, v: string) { this.attrs[k] = v }
  addEventListener(ev: string, fn: () => void) { (this.listeners[ev] ??= []).push(fn) }
  click() { this.listeners.click?.forEach((f) => f()) }
  find(pred: (n: Node_) => boolean): Node_[] { return [...(pred(this) ? [this] : []), ...this.children.flatMap((c) => c.find(pred))] }
}
vi.stubGlobal('document', { createElement: (t: string) => new Node_(t) })
afterEach(() => vi.unstubAllGlobals)

const hit = (i: number): PathHit => ({ name: `Village ${i}`, alongKm: i, offKm: 0.5, pop: 100 + i })
const result = (n: number): DownstreamResult => ({ corridorKm: 1, pathKm: 100, towns: [], villages: Array.from({ length: n }, (_, i) => hit(i + 1)), lakes: [], dams: [], protectedAreas: [], sites: [] })
const render = (n: number) => { const root = new Node_('div'); renderDownstream(root as unknown as HTMLElement, result(n)); return root }
const named = (root: Node_) => root.find((x) => x.tag === 'p' && /^Village \d+$/.test(x.textContent)).map((x) => x.textContent)
const button = (root: Node_) => root.find((x) => x.tag === 'button')[0]

describe('the downstream card lists', () => {
  it('shows five villages and a button for the rest, and no button when there are five or fewer', () => {
    const root = render(88)
    expect(named(root)).toHaveLength(5)
    expect(button(root).textContent).toBe('and 83 more further down')
    expect(button(root).attrs['aria-expanded']).toBe('false')
    expect(button(render(5))).toBeUndefined()
  })
  it('opens every remaining name, in order, and closes again', () => {
    const root = render(88)
    const b = button(root)
    b.click()
    const names = root.find((x) => x.tag === 'p' && /^Village \d+$/.test(x.textContent)).map((x) => x.textContent)
    expect(names).toHaveLength(88)
    expect(names).toEqual(Array.from({ length: 88 }, (_, i) => `Village ${i + 1}`))
    expect(b.textContent).toBe('Show fewer')
    expect(b.attrs['aria-expanded']).toBe('true')
    const rest = root.find((x) => x.tag === 'div' && x.childElementCount === 83)[0]
    expect(rest.hidden).toBe(false)
    b.click()
    expect(rest.hidden).toBe(true)
    expect(b.textContent).toBe('and 83 more further down')
    b.click()
    expect(rest.childElementCount).toBe(83) // built once, not again
  })
})
