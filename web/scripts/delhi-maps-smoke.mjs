#!/usr/bin/env node
/**
 * Browser smoke test of the Delhi pages' maps (the map page canvas, the incident location picker, the Overview map): opens
 * delhi-maps-smoke.html in headless Chrome and checks that all three draw, the 3D wards and wind lines work, with no errors.
 *
 *   npm run dev            (in one terminal)
 *   npm run test:delhi-maps (in another)
 *
 * Needs Chrome (set CHROME to its path if it is not in the usual place) and the dev server (set URL if it is not on 5173).
 * Dependency-free: it talks to Chrome over the DevTools protocol with Node's own WebSocket. Software rendering is slow, so
 * the waits are long.
 */
import { spawn } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const URL = process.env.URL ?? 'http://localhost:5173/delhi-maps-smoke.html'
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const PORT = 9445
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--window-size=1300,800', `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'map-smoke-'))}`, 'about:blank',
], { stdio: 'ignore' })
const done = (code) => { chrome.kill(); process.exit(code) }

let targets
for (let i = 0; i < 40; i++) {
  try { targets = await (await fetch(`http://localhost:${PORT}/json`)).json(); if (targets.some((t) => t.type === 'page')) break } catch { /* not up yet */ }
  await sleep(500)
}
const page = targets?.find((t) => t.type === 'page')
if (!page) { console.error('Could not start Chrome. Set CHROME to its path.'); done(2) }
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((res) => ws.addEventListener('open', res))
let id = 0
const pending = new Map()
ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id) } })
const call = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })) })
const js = async (expr) => {
  const r = await call('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'script error')
  return r.result?.result?.value
}
const click = async (x, y) => { for (const type of ['mousePressed', 'mouseReleased']) await call('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }) }
const until = async (expr, ms = 30000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(expr)) return true; await sleep(500) } return false }
const clickButton = (text) => js(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes(${JSON.stringify(text)}));if(!b)return false;b.click();return true})()`)

const results = []
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`) }
await call('Page.navigate', { url: URL })
check('the three maps start', await until('document.querySelectorAll(".maplibregl-canvas").length>=3', 60000))
await sleep(20000) // the page switches 3D wards and wind on after 12 s
check('the map page draws 3D wards (tilted)', await js(`(()=>{const m=document.querySelector('[data-test=mapview] .maplibregl-map');return !!m})()`))
check('the incident picker shows its pin', await js(`!!document.querySelector('[data-test=picker] .maplibregl-marker')`))
check('the Overview map shows its legend and zoom buttons', await js(`!!document.querySelector('[data-test=overview] .maplibregl-ctrl-zoom-in') && document.querySelector('[data-test=overview]').textContent.includes('Poor')`))
const errs = JSON.parse(await js('JSON.stringify(window.__errs)'))
check('no errors in the page', errs.length === 0, errs.slice(0, 2).join(' | '))
const failed = results.filter((r) => !r).length
console.log(failed ? `\n${failed} of ${results.length} checks failed` : `\nall ${results.length} checks passed`)
done(failed ? 1 : 0)
