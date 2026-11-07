import { describe, expect, it } from 'vitest'
import { CONTEXT_LAYER_DEFS } from '../../../lib/contextLayers'
import { COLUMN_LAYER_IDS, LAYERS, MASK_DISTRICT, SHOWS_OUTSIDE_DISTRICT } from './ids'
import { keepBelowCover } from './layers'

/** A tiny stand-in for the map: an ordered list of layer ids, with the two calls keepBelowCover makes. */
function fakeMap(order: string[]) {
  const layers = order.map((id) => ({ id }))
  return {
    style: {},
    getLayer: (id: string) => layers.find((l) => l.id === id),
    getStyle: () => ({ layers }),
    moveLayer: (id: string, before: string) => {
      const from = layers.findIndex((l) => l.id === id)
      const [item] = layers.splice(from, 1)
      layers.splice(layers.findIndex((l) => l.id === before), 0, item)
    },
    order: () => layers.map((l) => l.id),
  }
}

describe('the district cover rule: every layer shows inside the open district only, unless listed', () => {
  it('moves a layer that landed above the cover back under it', () => {
    const m = fakeMap(['basemap', 'ctx-a', MASK_DISTRICT, 'ctx-mask-state', 'ctx-new-layer', 'ctx-state-line', 'ctx-district-selected'])
    keepBelowCover(m as never)
    const o = m.order()
    expect(o.indexOf('ctx-new-layer')).toBeLessThan(o.indexOf(MASK_DISTRICT))
  })

  it('leaves the layers that are meant to show everywhere above the cover', () => {
    const m = fakeMap(['ctx-a', MASK_DISTRICT, 'ctx-mask-state', 'ctx-state-line', 'ctx-district-selected', 'ctx-oops'])
    keepBelowCover(m as never)
    const o = m.order()
    for (const id of SHOWS_OUTSIDE_DISTRICT) expect(o.indexOf(id), id).toBeGreaterThan(o.indexOf(MASK_DISTRICT))
    expect(o.indexOf('ctx-oops')).toBeLessThan(o.indexOf(MASK_DISTRICT))
  })

  it('does not touch the basemap or a map without a cover', () => {
    const m = fakeMap(['road', MASK_DISTRICT, 'label'])
    keepBelowCover(m as never)
    expect(m.order()).toEqual(['road', MASK_DISTRICT, 'label'])
    const bare = fakeMap(['ctx-a', 'ctx-b'])
    keepBelowCover(bare as never)
    expect(bare.order()).toEqual(['ctx-a', 'ctx-b'])
  })

  it('names the few layers allowed to show outside a district, and no layer of a switch is among them', () => {
    expect(SHOWS_OUTSIDE_DISTRICT.length).toBeLessThanOrEqual(4)
    const switchLayers = new Set([...Object.values(LAYERS).flat(), ...COLUMN_LAYER_IDS])
    for (const id of SHOWS_OUTSIDE_DISTRICT) if (id !== 'ctx-state-line') expect(switchLayers.has(id), id).toBe(false)
  })

  it('every layer in the layers card is known to the layer table, so the cover test sees it', () => {
    for (const d of CONTEXT_LAYER_DEFS) expect(LAYERS, d.key).toHaveProperty(d.key)
  })
})
