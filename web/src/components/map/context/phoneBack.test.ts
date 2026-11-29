import { describe, expect, it, vi } from 'vitest'
import { BackGuard } from './phoneBack'

/** A history that behaves like a browser's: back() arrives later, as a popstate. */
function fake() {
  let listener: (() => void) | null = null
  const entries: unknown[] = [{ idx: 0 }]
  let waiting = 0
  const history = {
    get state() { return entries[entries.length - 1] },
    pushState: (s: unknown) => { entries.push(s) },
    back: () => { waiting += 1 },
  }
  const target = { addEventListener: (_: 'popstate', l: () => void) => { listener = l }, removeEventListener: () => { listener = null } }
  const arrive = () => { while (waiting > 0) { waiting -= 1; entries.pop(); listener?.() } }
  const press = () => { entries.pop(); listener?.() } // the person's Back button
  return { history, target, entries, arrive, press }
}

describe('the phone’s Back button', () => {
  it('holds one entry while something is open, keeping the router’s state, and gives it up when closed on screen', () => {
    const f = fake()
    const close = vi.fn()
    const g = new BackGuard(close, f.history, f.target)
    g.set(true)
    g.set(true)
    expect(f.entries).toEqual([{ idx: 0 }, { idx: 0, vgOpen: true }])
    g.set(false)
    f.arrive()
    expect(f.entries).toEqual([{ idx: 0 }])
    expect(close).not.toHaveBeenCalled() // our own step back closes nothing
  })

  it('closes the top thing when Back is pressed, and holds again if something is still open', () => {
    const f = fake()
    const close = vi.fn()
    const g = new BackGuard(close, f.history, f.target)
    g.set(true)
    f.press()
    expect(close).toHaveBeenCalledTimes(1)
    g.set(true) // a page was still under it
    expect(f.entries).toHaveLength(2)
    f.press()
    g.set(false)
    f.arrive()
    expect(f.entries).toHaveLength(1)
    expect(close).toHaveBeenCalledTimes(2)
  })

  it('copes with closing and opening again before the browser has caught up', () => {
    const f = fake()
    const close = vi.fn()
    const g = new BackGuard(close, f.history, f.target)
    g.set(true)
    g.set(false)
    g.set(true) // at once: another page opened
    f.arrive()
    expect(f.entries).toHaveLength(2)
    expect(close).not.toHaveBeenCalled()
  })
})
