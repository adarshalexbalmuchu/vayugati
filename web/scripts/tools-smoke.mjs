#!/usr/bin/env node
/**
 * The map tools on the full desktop page (/command): Circle, Box and Polygon only ever draw an area for the 3D view, "Around a point" is its own
 * button, the polygon is drawn corner by corner, and the bottom-right button brings the map back. Opens /command in headless Chrome.
 *
 *   npm run dev            (in one terminal)
 *   URL=http://localhost:5198/command npm run test:tools   (in another)
 *
 * Needs Chrome (set CHROME to its path if it is not in the usual place) and a dev server without a map key. Dependency-free: it talks to
 * Chrome over the DevTools protocol with Node's own WebSocket.
 */
import { launchChrome } from './lib/headless.mjs'

const URL = process.env.URL ?? 'http://localhost:5173/command'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const { port: PORT, done } = await launchChrome({ name: 'tools-smoke', size: '1440,1000', timeoutMs: 15 * 60_000, gl: 'auto' })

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
const until = async (expr, ms = 30000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(expr)) return true; await sleep(500) } return false }
const mouse = (type, x, y) => call('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 })
const click = async (x, y) => { await mouse('mouseMoved', x, y); await sleep(80); await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y); await sleep(500) }
const key = async (k, code, vk) => { for (const type of ['keyDown', 'keyUp']) await call('Input.dispatchKeyEvent', { type, key: k, code, windowsVirtualKeyCode: vk }); await sleep(300) }
const results = []
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`) }
const button = (text) => `[...document.querySelectorAll('button')].find(e=>e.innerText.trim()===${JSON.stringify(text)})`
const card = `(()=>{const c=document.querySelector('[data-near-card]');return !!c&&getComputedStyle(c).display!=='none'&&c.textContent.trim().length>0})()`
const errs = []
ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); if (d.method === 'Runtime.exceptionThrown') errs.push(d.params.exceptionDetails?.exception?.description ?? 'exception') })

await call('Runtime.enable')
await call('Page.addScriptToEvaluateOnNewDocument', { source: "try{localStorage.setItem('vayugati.walkthrough.v1','done')}catch{}" })
await call('Page.navigate', { url: URL })
await until(`!!document.querySelector('[data-draw="circle"]')`, 90000)
await sleep(3000)
await js(`${button('Skip')}?.click()`)
await sleep(500)

check('Circle, Box, Polygon and Around a point are four separate buttons', await js(`[...document.querySelectorAll('[data-draw]')].map(b=>b.textContent.trim()).join()==='Circle,Box,Polygon' && !!document.querySelector('[data-point-tool]')`) === true)
check('Water flow is not in the layers panel', await js(`![...document.querySelectorAll('label')].some(l=>/water flow|follow water/i.test(l.textContent))`) === true)

// a plain click with a drawing tool opens nothing (and does not pick a district)
for (const tool of ['circle', 'box', 'free']) {
  await js(`document.querySelector('[data-draw="${tool}"]').click(); 1`)
  await sleep(500)
  await click(760, 500)
  check(`a plain click with the ${tool} tool opens no "around" card and picks no district`, (await js(card)) === false && (await js(`document.querySelector('select[aria-label^="Show one district"]')?.value??''`)) === '')
  await js(`document.querySelector('[data-draw="${tool}"]').click(); 1`) // off
  await sleep(300)
}

// the polygon: corners one by one, a crossing line is refused, Backspace takes one away, the first corner closes it
await js(`document.querySelector('[data-draw="free"]').click(); 1`)
await sleep(500)
await click(700, 450); await click(800, 440); await click(790, 540)
await click(740, 430) // from the third corner to here would cross the first side
await call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 900, y: 600, button: 'none' })
await sleep(400)
check('a corner whose line would cross another is refused (three corners stay)', await js(`/That line would cross another one|3 corners/.test([...document.querySelectorAll('div')].filter(d=>d.style.pointerEvents==='none'&&d.children.length===0).map(d=>d.textContent).join(' | '))`) === true)
await key('Backspace', 'Backspace', 8)
await click(690, 540)
await click(700, 450) // the first corner again
check('the first corner closes the polygon and opens it in 3D with what is inside', await until(`document.body.textContent.includes('In the area you drew')`, 40000))
await js(`${button('Back to map')}?.click(); 1`)
await sleep(1500)

// Around a point: its own button, one click, then it ends
await js(`document.querySelector('[data-point-tool]').click(); 1`)
await sleep(500)
check('Around a point turns the drawing tools off', await js(`[...document.querySelectorAll('[data-draw]')].every(b=>b.getAttribute('aria-pressed')==='false') && document.querySelector('[data-point-tool]').getAttribute('aria-pressed')==='true'`) === true)
await click(760, 500)
check('Around a point opens the card for the place clicked, then ends', await until(`(()=>{const t=(document.querySelector('[data-near-card]')||{}).textContent||'';return t.includes('Around this point')&&document.querySelector('[data-point-tool]').getAttribute('aria-pressed')==='false'})()`, 30000))

// the bottom-right button brings a map that has been dragged away back to the whole state
await js(`document.querySelector('[data-near-card] button[aria-label="Close"]')?.click(); 1`)
await sleep(500)
const rectNow = async () => JSON.parse(await js(`JSON.stringify(document.querySelector('[data-recenter] button').getBoundingClientRect())`))
for (let i = 0; i < 2; i++) {
  await mouse('mouseMoved', 700, 600); await mouse('mousePressed', 700, 600)
  for (let k = 1; k <= 10; k++) { await call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 700 - k * 40, y: 600 - k * 30, button: 'left', buttons: 1 }); await sleep(20) }
  await call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 300, y: 300, button: 'left', clickCount: 1 })
  await sleep(500)
}
const shot = async () => (await call('Page.captureScreenshot', { format: 'png' })).result.data.length
const lost = await shot()
// closing the card gives the map its width back, which moves the button: measure it where it is now, once it has stopped moving
let r = await rectNow()
for (let i = 0; i < 10; i++) { await sleep(300); const n = await rectNow(); const still = n.x === r.x && n.y === r.y; r = n; if (still) break }
await click(Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2))
await sleep(2500)
const back = await shot()
check('the bottom-right button changes the view (the map moves back)', Math.abs(lost - back) > 2000, `${lost} -> ${back}`)
// the use of the water trace: from the Around card, one button traces the water from that point and the card says what it passes and what drains in
await click(760, 500) // Around a point is off again: a plain click opens nothing
await js(`document.querySelector('[data-point-tool]').click(); 1`)
await sleep(400)
await click(700, 450)
await js(`[...document.querySelectorAll('button')].find(e=>e.innerText.startsWith('Where does water from here go'))?.click(); 1`)
check('the Around card opens the 3D view at that point with the water traced, saying what lies downstream and upstream', await until(`document.body.textContent.includes('Downstream: what the water passes') && document.body.textContent.includes('Upstream: what drains into this point')`, 60000))
check('the water card in 3D opens with one plain sentence on what the path passes', await js(`/Water that falls here runs .*(Within 1 km of that path|nothing within 1 km)/.test(document.body.textContent)`) === true)
check('no errors in the page', errs.length === 0, errs.slice(0, 2).join(' | '))
console.log(results.every(Boolean) ? `\nall ${results.length} checks passed` : `\n${results.filter((x) => !x).length} of ${results.length} checks FAILED`)
done(results.every(Boolean) ? 0 : 1)
