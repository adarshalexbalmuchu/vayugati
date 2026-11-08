#!/usr/bin/env node
/**
 * Phone-size test of the Jharkhand map (390 x 844, touch, 2 CPU cores): in each state (start, 3D, a district, the assistant, a
 * water trace) the panels must not overlap each other or leave the screen; Light 3D starts on; every control has a name;
 * touch targets are listed (under 24 px). Opens map-smoke.html in headless Chrome.
 *
 *   npm run dev            (in one terminal)
 *   npm run test:phone     (in another)
 *
 * Needs Chrome (set CHROME to its path if it is not in the usual place) and the dev server (set URL if it is not on 5173).
 * Dependency-free: it talks to Chrome over the DevTools protocol with Node's own WebSocket. Software rendering is slow, so
 * the waits are long.
 */
import { spawn } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const URL = process.env.URL ?? 'http://localhost:5173/map-smoke.html'
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const PORT = 9446
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--window-size=390,844', `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'map-smoke-'))}`, 'about:blank',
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
await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
await call('Emulation.setHardwareConcurrencyOverride', { hardwareConcurrency: 2 })
await call('Network.enable')
await call('Page.navigate', { url: URL })
await until('!!window.__map && !!window.__map.getSource && !!window.__map.getSource("ctx-state")', 60000)
await sleep(3000)

// boxes of the things that must not sit on top of each other
const boxes = () => js(`(()=>{
  const q=(sel)=>{const e=document.querySelector(sel);if(!e)return null;const r=e.getBoundingClientRect();const cs=getComputedStyle(e);if(cs.display==='none'||r.width===0)return null;return [Math.round(r.left),Math.round(r.top),Math.round(r.right),Math.round(r.bottom)]};
  const btn=(txt)=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes(txt)&&!x.closest('[class*="max-h-[60svh]"]'));if(!b)return null;const r=b.getBoundingClientRect();return r.width? [Math.round(r.left),Math.round(r.top),Math.round(r.right),Math.round(r.bottom)]:null};
  return JSON.stringify({card:q('.maplibregl-ctrl-top-left > div'),ask:btn('Ask the map'),strip:(()=>{const e=[...document.querySelectorAll('div')].find(d=>d.textContent.startsWith('SOURCES')&&d.className.includes('border-t'));if(!e)return null;const r=e.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.right),Math.round(r.bottom)]})(),toolbar:(()=>{const e=[...document.querySelectorAll('div')].find(d=>d.textContent.includes('Heights')&&d.className.includes('absolute'));if(!e)return null;const r=e.getBoundingClientRect();return r.width?[Math.round(r.left),Math.round(r.top),Math.round(r.right),Math.round(r.bottom)]:null})(),water:q('[role=status]'),dock:(()=>{const e=[...document.querySelectorAll('div')].find(d=>String(d.className).includes('max-h-[60svh]'));if(!e)return null;const r=e.getBoundingClientRect();return r.width&&getComputedStyle(e).display!=='none'?[Math.round(r.left),Math.round(r.top),Math.round(r.right),Math.round(r.bottom)]:null})(),vw:innerWidth,vh:innerHeight})
})()`)
const overlap = (a, b) => a && b && a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]
const report = async (state) => {
  const b = JSON.parse(await boxes())
  const pairs = [['card', 'ask'], ['ask', 'strip'], ['toolbar', 'ask'], ['toolbar', 'strip'], ['card', 'toolbar'], ['water', 'ask'], ['water', 'strip'], ['water', 'dock'], ['water', 'card'], ['dock', 'ask'], ['dock', 'toolbar']]
  const bad = pairs.filter(([x, y]) => overlap(b[x], b[y])).map(([x, y]) => `${x}/${y}`)
  const off = Object.entries(b).filter(([k, v]) => Array.isArray(v) && (v[0] < -1 || v[2] > b.vw + 1)).map(([k]) => k)
  if (bad.length) console.log('INFO  boxes', state, JSON.stringify(b))
  check(`phone, ${state}: nothing overlaps or leaves the screen`, bad.length === 0 && off.length === 0, [...bad, ...off.map((o) => `${o} off-screen`)].join(', '))
}
await report('start')

