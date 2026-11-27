#!/usr/bin/env node
/**
 * Checks that with a district open EVERY layer shows inside that district only: for each layer, switched on alone, the pixels
 * of the map outside the district must be the cover colour (nothing drawn). Reads the map's own canvas, so it sees exactly
 * what is drawn. Layers that are not drawn by the map itself (the on-demand water tool) are tested separately.
 *
 *   npm run dev            (one terminal)
 *   npm run test:cover     (another)
 */
import { spawn } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const URL = process.env.URL ?? 'http://localhost:5173/map-smoke.html'
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const DISTRICT = process.env.DISTRICT ?? 'Ranchi'
const PORT = 9448
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--window-size=1300,800', `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'cover-smoke-'))}`, 'about:blank'], { stdio: 'ignore' })
const done = (c) => { chrome.kill(); process.exit(c) }
let targets
for (let i = 0; i < 40; i++) { try { targets = await (await fetch(`http://localhost:${PORT}/json`)).json(); if (targets.some((t) => t.type === 'page')) break } catch { /* */ } await sleep(500) }
const page = targets?.find((t) => t.type === 'page')
if (!page) { console.error('Could not start Chrome'); done(2) }
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((r) => ws.addEventListener('open', r))
let id = 0
const pending = new Map()
ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id) } })
const call = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })) })
const js = async (e) => { const r = await call('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'script error'); return r.result?.result?.value }
const until = async (e, ms = 30000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(e)) return true; await sleep(500) } return false }

await call('Page.navigate', { url: URL })
await until('!!window.__map && !!window.__map.getSource && !!window.__map.getSource("ctx-state")', 60000)
await sleep(3000)
await js(`(()=>{const s=document.querySelector('select');s.value=${JSON.stringify(DISTRICT)};s.dispatchEvent(new Event('change'));return 1})()`)
await until(`document.body.textContent.includes('Population (2011)')`, 40000)
await sleep(5000)
// the side column opens and closes beside the map and the map follows it: wait until the camera has settled
await until('!window.__map.isMoving()', 30000)
await sleep(1500)

// the district polygon and a grid of sample points outside it (inside the state, away from the state outline)
await js(`(async()=>{
  const d=(await (await fetch('/city-packs/jharkhand/districts.geojson')).json()).features.find(f=>f.properties.name===${JSON.stringify(DISTRICT)});
  const st=(await (await fetch('/city-packs/jharkhand/state.geojson')).json()).features[0].geometry;
  const inRing=(r,x,y)=>{let o=false;for(let a=0,b=r.length-1;a<r.length;b=a++){const[xi,yi]=r[a],[xj,yj]=r[b];if((yi>y)!==(yj>y)&&x<((xj-xi)*(y-yi))/(yj-yi)+xi)o=!o}return o};
  const inGeom=(g,x,y)=>{const polys=g.type==='Polygon'?[g.coordinates]:g.coordinates;return polys.some(p=>inRing(p[0],x,y)&&!p.slice(1).some(h=>inRing(h,x,y)))};
  const c=window.__map.getCanvas(),r=c.getBoundingClientRect();
  const pts=[];
  for(let x=20;x<r.width-20;x+=22)for(let y=20;y<r.height-20;y+=22){
    const ll=window.__map.unproject([x,y]);
    if(inGeom(d.geometry,ll.lng,ll.lat)||!inGeom(st,ll.lng,ll.lat))continue;
    // keep away from the district and state outlines (the outlines are drawn above the cover on purpose)
    let ok=true;for(const [dx,dy] of [[-6,0],[6,0],[0,-6],[0,6],[-4,-4],[4,-4],[-4,4],[4,4],[-3,0],[3,0],[0,-3],[0,3]]){const q=window.__map.unproject([x+dx,y+dy]);if(inGeom(d.geometry,q.lng,q.lat)||!inGeom(st,q.lng,q.lat)){ok=false;break}}
    if(ok&&window.__map.queryRenderedFeatures([[x-9,y-9],[x+9,y+9]],{layers:['ctx-state-line']}).length)ok=false; // beside the state outline, which is meant to show
    if(ok)pts.push([x,y,ll.lng,ll.lat]);
  }
  window.__outside=pts;return pts.length})()`)
const nOut = await js('window.__outside.length')
console.log(`INFO  ${DISTRICT}: ${nOut} sample points outside the district, inside the state`)

// a sample: the colour of the map canvas at those points, read in the same frame as a render (no screenshot needed)
await js(`window.__sample=()=>new Promise(res=>{window.__map.once('render',()=>{const c=window.__map.getCanvas();const t=document.createElement('canvas');t.width=c.width;t.height=c.height;const x=t.getContext('2d');x.drawImage(c,0,0);const k=c.width/c.getBoundingClientRect().width;const bad=[];let n=0;for(const [,,lng,lat] of window.__outside){const q=window.__map.project([lng,lat]),px=q.x,py=q.y,rr=c.getBoundingClientRect();if(px<0||py<0||px>=rr.width||py>=rr.height)continue;const d=x.getImageData(Math.round(px*k),Math.round(py*k),1,1).data;n++;const m=[239,236,230];if(Math.abs(d[0]-m[0])>4||Math.abs(d[1]-m[1])>4||Math.abs(d[2]-m[2])>4)bad.push([Math.round(px),Math.round(py),d[0],d[1],d[2]])}res(JSON.stringify({n,bad:bad.length,first:bad.slice(0,3)}))});window.__map.triggerRepaint()})`)

const keys = JSON.parse(await js('JSON.stringify(window.__keys)'))
const off = Object.fromEntries(keys.map((k) => [k, false]))
const leaks = []
const skipped = ['waterflow']
let checked = 0
const only = process.env.ONLY ? process.env.ONLY.split(',') : null // e.g. ONLY=districts,roads to rerun some layers
for (const k of keys) {
  if (skipped.includes(k) || (only && !only.includes(k))) continue
  await js(`window.__setVis(${JSON.stringify({ ...off, [k]: true })}); 1`)
  await sleep(7000) // tiles and data
  const r = JSON.parse(await js('window.__sample()'))
  checked++
  const ok = r.bad === 0
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${k.padEnd(14)} ${r.bad} of ${r.n} outside points are not the cover colour${ok ? '' : '  e.g. ' + JSON.stringify(r.first)}`)
  if (!ok) leaks.push(k)
}
// all non-exclusive layers at once, and the columns in 3D
const allOn = Object.fromEntries(keys.map((k) => [k, !['satellite', 'landcover', 'nightlights', 'elevation', 'waterflow'].includes(k)]))
await js(`window.__setVis(${JSON.stringify(allOn)}); 1`)
await sleep(12000)
const all = JSON.parse(await js('window.__sample()'))
// every layer id a toggle is listed as controlling must really be on the map (a removed addLayer call would otherwise go unnoticed)
const absent = JSON.parse(await js(`JSON.stringify(Object.entries(window.__layerIds).flatMap(([key, ids]) => ids.filter((id) => !window.__map.getLayer(id)).map((id) => key + ':' + id)))`))
console.log(absent.length ? `NOTE  listed but not on the map: ${absent.join(', ')}` : 'PASS  every listed layer is on the map')
console.log(`${all.bad === 0 ? 'PASS' : 'FAIL'}  all layers on  ${all.bad} of ${all.n} outside points are not the cover colour`)
if (all.bad) leaks.push('all-on')
console.log(leaks.length ? `\nLEAKS: ${leaks.join(', ')}` : `\nall ${checked + 1} cases clean: nothing is drawn outside ${DISTRICT}`)
done(leaks.length ? 1 : 0)
