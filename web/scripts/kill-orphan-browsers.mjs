#!/usr/bin/env node
/** Stop any headless Chrome left behind by a browser test that died without cleaning up (`npm run test:browser:clean`). Safe to run any time:
 *  it only touches Chrome started by these tests (profile folder vayugati-smoke-...), and never a run that is still going. */
import { execFileSync } from 'node:child_process'
import { sweepStaleRuns } from './lib/headless.mjs'

const swept = sweepStaleRuns()
// Chrome started by an older version of these scripts left no record: find it by its profile folder and its parent being gone (pid 1)
let old = 0
try {
  const rows = execFileSync('ps', ['-axo', 'pid=,ppid=,command='], { encoding: 'utf8' }).split('\n')
  for (const row of rows) {
    const m = row.trim().match(/^(\d+)\s+(\d+)\s+(.*)$/)
    if (!m || m[2] !== '1' || !m[3].includes('--headless') || !/user-data-dir=\S*(map-smoke|tools-smoke|cover-smoke|req-profile|citizen-smoke|sat-|vayugati-smoke)-/.test(m[3])) continue
    try { process.kill(-Number(m[1]), 'SIGKILL') } catch { try { process.kill(Number(m[1]), 'SIGKILL') } catch { /* gone */ } }
    old++
  }
} catch { /* no ps */ }
console.log(`Stopped ${swept} recorded and ${old} unrecorded leftover browser run(s).`)
