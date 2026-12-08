import { describe, expect, it } from 'vitest'
import { DEFAULT_CONTEXT_VISIBLE } from './contextLayers'
import { allOff } from './airSceneDrape'
import { slabLegend, slabSources, type LegendInput } from './airSceneLegend'

const base: LegendInput = {
  layers: allOff(),
  keys: ['districts', 'landcover', 'majorrivers', 'airmonitors', 'coalmines', 'roads'],
  landcover: [{ label: 'Tree cover', color: '#006400' }],
  ground: 'aerial',
  no2Year: null,
  windOn: false,
  traced: false,
  timeScale: 400,
}
const titles = (i: LegendInput) => slabLegend(i).map((s) => s.title)

describe('slab legend', () => {
  it('always names the ground picture, and nothing else when no layer is on', () => {
    expect(titles(base)).toEqual(['Ground'])
    expect(slabLegend(base)[0].items[0].label).toBe('Aerial picture (Esri), sharpest when close; dates vary')
  })

  it('lists a section for each layer that is on, in the slab list order, with the map’s own symbols', () => {
    const s = slabLegend({ ...base, layers: { ...allOff(), roads: true, majorrivers: true } })
    expect(s.map((x) => x.title)).toEqual(['Ground', 'Major rivers (India-WRIS)', 'Main roads'])
    expect(s[1].items[0]).toMatchObject({ shape: 'line', color: '#1D6FB8' })
  })

  it('does not list layers that are off or that the slab does not use', () => {
    const s = slabLegend({ ...base, layers: { ...DEFAULT_CONTEXT_VISIBLE, forestloss: true, satellite: true } })
    expect(s.some((x) => x.title.includes('Tree cover loss'))).toBe(false)
    expect(s.some((x) => x.title === 'Satellite imagery')).toBe(false)
  })

  it('takes land cover classes from its own metadata', () => {
    const s = slabLegend({ ...base, layers: { ...allOff(), landcover: true } })
    expect(s[1].items).toEqual([{ shape: 'area', color: '#006400', label: 'Tree cover' }])
  })

  it('explains the raised cubes and pins only while their layers are on', () => {
    expect(titles({ ...base, layers: { ...allOff(), districts: true } })).not.toContain('Raised on the slab')
    const s = slabLegend({ ...base, layers: { ...allOff(), coalmines: true, airmonitors: true } })
    const raised = s.find((x) => x.title === 'Raised on the slab')
    expect(raised?.items.map((x) => x.shape)).toEqual(['cube', 'pin', 'pin'])
  })

  it('states the smoke speed the visitor chose', () => {
    const label = (timeScale: number) => slabLegend({ ...base, windOn: true, timeScale }).find((s) => s.title === 'Wind flow')?.items[0].label
    expect(label(100)).toContain('(shown about 100 times faster)')
    expect(label(1)).toContain('(shown at the speed of that wind)')
  })

  it('adds the wind streaks, the water trace, the NO2 scale and the height colours when they are shown', () => {
    expect(titles({ ...base, windOn: true, traced: true })).toEqual(['Ground', 'Wind flow', 'Water trace'])
    const g = slabLegend({ ...base, ground: '2020', no2Year: '2023' })[0].items
    expect(g.map((x) => x.shape)).toEqual(['none', 'ramp'])
    expect(g[0].label).toBe('Satellite picture: Landsat 2020, about 90 m')
    expect(slabLegend({ ...base, ground: 'colours' })[0].items[0].label).toContain('Ground height')
  })
})

describe('slab sources', () => {
  const src = { layers: allOff(), ground: 'aerial', no2Year: null, windOn: false, traced: false }

  it('names only the ground shape and the Esri picture when no layer is on', () => {
    const s = slabSources(src)
    expect(s).toHaveLength(2)
    expect(s[0]).toContain('FABDEM')
    expect(s[1]).toContain('Esri')
  })

  it('names Landsat for a year picture, and nothing for the picture when the ground is coloured by height', () => {
    expect(slabSources({ ...src, ground: '2020' }).some((x) => x.includes('Landsat'))).toBe(true)
    expect(slabSources({ ...src, ground: 'colours' })).toHaveLength(1)
  })

  it('adds the sources of the layers that are on, each once, and nothing for layers that are off', () => {
    const s = slabSources({ ...src, layers: { ...allOff(), majorrivers: true, basins: true, places: true } })
    expect(s.filter((x) => x === 'India-WRIS')).toHaveLength(1)
    expect(s).toContain('Census of India 2011')
    expect(s.some((x) => x.includes('Global Energy Monitor'))).toBe(false)
    expect(s.some((x) => x.includes('Open-Meteo'))).toBe(false)
  })

  it('adds the wind, NO2 and water trace sources only while they are shown', () => {
    const s = slabSources({ ...src, windOn: true, no2Year: '2023', traced: true })
    expect(s.some((x) => x.includes('Open-Meteo'))).toBe(true)
    expect(s.some((x) => x.includes('Sentinel-5P') && x.includes('2023'))).toBe(true)
    expect(s.some((x) => x.endsWith('water trace'))).toBe(true)
  })
})
