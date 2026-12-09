#!/usr/bin/env node
/**
 * Browser smoke test of the Jharkhand map: opens map-smoke.html in headless Chrome and checks that every layer switches
 * on, 3D and the columns work, a district opens, Follow water answers, and the assistant panel opens, with no errors.
 *
 *   npm run dev            (in one terminal)
 *   npm run test:map       (in another)
 *
 * Needs Chrome (set CHROME to its path if it is not in the usual place) and the dev server (set URL if it is not on 5173).
 * Dependency-free: it talks to Chrome over the DevTools protocol with Node's own WebSocket. Software rendering is slow, so
 * the waits are long.
 */
import { launchChrome } from './lib/headless.mjs'

const URL = process.env.URL ?? 'http://localhost:5173/map-smoke.html'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const { port: PORT, done } = await launchChrome({ name: 'map-smoke', size: '1300,800', timeoutMs: 20 * 60_000, gl: 'auto' })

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
const YEAR_PFX = { waterchange: 'ctx-wc-img', lightschange: 'ctx-lc-img', builtchange: 'ctx-bc-img', burnchange: 'ctx-bn-img', no2change: 'ctx-no-img', rainchange: 'ctx-rn-img', floodextent: 'ctx-fl-img' }
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`) }
const errorsNow = async () => JSON.parse(await js('JSON.stringify(window.__errs)'))

await call('Page.navigate', { url: URL })
check('map loads and its layers are added', await until('!!window.__map && !!window.__map.getSource && !!window.__map.getSource("ctx-state")', 60000))
await sleep(3000)

// every layer switches on alone and shows at least one drawn layer
const keys = JSON.parse(await js('JSON.stringify(window.__keys)'))
const off = Object.fromEntries(keys.map((k) => [k, false]))
// how many of our layers are drawn now; the tree cover loss layer is a GPU layer, which getStyle() leaves out
const drawnCount = async () => (await js(`window.__map.getStyle().layers.filter(l=>l.id.startsWith('ctx-')&&!l.id.startsWith('ctx-col')&&!l.id.startsWith('ctx-mask')&&(!l.layout||l.layout.visibility!=='none')&&l.id!=='ctx-district-selected'&&l.id!=='ctx-state-line').length`))
  + (await js(`window.__map.getLayer('ctx-forestloss') && window.__map.getLayoutProperty('ctx-forestloss','visibility')!=='none' ? 1 : 0`))
const dead = []
for (const k of keys) {
  await js(`window.__setVis(${JSON.stringify({ ...off, [k]: true })}); 1`)
  await sleep(400)
  // the tree cover loss layer loads on first use (0.9 MB, built on the GPU): give it a few seconds
  if (k === 'forestloss') for (let w = 0; w < 80 && !(await js(`!!window.__map.getLayer('ctx-forestloss')`)); w++) await sleep(100)
  if (YEAR_PFX[k]) for (let w = 0; w < 80 && !(await js(`window.__map.getStyle().layers.some(l=>l.id.startsWith('${YEAR_PFX[k]}'))`)); w++) await sleep(100)
  const n = await drawnCount()
  if (!['districts', 'waterflow'].includes(k) && n < 1) dead.push(k)
}
check(`all ${keys.length} layers switch on`, dead.length === 0, dead.join(', '))
// the layer panel: every group header shows "on/total", also when nothing in the group is on, and the groups together hold every layer once
await js(`window.__setVis(${JSON.stringify({ ...off, districts: true, protected: true })}); 1`)
await sleep(500)
const groupCounts = JSON.parse(await js(`JSON.stringify([...document.querySelectorAll('details[data-layers] details > summary')].map(s => s.textContent.trim().match(/(\\d+)\\/(\\d+)$/)?.slice(1, 3).map(Number) ?? null))`))
check('every layer group header shows its count', groupCounts.length >= 6 && groupCounts.every((g) => g !== null), JSON.stringify(groupCounts))
check('the group counts add up to the layers on and the layers in all', groupCounts.reduce((a, g) => a + (g?.[1] ?? 0), 0) === keys.length &&
  groupCounts.reduce((a, g) => a + (g?.[0] ?? 0), 0) === 2 && (await js(`document.body.textContent.includes('2 of ${keys.length} on')`)))
await js(`window.__setVis(${JSON.stringify({ ...off, districts: true, coalmines: true, coalplants: true, dams: true })}); 1`)

// the legend: a small button at the bottom of the map, closed until clicked, opening upward
check('the legend is a small button at the bottom of the map, closed by default', await until(`(()=>{const w=document.querySelector('[data-legend]');if(!w)return false;const b=w.querySelector('button');const p=w.querySelector('#vg-legend-panel');const m=document.querySelector('.maplibregl-map').getBoundingClientRect();const r=b.getBoundingClientRect();return /^Legend( \\(\\d+\\))?$/.test(b.textContent.trim()) && b.getAttribute('aria-expanded')==='false' && p.style.display==='none' && r.bottom>m.bottom-70 && r.left<m.left+60})()`, 15000))
await js(`document.querySelector('[data-legend] button').click(); 1`)
check('clicking it opens the legend panel upward from the button', await until(`(()=>{const w=document.querySelector('[data-legend]');const b=w.querySelector('button');const p=w.querySelector('#vg-legend-panel');return b.getAttribute('aria-expanded')==='true' && p.style.display!=='none' && p.getBoundingClientRect().bottom<=b.getBoundingClientRect().top+1 && p.textContent.includes('State and district outline')})()`, 8000))
await js(`document.querySelector('[data-legend] button').click(); 1`)
check('clicking again closes it', await until(`document.querySelector('[data-legend] #vg-legend-panel').style.display==='none'`, 5000))
// "Close panels": one button closes every panel so the map is clean, and brings them back
check('there is no "Open full map" button any more', await js(`!document.querySelector('[aria-label="Open full map"]')`))
check('the Close panels button is at the top right of the map', await until(`(()=>{const b=document.querySelector('[data-panels-btn]');if(!b)return false;const m=document.querySelector('.maplibregl-map').getBoundingClientRect();const r=b.getBoundingClientRect();return b.textContent==='Close panels' && r.right>m.right-60 && r.top<m.top+60})()`, 15000))
await js(`document.querySelector('[data-panels-btn]').click(); 1`)
check('it hides the layers card, the legend and the column, and says Show panels', await until(`(()=>{const vis=(sel)=>{const e=document.querySelector(sel);return !!e && getComputedStyle(e).display!=='none' && e.getBoundingClientRect().width>0};return !vis('[data-layers]') && !vis('[data-legend]') && document.querySelector('aside').getBoundingClientRect().width<5 && document.querySelector('[data-panels-btn]').textContent==='Show panels'})()`, 8000))
await js(`document.querySelector('[data-panels-btn]').click(); 1`)
check('a second click brings them back', await until(`(()=>{const e=document.querySelector('[data-layers]');return !!e && getComputedStyle(e).display!=='none' && e.getBoundingClientRect().width>0 && document.querySelector('[data-panels-btn]').textContent==='Close panels'})()`, 8000))
// 3D and columns
await js(`window.__before3d=[window.__map.getCenter().lng,window.__map.getCenter().lat,window.__map.getZoom()];1`)
await clickButton('3D')
check('3D button tilts the state over terrain', await until('Math.round(window.__map.getPitch())>=50 && !!window.__map.getTerrain()', 40000))
await sleep(2000)
check('3D tilts in place: the centre and zoom do not move', await until(`(()=>{const c=window.__map.getCenter(),b=window.__before3d;return Math.abs(c.lng-b[0])<0.02&&Math.abs(c.lat-b[1])<0.02&&Math.abs(window.__map.getZoom()-b[2])<0.05})()`, 10000))
check('3D columns are shown', (await js(`window.__map.getStyle().layers.filter(l=>l.id.startsWith('ctx-col')&&l.layout.visibility==='visible').length`)) >= 3)

// a district
await js(`(()=>{const s=document.querySelector('select');s.value='Ranchi';s.dispatchEvent(new Event('change'));return 1})()`)
check('a district opens with its profile', await until(`document.body.textContent.includes('Population (2011)')`, 40000))
check('the district panel has a cross that closes it', await js(`!!document.querySelector('[aria-label="Close the district and go back to the whole state"]')`))
check('the old "Whole state" text button is gone from the panel', await js(`![...document.querySelectorAll('[data-vg-dock] button, [data-side-section="district"] button')].some(x=>x.textContent.trim()==='Whole state')`))
await js(`document.querySelector('[aria-label="Close the district and go back to the whole state"]').click(); 1`)
check('the cross closes the district and goes back to the whole state', await until(`document.querySelector('select').value==='' && !document.body.textContent.includes('Population (2011)')`, 20000))
await sleep(4000)
await clickButton('3D') // 3D off, back to flat
check('3D button returns to the flat map', await until('Math.round(window.__map.getPitch())===0 && !window.__map.getTerrain()', 40000))

// a district opens flat (3D is off) and every layer works there, with the elevation scale stretched to the district
await js(`(()=>{const s=document.querySelector('select');s.value='Ranchi';s.dispatchEvent(new Event('change'));return 1})()`)
check('a district opens flat when 3D is off', await until('Math.round(window.__map.getPitch())===0 && !window.__map.getTerrain() && document.body.textContent.includes("Population (2011)")', 40000))
await sleep(3000)
const deadInDistrict = []
for (const k of keys) {
  await js(`window.__setVis(${JSON.stringify({ ...off, [k]: true })}); 1`)
  await sleep(400)
  if (YEAR_PFX[k]) for (let w = 0; w < 80 && !(await js(`window.__map.getStyle().layers.some(l=>l.id.startsWith('${YEAR_PFX[k]}'))`)); w++) await sleep(100)
  const n = await drawnCount()
  if (!['districts', 'waterflow'].includes(k) && n < 1) deadInDistrict.push(k)
}
check(`all ${keys.length} layers switch on inside a district`, deadInDistrict.length === 0, deadInDistrict.join(', '))
// everything outside the open district is covered, and a click there does nothing
check('with a district open the rest of the state is covered', (await js(`window.__map.getPaintProperty('ctx-mask-district','fill-opacity')`)) === 1)
{
  await js(`window.__setVis(${JSON.stringify({ ...off, districts: true, dams: true })}); window.__map.jumpTo({center:[85.52,24.32],zoom:11}); 1`) // Tilaiya dam: in Hazaribagh, not Ranchi
  await sleep(5000)
  const dp = JSON.parse(await js(`JSON.stringify(window.__map.project([85.521,24.324]))`))
  await js(`document.querySelectorAll('.maplibregl-popup').forEach(p=>p.remove()); document.querySelector('[data-info-card] button[aria-label=Close]')?.click(); 1`)
  await click(Math.round(dp.x), Math.round(dp.y))
  await sleep(3000)
  check('a click outside the open district opens nothing', !(await js(`!!document.querySelector('.ctx-popup') || (!!document.querySelector('[data-info-card]') && document.querySelector('[data-info-card]').style.display !== 'none')`)))
}
await js(`window.__setVis(${JSON.stringify({ ...off, districts: true, elevation: true })}); 1`)
check('the elevation colours show, with the district own scale in the legend', await until(`!!window.__map.getLayer('ctx-elevation') && document.body.textContent.includes('Height above sea level: Ranchi')`, 30000))
const rangeDistrict = await js(`(document.body.textContent.match(/Height above sea level: Ranchi(.{0,40})/)||[])[1]||''`)
await js(`(()=>{const s=document.querySelector('select');s.value='';s.dispatchEvent(new Event('change'));return 1})()`)
check('the elevation scale goes back to the whole state', await until(`document.body.textContent.includes('Height above sea level: whole Jharkhand')`, 30000), rangeDistrict.trim())
await js(`window.__setVis(${JSON.stringify({ ...off, districts: true, landcover: true })}); 1`)

// clicks on things open the right popup
const popupAt = async (lng, lat, zoom, layers) => {
  await js(`window.__setVis(${JSON.stringify({ ...off, districts: true, ...Object.fromEntries(layers.map((l) => [l, true])) })}); window.__map.jumpTo({center:[${lng},${lat}],zoom:${zoom}}); 1`)
  await sleep(5000)
  const pt = JSON.parse(await js(`JSON.stringify(window.__map.project([${lng},${lat}]))`))
  // The first click after a layer is switched on can come before its tiles are built (slow software rendering): try again.
  for (let attempt = 0; attempt < 3; attempt++) {
    await js(`document.querySelectorAll('.maplibregl-popup').forEach(p=>p.remove()); document.querySelector('[data-info-card] button[aria-label=Close]')?.click(); 1`)
    await click(Math.round(pt.x), Math.round(pt.y))
    await sleep(3000)
    const text = await js(`(document.querySelector('.ctx-popup')||(()=>{const c=document.querySelector('[data-info-card]');return c&&c.style.display!=='none'?c:null})()||{}).textContent||''`)
    if (text) return text
  }
  return ''
}
const dam = await popupAt(85.521, 24.324, 11, ['dams'])
check('clicking a dam opens its popup', dam.includes('Large dam') && dam.includes('Tilaiya'), dam.slice(0, 50))
const plant = JSON.parse(await js(`(async()=>{const f=(await (await fetch('/city-packs/jharkhand/coalplants.geojson')).json()).features[0];return JSON.stringify({c:f.geometry.coordinates,n:f.properties.name})})()`))
const pl = await popupAt(plant.c[0], plant.c[1], 11, ['coalplants'])
check('clicking a coal power plant opens its popup', pl.includes('Coal power plant') && pl.includes(plant.n.slice(0, 8)), pl.slice(0, 60))
// "What is near this site?": the popup button opens a card with the circle on the map, the radius changes it, and closing clears it
check('a site popup has the "What is near this site?" button', await js(`!!document.querySelector('[data-near-button]')`) === true)
await js(`document.querySelector('[data-near-button]').click(); 1`)
check('the near-site card shows towns, water and nature with sources and the limits', await until(`(()=>{const t=(document.querySelector('[data-near-card]')||{}).textContent||'';return t.includes('Around this site')&&t.includes('Towns and villages')&&t.includes('Source: Census of India 2011')&&t.includes('Water')&&t.includes('Protected nature')&&t.includes('not a health or pollution assessment')})()`, 30000))
check('the circle is drawn on the map', await js(`!!window.__map.getLayer('ctx-near-line') && !!window.__map.getSource('ctx-near')`) === true)
check('the card lists places with their own Census figures (no added-up total) or says none is within the radius', await until(`(()=>{const t=(document.querySelector('[data-near-card]')||{}).textContent||'';return (t.includes('people in 2011')||t.includes('No town or village centre'))&&!/About [0-9]/.test(t)})()`, 20000))
check('distances are given as approximate', (await js(`/about [0-9]|right at the site|next to the site/.test((document.querySelector('[data-near-card]')||{}).textContent||'')`)) === true)
await js(`[...document.querySelectorAll('[data-near-card] button')].find(b=>b.textContent==='10 km').click(); 1`)
check('the 10 km radius re-reads the layers', await until(`[...document.querySelectorAll('[data-near-card] button')].find(b=>b.textContent==='10 km').getAttribute('aria-pressed')==='true' && ((document.querySelector('[data-near-card]')||{}).textContent||'').includes('Source:')`, 20000))
check('every section of the card names its source and nothing is turned into a percentage', (await js(`(()=>{const t=(document.querySelector('[data-near-card]')||{}).textContent||'';return (t.match(/Source/g)||[]).length>=3 && !/[0-9]%/.test(t.replace(/[0-9]+% of the yearly recharge/,''))})()`)) === true)
await js(`document.querySelector('[data-near-card] button[aria-label="Close"]').click(); 1`)
check('closing the card removes the circle', await js(`!window.__map.getLayer('ctx-near-line') && !window.__map.getSource('ctx-near') && document.querySelector('[data-near-card]').style.display==='none'`) === true)
// the "back to the full view" button in the bottom-right corner brings a lost map back to the state
await js(`window.__setVis(${JSON.stringify({ ...off, districts: true })}); window.__map.jumpTo({center:[78,14],zoom:4}); 1`)
await sleep(800)
check('the bottom-right corner has a "back to the full view" button', await js(`!!document.querySelector('[data-recenter] button')`) === true)
await js(`document.querySelector('[data-recenter] button').click(); 1`)
check('it brings a lost map back to the whole state', await until(`(()=>{const c=window.__map.getCenter(),z=window.__map.getZoom();return c.lng>84&&c.lng<88&&c.lat>22&&c.lat<25.5&&z>5.5&&z<9})()`, 20000))
// the tree cover loss time slider: GPU layer, bar, play, pause, keys, drag, and the open district's own figures
await js(`window.__setVis(${JSON.stringify({ ...off, districts: true, forestloss: true })}); window.__map.jumpTo({center:[85.3,22.15],zoom:10}); 1`)
check('the tree cover loss layer is drawn by the GPU and the time bar appears', await until(`!!window.__map.getLayer('ctx-forestloss') && !!document.querySelector('[data-time-bar] [role=slider]')`, 40000))
const bar = (expr) => js(`(()=>{const b=document.querySelector('[data-time-bar]');if(!b)return null;const t=b.querySelector('[role=slider]');return (${expr})})()`)
const key = (k, n = 1, shift = false) => js(`(()=>{const t=document.querySelector('[data-time-bar] [role=slider]');for(let i=0;i<${n};i++)t.dispatchEvent(new KeyboardEvent('keydown',{key:'${k}',shiftKey:${shift},bubbles:true}));return 1})()`)
await js(`document.querySelector('[data-time-bar] button[aria-label=Pause]')?.click(); 1`) // it starts playing by itself the first time
await sleep(300)
await key('Home')
check('the time bar is a card in the column beside the map, not floating over it', await js(`!!document.querySelector('[data-side-column] [data-time-bar]') && !document.querySelector('.maplibregl-map [data-time-bar]')`))
check('the column is open while a card is in it', await js(`document.querySelector('aside').getBoundingClientRect().width > 200`))
check('Home goes to 2001 with the first year only', (await bar(`t.getAttribute('aria-valuenow')`)) === '2001' && String(await bar(`b.textContent`)).includes('Tree cover lost in 2001'))
await key('End')
check('End goes to 2025 and says the span in words, with no km2 figure', (await bar(`t.getAttribute('aria-valuenow')`)) === '2025' && String(await bar(`b.textContent`)).includes('Tree cover lost between 2001 and 2025') && !/km/.test(String(await bar(`b.textContent`)).split('About this map')[0].split('Hansen')[0]))
await key('Home'); await key('ArrowRight', 5)
check('the arrow key moves one year at a time', (await bar(`t.getAttribute('aria-valuenow')`)) === '2006')
check('it starts slow and offers the places where most of the loss is', (await bar(`b.querySelector('button[aria-label="Playback speed"]').textContent`)) === 'Slow' && (await bar(`b.textContent`)).includes('Whole state') && (await bar(`b.textContent`)).includes('West Singhbhum'))
await js(`(()=>{const b=document.querySelector('[data-time-bar] button[aria-label="Playback speed"]');b.click();b.click();return 1})()`) // to Fast, so the check does not wait half a minute
check('the speed button changes the pace', (await bar(`b.querySelector('button[aria-label="Playback speed"]').textContent`)) === 'Fast')
await js(`document.querySelector('[data-time-bar] button[aria-label=Play]').click(); 1`)
await sleep(1500)
const playing = Number(await bar(`t.getAttribute('aria-valuenow')`))
check('playing moves the years on by itself', playing >= 2008 && playing <= 2014, String(playing))
await js(`document.querySelector('[data-time-bar] button[aria-label=Pause]').click(); 1`)
const held = Number(await bar(`t.getAttribute('aria-valuenow')`)); await sleep(800)
check('pause holds the year', Number(await bar(`t.getAttribute('aria-valuenow')`)) === held)
const box = JSON.parse(await bar(`JSON.stringify(t.getBoundingClientRect())`))
await js(`(()=>{const t=document.querySelector('[data-time-bar] [role=slider]');const r=t.getBoundingClientRect();const ev=(type,x)=>t.dispatchEvent(new PointerEvent(type,{clientX:x,clientY:r.top+10,pointerId:7,bubbles:true}));t.setPointerCapture=()=>{};t.hasPointerCapture=()=>true;ev('pointerdown',r.left+r.width*0.5);return 1})()`)
const dragged = Number(await bar(`t.getAttribute('aria-valuenow')`))
check('dragging on the scrubber jumps to that year', dragged >= 2012 && dragged <= 2014, `${dragged} on a bar ${Math.round(box.width)} px wide`)
await js(`[...document.querySelectorAll('[data-time-bar] button')].find(x=>x.textContent==='West Singhbhum').click(); 1`)
check('the West Singhbhum button flies there', await until(`window.__map.getZoom()>7.8 && window.__map.getCenter().lat<23.2 && window.__map.getCenter().lat>21.8`, 20000), '')
// the plain sentence, the mines beside the loss, and the satellite pictures by year
check('a place button explains the place in plain words', (await bar(`b.textContent`)).includes('Saranda iron ore belt'))
await js(`[...document.querySelectorAll('[data-time-bar] button')].find(x=>x.textContent==='Whole state').click(); 1`)
check('the bar says in plain words what green, red and amber mean', (await bar(`b.textContent`)).includes('Green is tree cover that stood in 2000') && (await bar(`b.textContent`)).includes('Most of the green is still standing'))
// only this year's loss, and two satellite years side by side
await key('Home'); await key('ArrowRight', 12)
await js(`[...document.querySelectorAll('[data-time-bar] button')].find(x=>x.textContent==='Just this year').click(); 1`)
check('"Just this year" shows the loss of the year alone, with earlier years faint', await until(`(()=>{const t=document.querySelector('[data-time-bar]').textContent;return t.includes('tree cover lost in this year (earlier years faint)')&&t.includes('All loss so far')})()`, 10000))
await js(`[...document.querySelectorAll('[data-time-bar] button')].find(x=>x.textContent==='All loss so far').click(); 1`)
check('it goes back to everything lost so far', await until(`document.querySelector('[data-time-bar]').textContent.includes('Just this year')`, 10000))
await js(`window.__setVis({protected:true}); 1`)
await sleep(600)
await js(`[...document.querySelectorAll('[data-time-bar] button')].find(x=>x.textContent==='Compare satellite pictures').click(); 1`)
check('the comparison view puts a second map and a handle over the map', await until(`!!document.querySelector('[data-compare] canvas') && !!document.querySelector('[data-compare-handle]') && document.querySelector('[data-time-bar]').textContent.includes('Left: 2000')`, 30000))
check('by default the two sides are the first and the last Landsat year (like with like), drawn as picture files', await until(`window.__map.getLayer('ctx-ls-state_r0c0')&&window.__map.getLayer('ctx-ls-saranda')&&window.__map.getSource('ctx-ls-state_r0c0').url.endsWith('state_r0c0_2025.jpg')&&['2016','2020','2025'].every(y=>(window.__map.getLayer('ctx-satyear-'+y)?window.__map.getLayoutProperty('ctx-satyear-'+y,'visibility'):'none')!=='visible')`, 20000))
check('the Landsat close-ups only draw once zoomed in', (await js(`window.__map.getLayer('ctx-ls-saranda').minzoom`)) >= 8)
const layerBox = (label) => js(`(()=>{const l=[...document.querySelectorAll('[data-layers] label')].find(x=>x.textContent.includes(${JSON.stringify(label)}));return l?l.querySelector('input').checked:null})()`)
check('while comparing, the other layers are put aside and the layers card is not covered', (await layerBox('Protected areas')) === false && (await js(`(()=>{const c=document.querySelector('[data-layers]');const r=c.getBoundingClientRect();const e=document.elementFromPoint(r.left+30,r.top+12);return !!e&&!!e.closest('[data-layers]')&&!e.closest('[data-compare]')})()`)) === true)
check('the mines stay on during the comparison', (await js(`window.__map.getLayoutProperty('ctx-mining-fill','visibility')`)) === 'visible')
await js(`(()=>{const s=[...document.querySelectorAll('[data-time-bar] select')][0];s.value='s2016';s.dispatchEvent(new Event('change',{bubbles:true}));return 1})()`)
await js(`(()=>{const s=[...document.querySelectorAll('[data-time-bar] select')][1];s.value='s2020';s.dispatchEvent(new Event('change',{bubbles:true}));return 1})()`)
check('the right year can be changed and then only that picture is drawn', await until(`document.querySelector('[data-time-bar]').textContent.includes('Right: 2020') && ['2025','2016'].every(y=>(window.__map.getLayer('ctx-satyear-'+y)?window.__map.getLayoutProperty('ctx-satyear-'+y,'visibility'):'none')==='none') && (window.__map.getLayer('ctx-satyear-2020')?window.__map.getLayoutProperty('ctx-satyear-2020','visibility'):'none')==='visible'`, 10000))
check('the Landsat picture goes when the right side is not Landsat', await until(`!window.__map.getLayer('ctx-ls-state_r0c0')`, 10000))
check('the left year can be changed', await until(`document.querySelector('[data-time-bar]').textContent.includes('Left: 2016')`, 10000))
await js(`(()=>{const h=document.querySelector('[data-compare-handle]');const r=h.parentElement.getBoundingClientRect();h.setPointerCapture=()=>{};h.hasPointerCapture=()=>true;h.dispatchEvent(new PointerEvent('pointerdown',{clientX:r.left+r.width*0.3,pointerId:3,bubbles:true}));return 1})()`)
check('dragging the handle moves the dividing line', await until(`(()=>{const h=document.querySelector('[data-compare-handle]');return Math.abs(Number(h.getAttribute('aria-valuenow'))-30)<=3 && document.querySelector('[data-compare]').style.clipPath.includes('inset')})()`, 10000))
await js(`[...document.querySelectorAll('[data-time-bar] button')].find(x=>x.textContent.startsWith('Tree cover loss')).click(); 1`)
check('leaving the comparison brings the other layers back', await until(`(()=>{const l=[...document.querySelectorAll('[data-layers] label')].find(x=>x.textContent.includes('Protected areas'));return !!l&&l.querySelector('input').checked})()`, 10000))
check('leaving the comparison hides the pictures', await until(`['2016','2020','2025'].every(y=>(window.__map.getLayer('ctx-satyear-'+y)?window.__map.getLayoutProperty('ctx-satyear-'+y,'visibility'):'none')==='none')`, 10000))
check('leaving the comparison removes the second map', await until(`!document.querySelector('[data-compare]') && !document.querySelector('[data-compare-handle]')`, 10000))
await js(`[...document.querySelectorAll('[data-time-bar] button')].find(x=>x.textContent==='Compare satellite pictures').click(); 1`)
await until(`!!document.querySelector('[data-compare]')`, 20000)
await js(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})); 1`)
check('Esc leaves the comparison', await until(`!document.querySelector('[data-compare]') && document.querySelector('[data-time-bar]').textContent.includes('tree cover')`, 10000))
check('the mines and quarries are on by default beside the loss', await until(`!!window.__map.getLayer('ctx-mining-fill') && [...document.querySelectorAll('[data-time-bar] button')].some(x=>x.textContent==='Hide mines')`, 30000))
await js(`[...document.querySelectorAll('[data-time-bar] button')].find(x=>x.textContent==='Hide mines').click(); 1`)
check('Hide mines hides them and the button says Show mines', await until(`window.__map.getLayoutProperty('ctx-mining-fill','visibility')==='none' && [...document.querySelectorAll('[data-time-bar] button')].some(x=>x.textContent==='Show mines')`, 10000))
await js(`[...document.querySelectorAll('[data-time-bar] button')].find(x=>x.textContent==='Show mines').click(); 1`)
check('Show mines brings them back', await until(`window.__map.getLayoutProperty('ctx-mining-fill','visibility')==='visible'`, 10000))
// with a district open its own figures are counted
await js(`document.querySelector('select')?.querySelectorAll('option')?.length; 1`)
await js(`(()=>{const s=document.querySelector('select');const o=[...s.options].find(x=>x.value==='Pashchimi Singhbhum');s.value=o.value;s.dispatchEvent(new Event('change',{bubbles:true}));return 1})()`)
check('with a district open the bar counts that district', await until(`(()=>{const b=document.querySelector('[data-time-bar]');return !!b&&b.textContent.includes('Pashchimi Singhbhum district')})()`, 20000))
await key('End')
check('with the district open the bar still says the span in words', String(await bar(`b.textContent`)).includes('Tree cover lost between 2001 and 2025'), String(await bar(`b.textContent`)).slice(0, 90))
await js(`(()=>{const s=document.querySelector('select');s.value='';s.dispatchEvent(new Event('change',{bubbles:true}));return 1})()`)
await js(`window.__setVis(${JSON.stringify({ ...off, districts: true })}); 1`)
check('switching the layer off removes the bar', await until(`!document.querySelector('[data-time-bar]')`, 10000))
check('with nothing to show the column closes and the map has its width back', await until(`document.querySelector('aside').getBoundingClientRect().width < 5`, 10000))
// the surface water comparison: its own card, a second map with the "before" picture, the other layers put aside, and one time view at a time
await js(`window.__setVis({ ...Object.fromEntries(window.__keys.map(x=>[x,false])), districts: true, protected: true, waterchange: true }); 1`)
check('the water comparison opens its card with the dividing line', await until(`!!document.querySelector('[data-year-bar]') && window.__map.getStyle().layers.some(l=>l.id.startsWith('ctx-wc-img')) && !!document.querySelector('[data-compare] canvas') && !!document.querySelector('[data-compare-handle]')`, 40000))
check('it names what each side is and what the colours mean', (await js(`(()=>{const t=document.querySelector('[data-year-bar]').textContent;return t.includes('Permanent water in two years')&&t.includes('no satellite data that year')&&t.includes('Only permanent water is shown')&&t.includes('Source: JRC Global Surface Water')})()`)) === true)
check('the two sides are 1990 and 2021 by default, and the left side can change year', (await js(`(()=>{const t=document.body.textContent;return t.includes('1990')&&t.includes('2021')})()`)) === true)
await js(`(()=>{const s=[...document.querySelectorAll('[data-year-bar] select')][0];s.value='2005';s.dispatchEvent(new Event('change',{bubbles:true}));return 1})()`)
check('picking 2005 on the left re-labels that side and the 1990 note goes', await until(`(()=>{const t=document.querySelector('[data-year-bar]').textContent;return !t.includes('did not see parts of the state')})() && [...document.querySelectorAll('[data-compare] span')].some(x=>x.textContent==='2005') || [...document.querySelectorAll('span')].some(x=>x.textContent==='2005')`, 10000))
check('the other layers are put aside and the layers card is not covered', (await layerBox('Protected areas')) === false && (await js(`(()=>{const c=document.querySelector('[data-layers]');const r=c.getBoundingClientRect();const e=document.elementFromPoint(r.left+30,r.top+12);return !!e&&!!e.closest('[data-layers]')&&!e.closest('[data-compare]')})()`)) === true)
await js(`[...document.querySelectorAll('[data-year-bar] button')].find(x=>x.textContent.startsWith('Chandil dam')).click(); 1`)
check('a dam button flies there and explains it with the year from the Dams register', await until(`window.__map.getZoom()>9.5 && Math.abs(window.__map.getCenter().lat-22.975)<0.3 && document.querySelector('[data-year-bar]').textContent.includes('completed in 1992')`, 20000))
await js(`window.__setVis({ forestloss: true }); 1`)
check('turning on the tree cover time view closes the water comparison (one at a time)', await until(`!document.querySelector('[data-year-bar]') && !!document.querySelector('[data-time-bar]') && !window.__map.getStyle().layers.some(l=>l.id.startsWith('ctx-wc-img'))`, 30000))
await js(`window.__setVis({ forestloss: false, waterchange: true }); 1`)
await until(`!!document.querySelector('[data-year-bar]')`, 30000)
await js(`document.querySelector('[data-year-bar] button[aria-label="Close the comparison"]').click(); 1`)
check('the close button closes it, takes the scene away and brings the other layers back', await until(`!document.querySelector('[data-year-bar]') && !document.querySelector('[data-compare]') && !window.__map.getStyle().layers.some(l=>l.id.startsWith('ctx-wc-img')) && (()=>{const l=[...document.querySelectorAll('[data-layers] label')].find(x=>x.textContent.includes('Protected areas'));return !!l&&l.querySelector('input').checked})()`, 15000))
await js(`window.dispatchEvent(new Event('resize')); 1`) // the screen changes: a card that was closed must not come back (it did, once)
await sleep(600)
check('a closed card does not come back when the window changes', await js(`!document.querySelector('[data-year-bar]') && !document.querySelector('[data-side-section="view"]')`))
await js(`window.__setVis({ forestloss: true }); 1`)
await until(`!!document.querySelector('[data-time-bar]')`, 30000)
await js(`document.querySelector('[data-time-bar] button[aria-label="Close the time view"]').click(); 1`)
check('the close button closes the time view and unchecks the layer', await until(`!document.querySelector('[data-time-bar]') && (()=>{const l=[...document.querySelectorAll('[data-layers] label')].find(x=>x.textContent.includes('Tree cover loss'));return !!l&&!l.querySelector('input').checked})()`, 10000))
const fac = JSON.parse(await js(`(async()=>{const fs=(await (await fetch('/city-packs/jharkhand/facilities.geojson')).json()).features.filter(f=>f.properties.group==='localgov'&&f.geometry.coordinates[0]>85.2&&f.geometry.coordinates[0]<85.5&&f.geometry.coordinates[1]>23.3&&f.geometry.coordinates[1]<23.5);const f=fs[0];return JSON.stringify({c:f.geometry.coordinates,n:f.properties.name})})()`))
const fp = await popupAt(fac.c[0], fac.c[1], 13, ['localgov'])
check('clicking a PMGSY block or panchayat headquarters opens its popup with the source', fp.includes('PMGSY Rural Facilities Dataset') && fp.includes('not a complete list'), fp.slice(0, 40))
const wb = JSON.parse(await js(`(async()=>{const fs=(await (await fetch('/city-packs/jharkhand/blocks.geojson')).json()).features;const f=fs.find(x=>x.properties.name==='Kanke')||fs[0];const ring=(f.geometry.type==='Polygon'?f.geometry.coordinates[0]:f.geometry.coordinates[0][0]);const inside=(x,y)=>{let c=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const [xi,yi]=ring[i],[xj,yj]=ring[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)c=!c}return c};const xs=ring.map(p=>p[0]),ys=ring.map(p=>p[1]);let best=null;for(let k=0;k<400&&!best;k++){const x=Math.min(...xs)+Math.random()*(Math.max(...xs)-Math.min(...xs)),y=Math.min(...ys)+Math.random()*(Math.max(...ys)-Math.min(...ys));if(inside(x,y))best=[x,y]}return JSON.stringify({c:best,n:f.properties.name})})()`))
const wp = await popupAt(wb.c[0], wb.c[1], 10, ['waterbodies'])
check('clicking a block opens its water bodies popup with counts and source', wp.includes('Water bodies') && wp.includes('By type') && wp.includes('Ponds') && wp.includes('Census of Water Bodies'), wp.slice(0, 50))
const vil = JSON.parse(await js(`(async()=>{const fs=(await (await fetch('/city-packs/jharkhand/places.geojson')).json()).features.filter(f=>f.properties.kind==='village'&&f.geometry.coordinates[0]>85.2&&f.geometry.coordinates[0]<85.4&&f.geometry.coordinates[1]>23.3&&f.geometry.coordinates[1]<23.4);const f=fs[0];return JSON.stringify({c:f.geometry.coordinates,n:f.properties.name})})()`))
const vp = await popupAt(vil.c[0], vil.c[1], 13.5, ['places'])
check('clicking a village opens its popup with land use and water sources', vp.includes('Village') && vp.includes('Land use') && vp.includes('Drinking water'), vp.slice(0, 40))

