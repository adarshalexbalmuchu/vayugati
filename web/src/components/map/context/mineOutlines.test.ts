import { describe, expect, it } from 'vitest'
import coalRaw from '../../../../public/city-packs/jharkhand/coalmines.geojson?raw'
import coalOutlinesRaw from '../../../../public/city-packs/jharkhand/coaloutlines.geojson?raw'
import boundsRaw from '../../../../public/city-packs/jharkhand/coalboundaries.geojson?raw'
import ironRaw from '../../../../public/city-packs/jharkhand/ironmines.geojson?raw'
import ironOutlinesRaw from '../../../../public/city-packs/jharkhand/ironoutlines.geojson?raw'
import coalPlantRaw from '../../../../public/city-packs/jharkhand/coalplants.geojson?raw'
import coalPlantOutlinesRaw from '../../../../public/city-packs/jharkhand/coalplantoutlines.geojson?raw'
import steelRaw from '../../../../public/city-packs/jharkhand/steelplants.geojson?raw'
import steelOutlinesRaw from '../../../../public/city-packs/jharkhand/steelplantoutlines.geojson?raw'
import cementRaw from '../../../../public/city-packs/jharkhand/cementplants.geojson?raw'
import cementOutlinesRaw from '../../../../public/city-packs/jharkhand/cementplantoutlines.geojson?raw'
import renewableRaw from '../../../../public/city-packs/jharkhand/renewables.geojson?raw'
import renewableOutlinesRaw from '../../../../public/city-packs/jharkhand/renewableoutlines.geojson?raw'
import yardRaw from '../../../../public/city-packs/jharkhand/brickyards.geojson?raw'
import yardOutlinesRaw from '../../../../public/city-packs/jharkhand/brickyardoutlines.geojson?raw'
import { sitesOf } from './popups'

type FC = { features: { properties: Record<string, unknown> }[] }
const read = (raw: string) => (JSON.parse(raw) as FC).features.map((f) => f.properties)

describe('mines and plants drawn as outlines', () => {
  it.each([
    ['coal', coalRaw, [coalOutlinesRaw, boundsRaw]],
    ['iron', ironRaw, [ironOutlinesRaw]],
    ['coal power', coalPlantRaw, [coalPlantOutlinesRaw]],
    ['steel', steelRaw, [steelOutlinesRaw]],
    ['cement', cementRaw, [cementOutlinesRaw]],
    ['solar and hydro', renewableRaw, [renewableOutlinesRaw]],
  ])('every %s site without a marker is listed on an outline, so none disappears', (_, mines, outlines) => {
    const listed = new Set(outlines.flatMap((raw) => read(raw).flatMap((p) => sitesOf(p).map((m) => m.id))))
    for (const p of read(mines)) expect(listed.has(p.id), String(p.name)).toBe(p.has_outline === true)
  })

  it('never gives a planned mine or plant an outline', () => {
    for (const p of [...read(coalRaw), ...read(ironRaw), ...read(steelRaw)]) if (['Proposed', 'Shelved', 'Planned'].includes(String(p.status))) expect(p.has_outline).toBeUndefined()
  })

  it('has an outline for every mapped brick yard', () => {
    expect(read(yardOutlinesRaw).length).toBe(read(yardRaw).length)
  })

  it('reads the list the map hands over as text', () => {
    expect(sitesOf({ mines: '[{"id":"M1"}]' })).toEqual([{ id: 'M1' }])
    expect(sitesOf({})).toEqual([])
  })
})