// 3D on a phone, and Light starts on (2 cores)
await clickButton('3D')
await until('Math.round(window.__map.getPitch())>=50', 40000)
await sleep(2500)
await report('3D on')
check('Light mode starts on for a 2-core device', await js(`(()=>{const l=[...document.querySelectorAll('label')].find(x=>x.textContent.trim()==='Light');return !!l&&l.querySelector('input').checked})()`))
check('light 3D uses the coarse terrain, no hillshade, standard pixel density', (await js(`window.__map.getTerrain()?.source`)) === 'ctx-dem-light' && !(await js(`!!window.__map.getLayer('ctx-hillshade')`)) && (await js(`window.__map.getPixelRatio()`)) === 1, String(await js(`window.__map.getTerrain()?.source+' '+window.__map.getPixelRatio()`)))
await clickButton('3D')
await sleep(2500)

// a district: the profile sheet
await js(`(()=>{const s=document.querySelector('select');s.value='Ranchi';s.dispatchEvent(new Event('change'));return 1})()`)
await until(`document.body.textContent.includes('Population (2011)')`, 40000)
await sleep(2500)
await report('district open')

// chat sheet
await clickButton('Ask the map')
await sleep(2500)
await report('assistant open')
const sheet = JSON.parse(await js(`(()=>{const e=[...document.querySelectorAll('div')].find(d=>String(d.className).includes('max-h-[60svh]'));if(!e)return null;const r=e.getBoundingClientRect();return JSON.stringify([Math.round(r.left),Math.round(r.top),Math.round(r.right),Math.round(r.bottom)])})()`) ?? 'null')
check('the assistant sheet fits the phone screen', Array.isArray(sheet) && sheet[0] >= 0 && sheet[2] <= 391 && sheet[3] <= 845, JSON.stringify(sheet))
await js(`[...document.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')==='Close')?.click();1`)
await sleep(800)

// water card on a phone
await js(`window.__setVis({ waterflow: true }); 1`)
await sleep(1500)
await js(`window.__map.jumpTo({center:[86.2,23.7],zoom:9.5}); 1`)
await sleep(4000)
const p = JSON.parse(await js(`JSON.stringify(window.__map.project([86.2,23.715]))`))
await click(Math.round(p.x), Math.round(p.y))
await until(`document.body.textContent.includes('Surface flow from this point')`, 90000)
await sleep(1500)
await report('water card')

// accessibility: every control has a name
const nameless = JSON.parse(await js(`JSON.stringify([...document.querySelectorAll('button,input,select,summary,a')].filter(e=>{const r=e.getBoundingClientRect();if(!r.width||getComputedStyle(e).visibility==='hidden')return false;const n=(e.getAttribute('aria-label')||e.getAttribute('title')||e.textContent||'').trim();const lab=e.closest('label')?.textContent?.trim();return !n&&!lab}).map(e=>e.tagName+'.'+String(e.className).slice(0,40)))`))
check('every visible button, input, select and summary has a name', nameless.length === 0, nameless.slice(0, 4).join(' | '))
const tiny = JSON.parse(await js(`JSON.stringify([...document.querySelectorAll('button,select,summary')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&getComputedStyle(e).visibility!=='hidden'&&(r.height<24||r.width<24)}).map(e=>(e.getAttribute('aria-label')||e.textContent||e.tagName).trim().slice(0,24)+' '+Math.round(e.getBoundingClientRect().width)+'x'+Math.round(e.getBoundingClientRect().height)))`))
console.log('INFO  touch targets under 24 px:', tiny.length ? tiny.join(' | ') : 'none')
const errs = JSON.parse(await js('JSON.stringify(window.__errs)'))
check('no errors in the page', errs.length === 0, errs.slice(0, 2).join(' | '))
await call('Page.captureScreenshot', {}).then(async (r) => { const { writeFileSync } = await import('node:fs'); writeFileSync('/private/tmp/claude-501/phone-last.png', Buffer.from(r.result.data, 'base64')) })
const failed = results.filter((r) => !r).length
console.log(failed ? `\n${failed} of ${results.length} checks failed` : `\nall ${results.length} checks passed`)
done(failed ? 1 : 0)