// the layers card: Defaults and All off, and the full-map pictures cover each other
await js(`window.__setVis(${JSON.stringify({ ...off, districts: true })}); 1`)
await clickButton('Defaults')
await sleep(1200)
const defaultsOn = await js(`[...document.querySelectorAll('label input[type=checkbox]')].filter(i=>i.checked&&i.closest('label')&&!/Satellite imagery$/.test(i.closest('label').textContent.trim()||'')).length`)
check('Defaults restores the starting layers', defaultsOn === 3, `${defaultsOn} on`)
await clickButton('All off')
await sleep(1200)
check('All off switches every layer off', (await js(`[...document.querySelectorAll('summary')].find(s=>s.textContent.includes('Map layers'))?.textContent||''`)).includes('0 of'), '')
await js(`window.__setVis(${JSON.stringify({ ...off, landcover: true })}); 1`)
await sleep(800)
await js(`[...document.querySelectorAll('label')].find(l=>/Elevation \\(colours\\)/.test(l.textContent)).querySelector('input').click(); 1`)
await sleep(1200)
check('switching on a full-map picture switches the others off', !(await js(`[...document.querySelectorAll('label')].find(l=>/Land cover/.test(l.textContent)).querySelector('input').checked`)))
await js(`window.__setVis(${JSON.stringify({ ...off, districts: true, landcover: true })}); 1`)

