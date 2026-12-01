/**
 * Words said in the language asked for, for what the page translator leaves alone (the report). The key is the English; values go in
 * for {braces}. The Hindi is in hi.ts with all the rest.
 */
import { HI } from './hi'
import type { Lang } from './translate'

export type Say = (text: string, values?: Record<string, string | number>) => string

export function sayIn(lang: Lang): Say {
  return (text, values) => {
    let out = lang === 'hi' ? (HI[text] ?? text) : text
    for (const [key, value] of Object.entries(values ?? {})) out = out.split(`{${key}}`).join(String(value))
    return out
  }
}

export const english: Say = sayIn('en')
