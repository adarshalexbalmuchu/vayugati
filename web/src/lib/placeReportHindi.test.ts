import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { HI } from './i18n/hi'

describe('the report for a town or a village in Hindi', () => {
  it('has Hindi for every fixed sentence and label it says', () => {
    const src = readFileSync('src/lib/placeReport.ts', 'utf8')
    const keys = [...new Set([...src.matchAll(/say\(\s*'((?:[^'\\]|\\.)*)'/g)].map((m) => m[1].replace(/\\'/g, "'")))]
    expect(keys.length).toBeGreaterThan(50)
    const missing = keys.filter((k) => HI[k] == null)
    expect(missing.join(' / ')).toBe('')
  })
})