// the tilted state: a click on a district opens it
await js(`document.querySelectorAll('.maplibregl-popup').forEach(p=>p.remove()); document.querySelector('[data-info-card] button[aria-label=Close]')?.click(); 1`) // a popup left over from above would sit on the click
await clickButton('3D')
await until('Math.round(window.__map.getPitch())>=50', 40000)
await sleep(3000)
await js(`window.__map.jumpTo({center:[85.3,23.35],zoom:7.8,pitch:58,bearing:-10}); 1`)
await sleep(4000)
const rp = JSON.parse(await js(`JSON.stringify(window.__map.project([85.3,23.35]))`))
await click(Math.round(rp.x), Math.round(rp.y))
check('in the tilted state a click on a district opens it', await until(`document.querySelector('select').value==='Ranchi'`, 30000), await js(`document.querySelector('select').value`))
// the Heights slider changes the exaggeration
await js(`(()=>{const r=document.querySelector('input[aria-label="Height exaggeration"]');const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;set.call(r,'5');r.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`)
await sleep(2500)
check('the Heights slider sets the exaggeration', (await js(`window.__map.getTerrain()?.exaggeration`)) === 5, String(await js(`window.__map.getTerrain()?.exaggeration`)))
await js(`document.querySelector('[aria-label="Close the district and go back to the whole state"]')?.click(); 1`)
await sleep(3000)
await clickButton('3D')
await until('Math.round(window.__map.getPitch())===0', 40000)
await sleep(1500)

