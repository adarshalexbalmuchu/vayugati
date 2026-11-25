import { describe, expect, it } from 'vitest'
import { describe as say, parseCommand, type CommandContext } from './airSceneCommands'

const ctx: CommandContext = {
  years: ['2000', '2005', '2010', '2015', '2020', '2025'],
  no2Years: ['2019', '2020', '2021', '2022', '2023', '2024', '2025'],
  areas: [
    { slug: 'belt', name: 'Dhanbad–Jharia belt (detailed box)' },
    { slug: 'dhanbad', name: 'Dhanbad' },
    { slug: 'ranchi', name: 'Ranchi' },
    { slug: 'pashchimi-singhbhum', name: 'Pashchimi Singhbhum' },
    { slug: 'purbi-singhbhum', name: 'Purbi Singhbhum' },
    { slug: 'saraikela-kharsawan', name: 'Saraikela-Kharsawan' },
    { slug: 'kodarma', name: 'Kodarma' },
  ],
  places: [
    { name: 'Dhanbad', lng: 86.43, lat: 23.8, pop: 1195298 },
    { name: 'Ranchi', lng: 85.33, lat: 23.37, pop: 1073427 },
    { name: 'Bokaro Steel City', lng: 86.15, lat: 23.67, pop: 413934 },
  ],
}

const one = (t: string) => parseCommand(t, ctx).actions

describe('command box', () => {
  it('opens a district by name', () => {
    expect(one('show Ranchi')).toEqual([{ type: 'area', slug: 'ranchi', name: 'Ranchi' }])
    expect(one('go to dhanbad')).toEqual([{ type: 'area', slug: 'dhanbad', name: 'Dhanbad' }])
  })

  it('knows other spellings', () => {
    expect(one('open west singhbhum')[0]).toMatchObject({ slug: 'pashchimi-singhbhum' })
    expect(one('east singhbhum')[0]).toMatchObject({ slug: 'purbi-singhbhum' })
    expect(one('koderma')[0]).toMatchObject({ slug: 'kodarma' })
    expect(one('seraikela')[0]).toMatchObject({ slug: 'saraikela-kharsawan' })
    expect(one('jharia')[0]).toMatchObject({ slug: 'belt' })
  })

  it('changes the ground picture', () => {
    expect(one('satellite 2005')).toEqual([{ type: 'ground', mode: '2005', label: 'Satellite, 2005' }])
    expect(one('2000')[0]).toMatchObject({ type: 'ground', mode: '2000' })
    expect(one('colours')[0]).toMatchObject({ mode: 'colours' })
    expect(one('show satellite')[0]).toMatchObject({ mode: '2025' })
    expect(one('sharp')[0]).toMatchObject({ mode: 'sharp' })
    expect(one('show sentinel')[0]).toMatchObject({ mode: 'sharp' })
  })

  it('turns map layers on and off', () => {
    expect(one('show monitors')[0]).toMatchObject({ type: 'layer', key: 'airmonitors', on: true })
    expect(one('mines')[0]).toMatchObject({ key: 'coalmines', on: true })
    expect(one('show roads')[0]).toMatchObject({ key: 'roads', on: true })
    expect(one('rivers off')[0]).toMatchObject({ key: 'majorrivers', on: false })
    expect(one('hide coal power plants')[0]).toMatchObject({ key: 'coalplants', on: false }) // not "mines" or "coal"
    expect(one('show surface water')[0]).toMatchObject({ key: 'surfacewater', on: true })
    expect(one('population')[0]).toMatchObject({ key: 'population', on: true })
    expect(one('hide all layers')).toEqual([{ type: 'layers_off' }])
  })

  it('switches the wind and the water trace', () => {
    expect(one('wind on')).toEqual([{ type: 'wind', on: true }])
    expect(one('hide wind')).toEqual([{ type: 'wind', on: false }])
    expect(one('follow water')).toEqual([{ type: 'follow', on: true }])
  })

  it('sets the stretch within 1 to 8', () => {
    expect(one('stretch 3')[0]).toEqual({ type: 'stretch', value: 3 })
    expect(one('hills x20')[0]).toEqual({ type: 'stretch', value: 8 })
    expect(one('stretch 0')[0]).toEqual({ type: 'stretch', value: 1 })
  })

  it('resets the view', () => {
    expect(one('reset view')).toEqual([{ type: 'reset' }])
  })

  it('takes several commands at once, in order', () => {
    const r = parseCommand('show Ranchi, satellite 2000 and hide roads', ctx)
    expect(r.actions.map((a) => a.type)).toEqual(['area', 'ground', 'layer'])
    expect(r.unknown).toEqual([])
  })

  it('says what it did not understand instead of guessing', () => {
    const r = parseCommand('show Ranchi, simulate a fire', ctx)
    expect(r.actions).toHaveLength(1)
    expect(r.unknown).toEqual(['simulate a fire'])
    expect(parseCommand('banana', ctx).actions).toEqual([])
  })

  it('describes what happened in plain words', () => {
    expect(say(one('show Ranchi and hide roads'))).toBe('Showing Ranchi · Main roads off')
  })

  it('cuts a circle around a town, with the size said or 10 km, kept between 2 and 30 km', () => {
    expect(one('circle 5 km around Dhanbad')).toEqual([{ type: 'circle', lat: 23.8, lon: 86.43, km: 5, name: 'Dhanbad' }])
    expect(one('15 km around ranchi')).toEqual([{ type: 'circle', lat: 23.37, lon: 85.33, km: 15, name: 'Ranchi' }])
    expect(one('circle around Bokaro Steel City')[0]).toMatchObject({ type: 'circle', km: 10 })
    expect(one('circle 900 km around Dhanbad')[0]).toMatchObject({ km: 30 })
    expect(one('circle 12.5 km around Dhanbad')[0]).toMatchObject({ km: 12.5 })
    expect(one('circle 2.5 km around Ranchi. hide roads')).toHaveLength(2)
    expect(say(one('circle 5 km around Dhanbad'))).toBe('Cutting a 5 km circle around Dhanbad')
  })

  it('does not guess a circle when the town is not known', () => {
    expect(one('circle 5 km around Atlantis')).toEqual([])
  })

  it('puts satellite NO2 of a year on the ground, or takes it off', () => {
    expect(one('show no2 2022')).toEqual([{ type: 'no2', year: '2022' }])
    expect(one('nitrogen dioxide')).toEqual([{ type: 'no2', year: '2025' }])
    expect(one('hide no2')).toEqual([{ type: 'no2', year: null }])
    expect(say(one('no2 2023'))).toBe('Satellite NO₂ 2023 on the ground')
    // a plain year still means the photograph
    expect(one('satellite 2020')).toEqual([{ type: 'ground', mode: '2020', label: 'Satellite, 2020' }])
  })
})
