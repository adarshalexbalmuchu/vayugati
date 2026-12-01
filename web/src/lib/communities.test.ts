import { describe, expect, it } from 'vitest'
import profilesRaw from '../../public/city-packs/jharkhand/district_profiles.json?raw'
import { districtsOfGroup, findGroup, groupAnswer, groupsOf, type GroupsDoc } from './communities'

const doc = JSON.parse(profilesRaw) as GroupsDoc & { districts: Record<string, { st_2011: number; sc_2011: number }> }

describe('named Scheduled Tribes and Scheduled Castes', () => {
  it('lists 32 tribes and 22 castes for the state, largest first, as the Census publishes them', () => {
    expect(groupsOf(doc, null, 'st')).toHaveLength(32)
    expect(groupsOf(doc, null, 'sc')).toHaveLength(22)
    expect(groupsOf(doc, null, 'st')[0]).toEqual(['Santal', 2754723])
    expect(groupsOf(doc, null, 'sc')[0]).toEqual(['Chamar, Mochi', 1008507])
  })

  it('never lets a district’s named groups add up to more than its total', () => {
    for (const [name, d] of Object.entries(doc.districts)) {
      for (const kind of ['st', 'sc'] as const) {
        const list = groupsOf(doc, name, kind)
        expect(list.length, `${name} ${kind}`).toBeGreaterThan(0)
        expect(list.reduce((a, [, n]) => a + n, 0)).toBeLessThanOrEqual(d[`${kind}_2011`])
      }
    }
  })

  it('knows a group by the ways its name is typed', () => {
    for (const q of ['Santal', 'santhal', 'Santals', 'SANTHALS']) expect(findGroup(doc, q)).toEqual({ kind: 'st', name: 'Santal' })
    expect(findGroup(doc, 'Mundas')).toEqual({ kind: 'st', name: 'Munda, Patar' })
    expect(findGroup(doc, 'Ho')).toEqual({ kind: 'st', name: 'Ho' })
    expect(findGroup(doc, 'mochi')).toEqual({ kind: 'sc', name: 'Chamar, Mochi' })
    expect(findGroup(doc, 'Brahmin')).toBeNull()
  })

  it('answers by district, by group, and says when there is nothing', () => {
    const khunti = groupAnswer(doc, { kind: 'st', district: 'Khunti' })
    expect(Array.isArray(khunti) && khunti[0].title).toBe('Scheduled Tribes in Khunti, 2011')
    const santal = groupAnswer(doc, { name: 'Santhal' })
    expect(Array.isArray(santal) && santal[0].rows[0].district).toBe(districtsOfGroup(doc, 'st', 'Santal', 1)[0].district)
    expect(groupAnswer(doc, { name: 'Brahmin' })).toContain('no Scheduled Tribe or Scheduled Caste called Brahmin')
    const sent = groupAnswer(doc, { kind: '', district: '', name: '' }) // what the server sends for the state
    expect(Array.isArray(sent) && sent.map((a) => a.rows.length)).toEqual([32, 22])
    const both = groupAnswer(doc, {})
    expect(Array.isArray(both) && both.map((a) => a.rows.length)).toEqual([32, 22])
  })
})