// Follow water on the Damodar
await js(`window.__map.jumpTo({center:[86.2,23.7],zoom:9.5}); 1`)
await sleep(5000)
await js(`window.__setVis({ waterflow: true }); 1`) // the Water flow layer switch
await sleep(1500)
const p = JSON.parse(await js(`JSON.stringify(window.__map.project([86.2,23.715]))`))
await click(Math.round(p.x), Math.round(p.y))
check('Follow water answers for a point on a river', await until(`document.body.textContent.includes('Surface flow from this point')`, 60000))
check('the answer says it is surface flow only and adds the ground water status of the block', await until(`document.body.textContent.includes('Surface flow only') && document.body.textContent.includes('Ground water here') && document.body.textContent.includes('Block status (CGWB 2025)')`, 30000))
check('the answer says how much of the path runs over very flat ground', await until(`document.body.textContent.includes('Very flat ground on the path')`, 30000))
check('the catchment and the path are drawn', await js(`!!window.__map.getLayer('ctx-water-catch') && !!window.__map.getLayer('ctx-water-path-line')`))
await js(`(()=>{const b=document.querySelector('[aria-label="Close the water trace"]');if(b)b.click();return 1})()`)
await sleep(1000)

// the assistant opens beside the map
await clickButton('Ask the map')
check('the assistant opens as a side panel', await until(`document.body.textContent.includes('Map assistant') && document.querySelector('aside').clientWidth>200`, 10000))

