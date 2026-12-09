#!/usr/bin/env node
/** Every browser test, one after another (never together): `npm run test:browser`. Set BASE to the dev server (default http://localhost:5173; it
 *  must run without a map key). SUITES=map,phone limits which run. Carries on after a failure and reports them all at the end. */
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const BASE = (process.env.BASE ?? 'http://localhost:5173').replace(/\/$/, '')
const here = dirname(fileURLToPath(import.meta.url))
const ALL = [
  ['map', 'map-smoke.mjs', '/map-smoke.html'],
  ['phone', 'phone-smoke.mjs', '/map-smoke.html'],
  ['stack', 'stack-smoke.mjs', '/map-smoke.html'],
  ['tools', 'tools-smoke.mjs', '/command'],
  ['cover', 'cover-smoke.mjs', '/map-smoke.html'],
]
const only = process.env.SUITES?.split(',')
const failed = []
for (const [name, file, path] of ALL) {
  if (only && !only.includes(name)) continue
  console.log(`\n=== ${name} ===`)
  const r = spawnSync(process.execPath, [join(here, file)], { stdio: 'inherit', env: { ...process.env, URL: `${BASE}${path}` } })
  if (r.status !== 0) failed.push(`${name} (exit ${r.status ?? r.signal})`)
}
console.log(failed.length ? `\nFAILED: ${failed.join(', ')}` : '\nAll browser tests passed.')
process.exit(failed.length ? 1 : 0)
