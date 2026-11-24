import { describe, expect, it } from 'vitest'
import { describe as say, parseCommand, type CommandContext } from './airSceneCommands'

const ctx: CommandContext = {
  years: ['2000', '2005', '2010', '2015', '2020', '2025'],
  areas: [
    { slug: 'belt', name: 'Dhanbad–Jharia belt (detailed box)' },
    { slug: 'dhanbad', name: 'Dhanbad' },
    { slug: 'ranchi', name: 'Ranchi' },
    { slug: 'pashchimi-singhbhum', name: 'Pashchimi Singhbhum' },
    { slug: 'purbi-singhbhum', name: 'Purbi Singhbhum' },
    { slug: 'saraikela-kharsawan', name: 'Saraikela-Kharsawan' },
    { slug: 'kodarma', name: 'Kodarma' },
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

  it('turns layers on and off', () => {
    expect(one('hide wind')[0]).toMatchObject({ type: 'layer', key: 'wind', on: false })
    expect(one('turn off mixing height')[0]).toMatchObject({ key: 'lid', on: false })
    expect(one('show monitors')[0]).toMatchObject({ key: 'monitors', on: true })
    expect(one('mines')[0]).toMatchObject({ key: 'mines', on: true })
    expect(one('hide mine areas')[0]).toMatchObject({ key: 'leases', on: false }) // not "mines"
    expect(one('rivers off')[0]).toMatchObject({ key: 'lines', on: false })
  })

  it('sets the stretch within 1 to 8', () => {
    expect(one('stretch 3')[0]).toEqual({ type: 'stretch', value: 3 })
    expect(one('hills x20')[0]).toEqual({ type: 'stretch', value: 8 })
    expect(one('stretch 0')[0]).toEqual({ type: 'stretch', value: 1 })
  })

  it('plays, pauses and resets', () => {
    expect(one('play')).toEqual([{ type: 'play', on: true }])
    expect(one('pause')).toEqual([{ type: 'play', on: false }])
    expect(one('reset view')).toEqual([{ type: 'reset' }])
  })

  it('takes several commands at once, in order', () => {
    const r = parseCommand('show Ranchi, satellite 2000 and hide wind', ctx)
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
    expect(say(one('show Ranchi, hide wind'.replace(', ', ' and ')))).toBe('Showing Ranchi · Wind streaks off')
  })
})
