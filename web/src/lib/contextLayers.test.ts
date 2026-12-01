import { describe, expect, it } from 'vitest'
import { CONTEXT_GROUPS, CONTEXT_LAYER_DEFS, CONTEXT_LEGEND, CONTEXT_SWATCH, DEFAULT_CONTEXT_VISIBLE, CONTEXT_SOURCES, activeSources, normalizeBaseImages } from './contextLayers'

describe('legends of the picture layers (each shows every colour of the picture)', () => {
  // the palettes of the Earth Engine pictures, from the scripts that make them (ingest/scripts/jharkhand/ee_*.py)
  const PALETTES: Record<string, string[]> = {
    lightschange: ['090D1C', '1E2860', 'AA692D', 'FAC34B', 'FFFAE4'],
    builtchange: ['E3CFAE', 'C8895A', '9C4A2B', '4F1F12'],
    burnchange: ['4E0400', '951003', 'C61503', 'FF1901'],
    no2change: ['000000', '0000FF', '800080', '00FFFF', '00FF00', 'FFFF00', 'FF0000'],
    floodextent: ['C3EFFE', '1341E8', '051CB0', '001133'],
    rainchange: ['001137', '0AAB1E', 'E7EB05', 'FF4A2D', 'E90000'],
  }
  it('lists every colour of the palette, in order', () => {
    for (const [key, colours] of Object.entries(PALETTES)) {
      const legend = CONTEXT_LEGEND[key as keyof typeof CONTEXT_LEGEND].map((l) => ('color' in l ? l.color.replace('#', '').toUpperCase() : ''))
      expect(legend, key).toEqual(colours)
    }
  })
})

describe('Jharkhand layer legend', () => {
  it('has an entry, a swatch and a note for every layer', () => {
    for (const d of CONTEXT_LAYER_DEFS) {
      expect(CONTEXT_LEGEND[d.key], d.key).toBeDefined()
      expect(CONTEXT_SWATCH[d.key], d.key).toBeDefined()
      expect(d.note.length, d.key).toBeGreaterThan(20)
    }
  })

  it('sends the assistant keys and text within the limits its server sets (ingest/app/jh_assistant.py)', () => {
    for (const d of CONTEXT_LAYER_DEFS) expect(d.key).toMatch(/^[A-Za-z0-9_-]{1,40}$/)
    const text = CONTEXT_LAYER_DEFS.reduce((n, d) => n + d.label.length + d.note.length, 0)
    expect(text).toBeLessThan(28_000) // the server refuses over 32,000: raise both together
  })

  it('keeps every layer note within what the assistant service accepts (500 characters)', () => {
    for (const d of CONTEXT_LAYER_DEFS) expect(d.note.length, d.key).toBeLessThanOrEqual(500)
  })

  it('every symbol is described in words', () => {
    for (const [key, symbols] of Object.entries(CONTEXT_LEGEND)) {
      for (const s of symbols) expect(s.label.length, key).toBeGreaterThanOrEqual(3)
    }
  })

  it('layers drawn as symbols have a legend; imagery layers are explained by their own key or notes', () => {
    const drawn = CONTEXT_LAYER_DEFS.map((d) => d.key).filter((k) => !['landcover', 'satellite', 'elevation'].includes(k))
    for (const k of drawn) expect(CONTEXT_LEGEND[k].length, k).toBeGreaterThan(0)
  })
})

describe('layer groups', () => {
  it('list every layer exactly once', () => {
    const listed = CONTEXT_GROUPS.flatMap((g) => g.keys).sort()
    expect(listed).toEqual(CONTEXT_LAYER_DEFS.map((d) => d.key as string).sort())
  })

  it('start with at most one full-map picture on', () => {
    const on = (['satellite', 'landcover', 'nightlights'] as const).filter((k) => DEFAULT_CONTEXT_VISIBLE[k])
    expect(on.length).toBeLessThanOrEqual(1)
  })
})

describe('normalizeBaseImages', () => {
  it('switching one full-map picture on switches the others off', () => {
    expect(normalizeBaseImages({ satellite: true }, { landcover: true })).toEqual({ satellite: true, landcover: false, nightlights: false, elevation: false })
    expect(normalizeBaseImages({ landcover: true }, { satellite: true })).toEqual({ landcover: true, satellite: false, nightlights: false, elevation: false })
    expect(normalizeBaseImages({ elevation: true }, { landcover: true })).toEqual({ elevation: true, landcover: false, satellite: false, nightlights: false })
  })

  it('leaves other changes alone, and switching off', () => {
    expect(normalizeBaseImages({ roads: true }, { satellite: true })).toEqual({ roads: true })
    expect(normalizeBaseImages({ satellite: false }, { satellite: true })).toEqual({ satellite: false })
  })

  it('when several come on at once, keeps the one already on', () => {
    expect(normalizeBaseImages({ satellite: true, landcover: true }, { landcover: true })).toMatchObject({ landcover: true, satellite: false })
  })
})

describe('sources strip', () => {
  it('names a source for every layer', () => {
    for (const d of CONTEXT_LAYER_DEFS) expect(CONTEXT_SOURCES[d.key].length, d.key).toBeGreaterThan(0)
  })

  it('lists the sources of the layers that are on, each once', () => {
    expect(activeSources({ majorrivers: true, basins: true, protected: true })).toEqual(['India-WRIS'])
    expect(activeSources({ airmonitors: false, coalplants: true, steelplants: true, landcover: true })).toEqual(['© ESA WorldCover 2021 (CC BY 4.0)', 'Global Energy Monitor (CC BY 4.0)', 'OpenStreetMap contributors (ODbL)'])
    // mines and plants are drawn as mapped outlines, so the outline sources are credited with them
    expect(activeSources({ coalmines: true })).toEqual(['Global Energy Monitor (CC BY 4.0)', 'Maus et al. 2022, PANGAEA (CC BY-SA 4.0)', 'OpenStreetMap contributors (ODbL)'])
    expect(activeSources({})).toEqual([])
  })
})
