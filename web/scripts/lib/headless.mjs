/**
 * One way to start headless Chrome for the browser tests, so that no test can leave one running.
 *
 *  - Chrome runs in its own process group and the whole group is killed at the end: Chrome's renderer and GPU helpers go with it
 *    (killing only the main process left them behind, using the CPU for hours).
 *  - It is cleaned up on every way out: normal end, a failed check, an error, Ctrl-C, a terminal closing (SIGINT, SIGTERM, SIGHUP), and a
 *    watchdog timeout (BROWSER_TEST_TIMEOUT_MS, default per test). A run killed too hard to clean up after itself (SIGKILL) is cleaned up by
 *    the next run, which finds its record in RUNS and kills what it left.
 *  - Only one browser test runs at a time: a second one waits for the first (set ALLOW_PARALLEL_BROWSER_TESTS=1 to skip the wait). Each takes
 *    several cores for minutes, and they used to be able to start together.
 *  - The debugging port is chosen by Chrome (port 0), so two runs can never talk to each other's browser.
 *  - Graphics: on an Apple Silicon Mac the GPU is used through ANGLE's Metal backend, as a real visitor's browser does; elsewhere, or with
 *    SMOKE_GL=swiftshader, the software renderer. SMOKE_GL=metal forces the GPU. 'none' (no WebGL) is for pages that do not draw a map.
 */
import { spawn, execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { arch, platform, tmpdir } from 'node:os'
import { join } from 'node:path'

const PREFIX = 'vayugati-smoke-'
const ROOT = join(tmpdir(), 'vayugati-browser-tests')
const RUNS = join(ROOT, 'runs')
const LOCK = join(ROOT, 'lock')
const CHROME_PATH = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const alive = (pid) => { try { process.kill(pid, 0); return true } catch (e) { return e.code === 'EPERM' } }
const commandOf = (pid) => { try { return execFileSync('ps', ['-p', String(pid), '-o', 'command='], { encoding: 'utf8' }) } catch { return '' } }

/** Kill a Chrome run's whole process group, but only if the group leader still looks like our Chrome (a reused pid is left alone). */
function killGroup(pgid) {
  if (!pgid || !commandOf(pgid).includes(PREFIX)) return
  for (const sig of ['SIGTERM', 'SIGKILL']) {
    try { process.kill(-pgid, sig) } catch { /* already gone */ }
    if (sig === 'SIGTERM') { const t = Date.now(); while (Date.now() - t < 1500 && alive(pgid)) { try { execFileSync('sleep', ['0.1']) } catch { /* */ } } }
  }
}

/** Kill what runs that died without cleaning up left behind. Returns how many were found. */
export function sweepStaleRuns() {
  if (!existsSync(RUNS)) return 0
  let n = 0
  for (const f of readdirSync(RUNS)) {
    try {
      const rec = JSON.parse(readFileSync(join(RUNS, f), 'utf8'))
      if (alive(rec.owner)) continue
      killGroup(rec.pgid)
      if (rec.dir) rmSync(rec.dir, { recursive: true, force: true })
      rmSync(join(RUNS, f), { force: true })
      n++
    } catch { rmSync(join(RUNS, f), { force: true }) }
  }
  return n
}

async function acquireLock(name) {
  if (process.env.ALLOW_PARALLEL_BROWSER_TESTS === '1') return () => {}
  mkdirSync(ROOT, { recursive: true })
  const waitMs = Number(process.env.BROWSER_TEST_LOCK_WAIT_MS ?? 30 * 60_000)
  const start = Date.now()
  let told = false
  for (;;) {
    try {
      mkdirSync(LOCK) // atomic: fails if it exists
      writeFileSync(join(LOCK, 'owner'), JSON.stringify({ pid: process.pid, name }))
      return () => rmSync(LOCK, { recursive: true, force: true })
    } catch {
      let holder = null
      try { holder = JSON.parse(readFileSync(join(LOCK, 'owner'), 'utf8')) } catch { /* being written */ }
      if (holder && !alive(holder.pid)) { rmSync(LOCK, { recursive: true, force: true }); continue } // its run died
      if (!told) { console.error(`Waiting for another browser test to finish (${holder?.name ?? 'unknown'}, pid ${holder?.pid ?? '?'}). Only one runs at a time.`); told = true }
      if (Date.now() - start > waitMs) { console.error('Gave up waiting for the other browser test.'); process.exit(3) }
      await sleep(1000)
    }
  }
}

function glFlags(mode) {
  const want = process.env.SMOKE_GL ?? mode ?? 'auto'
  if (want === 'none') return { name: 'none', flags: ['--disable-gpu'] }
  const gpu = want === 'metal' || (want === 'auto' && platform() === 'darwin' && arch() === 'arm64')
  return gpu
    ? { name: 'metal', flags: ['--use-gl=angle', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'] }
    : { name: 'swiftshader', flags: ['--disable-gpu-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }
}

/**
 * Start headless Chrome. Returns { port, done(code), gl }: `done` stops Chrome, removes its temp profile, frees the lock and exits.
 * opts: name (for messages), size 'W,H', timeoutMs (watchdog), gl ('auto' | 'metal' | 'swiftshader' | 'none').
 */
export async function launchChrome({ name, size = '1300,800', timeoutMs = 15 * 60_000, gl = 'auto' }) {
  const swept = sweepStaleRuns()
  if (swept) console.error(`Cleaned up ${swept} browser run(s) left behind by an earlier test.`)
  const unlock = await acquireLock(name)
  mkdirSync(RUNS, { recursive: true })
  const dir = mkdtempSync(join(tmpdir(), `${PREFIX}${name}-`))
  const mode = glFlags(gl)
  const chrome = spawn(CHROME_PATH, [
    '--headless=new', ...mode.flags, '--no-first-run', '--disable-extensions', `--window-size=${size}`, '--remote-debugging-port=0', `--user-data-dir=${dir}`, 'about:blank',
  ], { stdio: 'ignore', detached: true }) // detached: its own process group, so the group can be killed as one
  const record = join(RUNS, `${process.pid}.json`)
  writeFileSync(record, JSON.stringify({ owner: process.pid, pgid: chrome.pid, dir }))

  let finished = false
  const cleanup = () => {
    if (finished) return
    finished = true
    killGroup(chrome.pid)
    try { rmSync(dir, { recursive: true, force: true }) } catch { /* */ }
    rmSync(record, { force: true })
    unlock()
  }
  const done = (code) => { cleanup(); process.exit(code) }
  process.on('exit', cleanup)
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { console.error(`\n${name}: ${sig}, stopping the browser`); done(130) })
  process.on('uncaughtException', (e) => { console.error(e); done(1) })
  process.on('unhandledRejection', (e) => { console.error(e); done(1) })
  const limit = Number(process.env.BROWSER_TEST_TIMEOUT_MS ?? timeoutMs)
  setTimeout(() => { console.error(`\n${name}: timed out after ${Math.round(limit / 1000)} s, stopping the browser`); done(124) }, limit).unref()

  // Chrome writes the port it chose to <profile>/DevToolsActivePort
  let port = 0
  for (let i = 0; i < 80 && !port; i++) {
    try { port = Number(readFileSync(join(dir, 'DevToolsActivePort'), 'utf8').split('\n')[0]) } catch { /* not up yet */ }
    if (!port) await sleep(250)
  }
  if (!port) { console.error('Could not start Chrome. Set CHROME to its path.'); done(2) }
  console.error(`${name}: headless Chrome on port ${port}, graphics: ${mode.name}`)
  return { port, done, gl: mode.name }
}
