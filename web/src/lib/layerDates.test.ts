import { describe, expect, it } from 'vitest'
import { CONTEXT_LAYER_DEFS, CONTEXT_SOURCES, LAYER_DATES, type CityContextLayerKey } from './contextLayers'

describe('the date shown on a layer’s card', () => {
  it('states no year that the layer’s own name, note or sources do not', () => {
    for (const [key, date] of Object.entries(LAYER_DATES)) {
      const def = CONTEXT_LAYER_DEFS.find((d) => d.key === key)!
      const words = `${def.label} ${def.note} ${CONTEXT_SOURCES[key as CityContextLayerKey].join(' ')}`
      for (const year of date.match(/\b(19|20)\d\d\b/g) ?? []) expect(words.includes(year) || words.includes(year.slice(2)), `${key}: ${year}`).toBe(true)
    }
  })
})
