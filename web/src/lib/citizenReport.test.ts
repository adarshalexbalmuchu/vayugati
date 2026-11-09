import { describe, expect, it } from 'vitest'
import { REPORT_CATEGORIES, STAGES, ago, composeDescription, referenceCode, reportProblems, reportStage } from './citizenReport'

describe('citizen report rules', () => {
  it('writes the chosen type in front of what the citizen wrote', () => {
    expect(composeDescription('open_burning', '  Garbage fire behind the market  ')).toBe('Burning: Garbage fire behind the market')
    expect(composeDescription(null, 'text')).toBe('text')
  })

  it('offers only types the database knows', () => {
    const known = ['construction_dust', 'road_dust', 'open_burning', 'industrial', 'vehicular', 'waste', 'other']
    expect(REPORT_CATEGORIES.map((c) => c.key).sort()).toEqual([...known].sort())
  })

  it('says in plain words what is missing, and never requires a location', () => {
    expect(reportProblems({ category: null, text: '', hasLocation: false })).toHaveLength(2)
    expect(reportProblems({ category: 'waste', text: 'Waste is burning near the school', hasLocation: false })).toEqual([])
    expect(reportProblems({ category: 'waste', text: 'x'.repeat(601), hasLocation: true })[0]).toMatch(/under 600/)
  })

  it('makes a reference code a citizen can quote', () => {
    expect(referenceCode(42)).toBe('VG-000042')
    expect(referenceCode(1234567)).toBe('VG-1234567')
  })

  it('has one five-stage line', () => {
    expect(STAGES).toHaveLength(5)
  })

  it('uses the incident status when there is one, the report status when not', () => {
    expect(reportStage('submitted').index).toBe(0)
    expect(reportStage('verified').label).toBe('Being checked')
    expect(reportStage('acted').index).toBe(2)
    expect(reportStage('resolved').label).toBe('Closed')
    expect(reportStage('submitted', 'evidence_gathering').index).toBe(1)
    expect(reportStage('acted', 'verifying').label).toBe('Result being checked')
    expect(reportStage('submitted', 'closed').index).toBe(4)
    expect(reportStage('submitted', 'unknown_status').index).toBe(0)
  })

  it('shows a rejected report as stopped, with a way forward, and never as a stage', () => {
    const s = reportStage('rejected', 'in_progress')
    expect(s.index).toBe(-1)
    expect(s.tone).toBe('stopped')
    expect(s.next).toMatch(/new report/)
  })

  it('every stage says what happens next and never promises a time', () => {
    for (let i = 0; i < 5; i++) {
      const s = reportStage('submitted', ['detected', 'under_review', 'routed', 'verifying', 'closed'][i])
      expect(s.next.length).toBeGreaterThan(20)
      expect(s.next).not.toMatch(/\b(within|hours|days|by tomorrow)\b/i)
    }
  })

  it('says how long ago in whole units', () => {
    const now = new Date('2026-11-10T12:00:00Z').getTime()
    expect(ago('2026-11-10T11:59:30Z', now)).toBe('just now')
    expect(ago('2026-11-10T11:15:00Z', now)).toBe('45 minutes ago')
    expect(ago('2026-11-10T09:00:00Z', now)).toBe('3 hours ago')
    expect(ago('2026-11-09T10:00:00Z', now)).toBe('yesterday')
    expect(ago('2026-11-05T10:00:00Z', now)).toBe('5 days ago')
    expect(ago(null, now)).toBe('')
  })
})
