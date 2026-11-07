import { describe, expect, it } from 'vitest'
import { BASE_IMAGES, CONTEXT_LAYER_DEFS } from './contextLayers'
import { DEFAULT_STACK, NOT_ORDERABLE, defaultStack, dragInStack, isDefaultStack, moveInStack, placeEnd, placeRelative, sanitizeStack, scaleOpacity, withOpacity } from './layerStack'

describe('the default order', () => {
  it('lists every layer exactly once, except the base pictures and the water tool', () => {
    expect(new Set(DEFAULT_STACK).size).toBe(DEFAULT_STACK.length)
    for (const d of CONTEXT_LAYER_DEFS) {
      const inList = DEFAULT_STACK.includes(d.key)
      const exempt = NOT_ORDERABLE.includes(d.key)
      expect(inList !== exempt, `${d.key} must be in DEFAULT_STACK (or be a base picture / the water tool)`).toBe(true)
    }
    for (const k of BASE_IMAGES) expect(DEFAULT_STACK).not.toContain(k)
  })

  it('puts areas under lines under points', () => {
    const at = (k: string) => DEFAULT_STACK.indexOf(k as never)
    expect(at('groundwater')).toBeLessThan(at('majorrivers'))
    expect(at('majorrivers')).toBeLessThan(at('coalmines'))
    expect(at('seismic')).toBeLessThan(at('roads'))
  })
})

describe('sanitizeStack', () => {
  it('gives the default for anything unreadable', () => {
    expect(sanitizeStack(null)).toEqual(defaultStack())
    expect(sanitizeStack('x')).toEqual(defaultStack())
    expect(sanitizeStack({ order: 5, opacity: 'no' })).toEqual(defaultStack())
  })

  it('drops unknown and repeated layers and puts a missing one back where the default has it', () => {
    const s = sanitizeStack({ order: ['roads', 'bogus', 'roads', 'water'] })
    expect(s.order).not.toContain('bogus')
    expect(s.order.filter((k) => k === 'roads')).toHaveLength(1)
    expect(new Set(s.order)).toEqual(new Set(DEFAULT_STACK))
    expect(s.order.indexOf('roads')).toBeLessThan(s.order.indexOf('water'))
  })

  it('keeps opacity within range and ignores nonsense', () => {
    const s = sanitizeStack({ opacity: { roads: 0.4, water: 7, power: -1, nope: 0.5, fires: 'x', places: 1 } })
    expect(s.opacity).toEqual({ roads: 0.4, power: 0.1 })
  })
})

describe('moveInStack', () => {
  const order = ['a', 'b', 'c', 'd'] as never[]
  const all = () => true

  it('moves a layer one place up or down', () => {
    expect(moveInStack(order, 'b' as never, 'up', all)).toEqual(['a', 'c', 'b', 'd'])
    expect(moveInStack(order, 'b' as never, 'down', all)).toEqual(['b', 'a', 'c', 'd'])
  })

  it('steps over layers that are switched off, which keep their places', () => {
    const on = (k: string) => k !== 'c'
    expect(moveInStack(order, 'b' as never, 'up', on as never)).toEqual(['a', 'd', 'c', 'b'])
  })

  it('does nothing at the ends', () => {
    expect(moveInStack(order, 'd' as never, 'up', all)).toEqual(order)
    expect(moveInStack(order, 'a' as never, 'down', all)).toEqual(order)
  })
})

describe('opacity', () => {
  it('withOpacity stores below 1 and removes at 1', () => {
    const s = withOpacity(defaultStack(), 'roads', 0.5)
    expect(s.opacity.roads).toBe(0.5)
    expect(isDefaultStack(s)).toBe(false)
    expect(isDefaultStack(withOpacity(s, 'roads', 1))).toBe(true)
  })

  it('scaleOpacity multiplies numbers and plain expressions', () => {
    expect(scaleOpacity(0.5, 0.5)).toBe(0.25)
    expect(scaleOpacity(undefined, 0.4)).toBe(0.4)
    expect(scaleOpacity(undefined, 1)).toBe(1)
    expect(scaleOpacity(['get', 'a'], 0.5)).toEqual(['*', 0.5, ['get', 'a']])
  })

  it('scaleOpacity scales a zoom curve at its stops, and refuses what it cannot scale', () => {
    const base = ['interpolate', ['linear'], ['zoom'], 9, 0.85, 13, ['match', ['get', 'x'], 1, 0.8, 0.5]]
    expect(scaleOpacity(base, 0.5)).toEqual(['interpolate', ['linear'], ['zoom'], 9, ['*', 0.5, 0.85], 13, ['*', 0.5, ['match', ['get', 'x'], 1, 0.8, 0.5]]])
    expect(scaleOpacity(['case', ['>', ['zoom'], 5], 1, 0], 0.5)).toBeUndefined()
  })
})

describe('dragInStack', () => {
  const order = ['a', 'b', 'c', 'd', 'e'] as never[]
  const all = () => true

  it('drops a layer at a place in the list as seen from the top (0 = top of the map)', () => {
    expect(dragInStack(order, 'a' as never, 0, all)).toEqual(['b', 'c', 'd', 'e', 'a']) // to the top
    expect(dragInStack(order, 'e' as never, 4, all)).toEqual(['e', 'a', 'b', 'c', 'd']) // to the bottom
    expect(dragInStack(order, 'c' as never, 1, all)).toEqual(['a', 'b', 'd', 'c', 'e'])
  })

  it('leaves the order alone when dropped where it already is', () => {
    expect(dragInStack(order, 'c' as never, 2, all)).toEqual(order)
  })

  it('keeps the switched-off layers where they are', () => {
    const on = (k: string) => k !== 'b' && k !== 'd'
    // switched on, top first: e, c, a. Drag a to the top.
    expect(dragInStack(order, 'a' as never, 0, on as never)).toEqual(['c', 'b', 'e', 'd', 'a'])
  })

  it('clamps a drop outside the list and ignores a layer that is off', () => {
    expect(dragInStack(order, 'e' as never, 99, all)).toEqual(['e', 'a', 'b', 'c', 'd']) // clamped to the bottom
    expect(dragInStack(order, 'e' as never, -5, all)).toEqual(order) // clamped to the top, where it already is
    expect(dragInStack(order, 'b' as never, 0, ((k: string) => k !== 'b') as never)).toEqual(order)
  })
})

describe('placeRelative and placeEnd', () => {
  const order = ['a', 'b', 'c', 'd'] as never[]

  it('puts a layer directly above or below another', () => {
    expect(placeRelative(order, 'a' as never, 'c' as never, 'above')).toEqual(['b', 'c', 'a', 'd'])
    expect(placeRelative(order, 'd' as never, 'b' as never, 'below')).toEqual(['a', 'd', 'b', 'c'])
  })

  it('ignores itself and unknown layers', () => {
    expect(placeRelative(order, 'a' as never, 'a' as never, 'above')).toEqual(order)
    expect(placeRelative(order, 'a' as never, 'zz' as never, 'above')).toEqual(order)
  })

  it('moves a layer to the top or the bottom of the whole order', () => {
    expect(placeEnd(order, 'b' as never, 'top')).toEqual(['a', 'c', 'd', 'b'])
    expect(placeEnd(order, 'c' as never, 'bottom')).toEqual(['c', 'a', 'b', 'd'])
  })
})