// the assistant starts Follow water (the model's answer is a fixed one unless ASSISTANT_URL is set)
// With ASSISTANT_URL set (an ingest service running the current code, e.g. http://localhost:8001) the real model answers.
const LIVE = process.env.ASSISTANT_URL
await js(LIVE
  ? `(()=>{const f=window.fetch;window.fetch=(u,o)=>f(String(u).includes('/jharkhand/ask')?${JSON.stringify(LIVE)}+'/jharkhand/ask':u,o);return 1})()`
  : `(()=>{const f=window.fetch;window.fetch=(u,o)=>String(u).includes('/jharkhand/ask')?Promise.resolve(new Response(JSON.stringify({reply:'Tracing the water from Bokaro.',actions:[{type:'follow_water',place:'Bokaro',river_name:null,lng:86.139,lat:23.67}]}),{status:200,headers:{'content-type':'application/json'}})):f(u,o);return 1})()`)
await js(`(()=>{const i=document.querySelector('aside button[aria-label="Send"]').closest('form').querySelector('input');const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;set.call(i,'Where does the water from Bokaro go?');i.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`)
await sleep(300)
await js(`document.querySelector('aside button[aria-label="Send"]').click(); 1`)
check('the assistant can start Follow water (and the layer switch follows)', await until(`document.body.textContent.includes('Surface flow from this point') && document.body.textContent.includes('the answer is on the map')`, 90000))

const errs = await errorsNow()
check('no errors in the page', errs.length === 0, errs.slice(0, 3).join(' | '))
const failed = results.filter((r) => !r).length
console.log(failed ? `\n${failed} of ${results.length} checks failed` : `\nall ${results.length} checks passed`)
done(failed ? 1 : 0)
