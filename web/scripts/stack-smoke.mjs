#!/usr/bin/env node
/**
 * Browser test of the layer order and opacity panel (a separate panel opened from a button in the card header): dragging and moving a layer changes the real drawing order on the map, the opacity slider
 * changes the real paint, the choice is kept in the browser, Reset puts it back, and nothing leaks outside a district.
 *
 *   npm run dev            (in one terminal)
 *   npm run test:stack     (in another)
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
const PORT = 9449
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--window-size=1300,1100', `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'map-smoke-'))}`, 'about:blank',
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
await until('!!window.__map && !!window.__map.getSource && !!window.__map.getSource("ctx-state")', 60000)
await sleep(3000)
await js(`localStorage.removeItem('vayugati.layerStack.v1'); 1`)
const q = (expr) => js(`(()=>{const ids=window.__map.getStyle().layers.map(l=>l.id);const at=i=>ids.indexOf(i);return ${expr}})()`)
await js(`window.__setVis({ elevation: true, landcover: false, groundwater: true, majorrivers: true, roads: true, dams: true, places: true }); 1`)
await sleep(8000)
check('the panel is closed until the button is pressed', (await js(`getComputedStyle(document.querySelector('[data-stack]')).display`)) === 'none')
await js(`document.querySelector('[aria-label="Order and opacity of the layers"]').click(); 1`)
await sleep(800)
check('the button opens a separate panel, outside the layers card', (await js(`(()=>{const p=document.querySelector('[data-stack]');const r=p.getBoundingClientRect();const c=document.querySelector('.maplibregl-ctrl-top-left > div').getBoundingClientRect();return getComputedStyle(p).display!=='none'&&r.left>=c.right-2&&r.right<=innerWidth&&r.bottom<=innerHeight})()`)))
check('the panel lists the layers that are on, top of the map first, base picture last', (await js(`[...document.querySelectorAll('[data-stack-key]')].map(r=>r.dataset.stackKey).join(',')`)).endsWith(',elevation'))
check('by default areas are under lines and points', await q(`at('ctx-groundwater-fill')<at('ctx-majorrivers-line') && at('ctx-majorrivers-line')<at('ctx-dams')`))
check('the base picture is at the bottom and names are above the drawn layers', await q(`at('ctx-elevation')<at('ctx-groundwater-fill') && at('ctx-places-label-town')>at('ctx-dams')`))

// drag the ground water row to the top with the mouse
const grip = JSON.parse(await js(`(()=>{const g=document.querySelector('[data-stack-key=groundwater] [data-grip]').getBoundingClientRect();const first=document.querySelector('[data-stack-key]').getBoundingClientRect();return JSON.stringify({x:g.x+g.width/2,y:g.y+g.height/2,top:first.top})})()`))
const mouse = (type, x, y) => call('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 })
await mouse('mouseMoved', grip.x, grip.y)
await mouse('mousePressed', grip.x, grip.y)
for (let y = grip.y; y > grip.top - 6; y -= 8) { await mouse('mouseMoved', grip.x, y); await sleep(30) }
await mouse('mouseMoved', grip.x, grip.top - 6)
await mouse('mouseReleased', grip.x, grip.top - 6)
await sleep(2500)
check('dragging a row to the top changes the real drawing order', await q(`at('ctx-groundwater-fill')>at('ctx-roads-line') && at('ctx-groundwater-fill')>at('ctx-majorrivers-line') && at('ctx-groundwater-fill')>at('ctx-dams')`))
// the arrows still work (keyboard use): move it back down one
await js(`document.querySelector('[data-stack-key=groundwater] button[data-dir=down]').click(); 1`)
await sleep(2000)
check('the arrow buttons still move a layer one place', await q(`at('ctx-groundwater-fill')<at('ctx-dams') && at('ctx-groundwater-fill')>at('ctx-roads-line')`))
await js(`document.querySelector('[data-stack-key=groundwater] button[data-dir=up]').click(); 1`)
await sleep(2000)
check('the panel shows the new order (ground water first)', (await js(`[...document.querySelectorAll('[data-stack-key]')].map(r=>r.dataset.stackKey)[0]`)) === 'groundwater')
check('names stay above even the moved layer', await q(`at('ctx-places-label-town')>at('ctx-groundwater-fill')`))
check('the cover is still above everything', await q(`at('ctx-mask-district')>at('ctx-groundwater-fill') && at('ctx-mask-district')>at('ctx-dams')`))

// opacity
await js(`(()=>{const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;for(const [k,v] of [['groundwater','30'],['elevation','50']]){const s=document.querySelector('[data-stack-key='+k+'] input[type=range]');set.call(s,v);s.dispatchEvent(new Event('input',{bubbles:true}));s.dispatchEvent(new Event('change',{bubbles:true}))}return 1})()`)
await sleep(2000)
const gw = await js(`window.__map.getPaintProperty('ctx-groundwater-fill','fill-opacity')`)
const el = await js(`window.__map.getPaintProperty('ctx-elevation','color-relief-opacity')`)
check('the opacity slider changes the real paint (ground water 0.55 x 0.3)', Math.abs(gw - 0.165) < 0.01, String(gw))
check('opacity works on the base picture too (elevation 0.82 x 0.5)', Math.abs(el - 0.41) < 0.01, String(el))

// kept in the browser, and applied again after a reload
const saved = await js(`localStorage.getItem('vayugati.layerStack.v1')`)
check('the choice is saved in the browser', !!saved && saved.includes('groundwater'))
await call('Page.navigate', { url: URL })
await until('!!window.__map && !!window.__map.getSource && !!window.__map.getSource("ctx-state")', 60000)
await sleep(3000)
await js(`window.__setVis({ elevation: true, landcover: false, groundwater: true, majorrivers: true, roads: true }); 1`)
await sleep(8000)
check('after a reload the saved order is applied', await q(`at('ctx-groundwater-fill')>at('ctx-roads-line')`))
check('after a reload the saved opacity is applied', Math.abs((await js(`window.__map.getPaintProperty('ctx-groundwater-fill','fill-opacity')`)) - 0.165) < 0.01)

// the contour and shaded-relief layers follow the relief switch
await js(`window.__setVis({ elevation: false, landcover: false, groundwater: false, majorrivers: false, roads: false, relief: true }); 1`)
await sleep(9000)
await js(`(()=>{const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;const s=document.querySelector('[data-stack-key=relief] input[type=range]');set.call(s,'40');s.dispatchEvent(new Event('input',{bubbles:true}));s.dispatchEvent(new Event('change',{bubbles:true}));return 1})()`)
await sleep(2000)
const hs = await js(`window.__map.getPaintProperty('ctx-hillshade','hillshade-exaggeration')`)
check('shaded relief strength follows its opacity slider (0.85 x 0.4)', Math.abs(hs - 0.34) < 0.02, String(hs))
// contours are MapTiler vector tiles: drawn only while a key is accepted
if (await js(`!!window.__map.getLayer('ctx-contours-line')`)) {
  const co = await js(`JSON.stringify(window.__map.getPaintProperty('ctx-contours-line','line-opacity'))`)
  check('contour lines opacity is scaled at the zoom stops', !!co && co.includes('"*",0.4'), String(co).slice(0, 70))
} else console.log('SKIP  contour lines opacity (no MapTiler key, so no contours are drawn)')

// reset
await js(`document.querySelector('[data-stack] button[title="Reset order and opacity"]').click(); 1`)
await sleep(2500)
check('Reset puts the order and opacity back and clears the saved choice', (await js(`localStorage.getItem('vayugati.layerStack.v1')`)) === null && Math.abs((await js(`window.__map.getPaintProperty('ctx-hillshade','hillshade-exaggeration')`)) - 0.85) < 0.02)

// the assistant can restyle layers (a fixed reply unless ASSISTANT_URL points at an ingest service running the current code)
await js(`window.__setVis({ groundwater: true, roads: true, relief: false }); 1`)
await sleep(5000)
await js(`[...document.querySelectorAll('[data-stack] button')].find(b=>b.getAttribute('aria-label')==='Close order and opacity')?.click(); 1`)
await clickButton('Ask the map')
await sleep(1500)
const LIVE = process.env.ASSISTANT_URL
await js(LIVE
  ? `(()=>{const f=window.fetch;window.fetch=(u,o)=>f(String(u).includes('/jharkhand/ask')?${JSON.stringify(LIVE)}+'/jharkhand/ask':u,o);return 1})()`
  : `(()=>{const f=window.fetch;window.fetch=(u,o)=>String(u).includes('/jharkhand/ask')?Promise.resolve(new Response(JSON.stringify({reply:'Adjusting the layers.',actions:[{type:'style_layers',items:[{layer:'groundwater',opacity:40,move:'top'}],reset:false}]}),{status:200,headers:{'content-type':'application/json'}})):f(u,o);return 1})()`)
await js(`(()=>{const i=document.querySelector('aside button[aria-label="Send"]').closest('form').querySelector('input');const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;set.call(i,${JSON.stringify(LIVE ? 'make ground water 40 percent and bring it to the front' : 'dim ground water')});i.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`)
await sleep(300)
await js(`document.querySelector('aside button[aria-label="Send"]').click(); 1`)
check('the assistant restyles layers: the chat says what changed', await until(`document.querySelector('aside').innerText.includes('opacity')`, 90000))
await sleep(2500)
const gwo = await js(`window.__map.getPaintProperty('ctx-groundwater-fill','fill-opacity')`)
check('the assistant set the real opacity (ground water 0.55 x 0.4) and moved it to the top', Math.abs(gwo - 0.22) < 0.01 && await q(`at('ctx-groundwater-fill')>at('ctx-roads-line')`), String(gwo))
check('the panel heading is Map assistant', (await js(`document.querySelector('aside').innerText`)).includes('Map assistant'))

const errs = JSON.parse(await js('JSON.stringify(window.__errs)'))
check('no errors in the page', errs.length === 0, errs.slice(0, 2).join(' | '))
const failed = results.filter((r) => !r).length
console.log(failed ? `\n${failed} of ${results.length} checks failed` : `\nall ${results.length} checks passed`)
done(failed ? 1 : 0)
