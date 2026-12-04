import { describe, expect, it } from 'vitest'
import { CONTEXT_LAYER_DEFS, type CityContextLayerKey } from './contextLayers'
import { NOTE_SECTIONS, noteParts, sentences } from './noteParts'

const note = (key: CityContextLayerKey) => CONTEXT_LAYER_DEFS.find((d) => d.key === key)!.note

describe('a layer note in sections assigned by hand', () => {
  it('places every sentence of each listed layer exactly once, word for word', () => {
    for (const key of Object.keys(NOTE_SECTIONS) as CityContextLayerKey[]) {
      const p = noteParts(key, note(key))
      expect(p, `${key}: the note no longer matches its sections`).not.toBeNull()
      expect([p!.shows, ...p!.read, ...p!.limits].sort()).toEqual(sentences(note(key)).sort())
    }
  })
  it('puts what a layer cannot tell under limits', () => {
    expect(noteParts('watertests', note('watertests'))!.limits[0]).toContain('does not show the water is safe')
    expect(noteParts('no2change', note('no2change'))!.limits).toContain('Clouds leave gaps in the averages.')
    expect(noteParts('rainchange', note('rainchange'))!.limits).toEqual(['One year says little about the climate.'])
    expect(noteParts('airmonitors', note('airmonitors'))!.limits.join(' ')).toContain('a point does not mean it works')
  })
  it('leaves a note whole when the layer is not listed or its note has changed', () => {
    expect(noteParts('dams', note('dams'))).toBeNull()
    expect(noteParts('watertests', `${note('watertests')} A new sentence.`)).toBeNull()
  })
})
