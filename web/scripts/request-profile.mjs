#!/usr/bin/env node
/**
 * Counts the requests the Jharkhand map makes to MapTiler (and to the free providers) for a fixed journey, WITHOUT using any MapTiler
 * quota: MapTiler requests are caught in the browser and answered from saved copies, so only the counts are real.
 *
 *   FIXTURES=<folder> URL=http://localhost:5174/map-smoke.html node scripts/request-profile.mjs
 *
 * Start the dev server first with a made-up key so the app believes MapTiler is available, for example:
 *   VITE_MAPTILER_KEY=DUMMYKEY VITE_MAPTILER_KEY_BACKUP= VITE_BASEMAP_PROVIDER=maptiler npx vite --port 5174
 * FIXTURES holds <style-id>.json (MapTiler style files saved with the key replaced by DUMMYKEY) and tilejsons.json (a map of tile
 * description paths to their saved JSON). The script was written on 9 Nov 2026 to find which requests are wasted (see docs).
 */
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const URL = process.env.URL ?? 'http://localhost:5174/map-smoke.html'
const FIX = process.env.FIXTURES ?? ''
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const PORT = 9470
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--window-size=1300,800', `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'req-profile-'))}`, 'about:blank'], { stdio: 'ignore' })
const done = (code) => { chrome.kill(); process.exit(code) }
let targets
for (let i = 0; i < 40; i++) {
  try { targets = await (await fetch(`http://localhost:${PORT}/json`)).json(); if (targets.some((t) => t.type === 'page')) break } catch { /* not up yet */ }
  await sleep(500)
}
const page = targets?.find((t) => t.type === 'page')
if (!page) { console.error('Could not start Chrome'); done(2) }
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((res) => ws.addEventListener('open', res))
let id = 0
const pending = new Map()
const events = []
ws.addEventListener('message', (m) => {
  const d = JSON.parse(m.data)
  if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id) } else if (d.method) events.push(d)
})
const call = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })) })
const js = async (expr) => { const r = await call('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); return r.result?.result?.value }

const read = (f) => (existsSync(join(FIX, f)) ? readFileSync(join(FIX, f), 'utf8') : null)
const tilejsons = JSON.parse(read('tilejsons.json') ?? '{}')
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
const counts = {}
let bucket = 'start'
const bump = (cat) => { counts[bucket] ??= {}; counts[bucket][cat] = (counts[bucket][cat] ?? 0) + 1 }

function classify(u) {
  const p = new globalThis.URL(u)
  const path = p.pathname
  if (/\/maps\/[^/]+\/style\.json$/.test(path)) return ['MapTiler: style file', 'style']
  if (/\/maps\/[^/]+\/sprite/.test(path)) return ['MapTiler: sprites', 'sprite']
  if (path.endsWith('/tiles.json')) return ['MapTiler: tile descriptions', 'tilejson']
  if (path.startsWith('/fonts/')) return ['MapTiler: fonts', 'font']
  const m = path.match(/^\/tiles\/([^/]+)\/\d+\/\d+\/\d+/)
  if (m) {
    const n = m[1]
    if (n === 'satellite-v2') return ['MapTiler: satellite tiles', 'image']
    if (n === 'terrain-rgb-v2') return ['MapTiler: terrain (height) tiles', 'image']
    if (n === 'contours-v2') return ['MapTiler: contour tiles', 'pbf']
    return [`MapTiler: street map tiles (${n})`, 'pbf']
  }
  return ['MapTiler: other', 'other']
}

await call('Fetch.enable', { patterns: [{ urlPattern: 'https://api.maptiler.com/*' }] })
await call('Network.enable')
ws.addEventListener('message', async (m) => {
  const d = JSON.parse(m.data)
  if (d.method === 'Fetch.requestPaused') {
    const { requestId, request } = d.params
    const [cat, kind] = classify(request.url)
    bump(cat)
    const headers = [{ name: 'Access-Control-Allow-Origin', value: '*' }]
    const path = new globalThis.URL(request.url).pathname
    let body = '', status = 200, type = 'application/octet-stream'
    if (kind === 'style') { const id2 = path.match(/\/maps\/([^/]+)\//)[1]; const t = read(`${id2}.json`); if (t) { body = Buffer.from(t).toString('base64'); type = 'application/json' } else status = 404 }
    else if (kind === 'tilejson') { const t = tilejsons[`https://api.maptiler.com${path}`]; if (t) { body = Buffer.from(t).toString('base64'); type = 'application/json' } else status = 404 }
    else if (kind === 'image') { body = PNG; type = 'image/png' }
    else if (kind === 'pbf' || kind === 'font') { type = 'application/x-protobuf' }
    else status = 404
    await call('Fetch.fulfillRequest', { requestId, responseCode: status, responseHeaders: [...headers, { name: 'Content-Type', value: type }], body })
  } else if (d.method === 'Network.requestWillBeSent') {
    const u = d.params.request.url
    if (u.startsWith('http') && !u.includes('localhost') && !u.includes('api.maptiler.com')) {
      const h = new globalThis.URL(u).hostname
      if (/openfreemap|amazonaws|arcgisonline|eox\.at|gibs|versatiles/.test(h)) bump(`free: ${h}`)
    }
  }
})

const jump = (lng, lat, z) => js(`window.__map.jumpTo({center:[${lng},${lat}],zoom:${z}}); 1`)
const vis = (extra) => js(`(()=>{const k=window.__keys;const o={};k.forEach(x=>o[x]=false);Object.assign(o,${JSON.stringify({ districts: true, ...extra })});window.__setVis(o);return 1})()`)

bucket = '1 page load (state view)'
await call('Page.navigate', { url: URL })
for (let i = 0; i < 60; i++) { if (await js('!!window.__map && !!window.__map.getSource && !!window.__map.getSource("ctx-state")')) break; await sleep(500) }
await sleep(8000)
bucket = '2 pan and zoom tour (state, Dhanbad, Ranchi, Jamshedpur, state)'
for (const [x, y, z] of [[86.42, 23.78, 10], [85.31, 23.34, 11], [86.2, 22.8, 12], [85.9, 23.7, 6.8]]) { await jump(x, y, z); await sleep(5000) }
bucket = '3 satellite on, zoom 14 then 16 at Dhanbad'
await vis({ satellite: true })
await jump(86.42, 23.78, 14); await sleep(8000)
await jump(86.42, 23.78, 16); await sleep(7000)
if (process.env.DEBUG_SAT) console.log('DEBUG', await js(`(()=>{const m=window.__map;const L=m.getStyle().layers;return JSON.stringify({satLayer:!!m.getLayer('ctx-satellite'),total:L.length,flagged:L.filter(l=>l.metadata&&l.metadata['vg:basemap']).length,visibleFlaggedWithSource:L.filter(l=>l.metadata&&l.metadata['vg:basemap']&&l.type!=='background'&&(l.layout||{}).visibility!=='none').map(l=>l.id+':'+l.source).slice(0,20)})})()`))
bucket = '4 relief and elevation colours on, 3D tilt at Ranchi'
await vis({ relief: true, elevation: true })
await jump(85.31, 23.34, 10.5); await sleep(5000)
await js(`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='3D')?.click(); 1`)
await sleep(10000)

const cats = [...new Set(Object.values(counts).flatMap((o) => Object.keys(o)))].sort()
const total = {}
console.log('\nrequests by step')
for (const [b, o] of Object.entries(counts)) {
  console.log(`\n${b}`)
  for (const c of cats) if (o[c]) console.log(`  ${String(o[c]).padStart(5)}  ${c}`)
  const mt = Object.entries(o).filter(([k]) => k.startsWith('MapTiler')).reduce((a, [, v]) => a + v, 0)
  console.log(`  ${String(mt).padStart(5)}  = MapTiler total for this step`)
  for (const [k, v] of Object.entries(o)) total[k] = (total[k] ?? 0) + v
}
const mtAll = Object.entries(total).filter(([k]) => k.startsWith('MapTiler')).reduce((a, [, v]) => a + v, 0)
console.log(`\nALL STEPS: MapTiler ${mtAll} requests`)
console.log(JSON.stringify({ mapTilerTotal: mtAll, byCategory: total }))
done(0)
