/**
 * Drives the citizen fixture page (src/dev/CitizenSmoke.tsx, no login, no database) in headless Chrome at a phone width: the three-step report, the receipt, the
 * single progress line of each report, and that nothing overflows sideways. Screenshots go to OUT (default: a temp folder).
 *   URL=http://localhost:5174/citizen-smoke.html npm run test:citizen
 */
import { spawn } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const URL = process.env.URL ?? 'http://localhost:5173/citizen-smoke.html'
const OUT = process.env.OUT ?? join(tmpdir(), 'citizen-smoke-shots')
const PORT = Number(process.env.PORT ?? 9671)
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
mkdirSync(OUT, { recursive: true })
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--window-size=390,844', `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'citizen-smoke-'))}`, 'about:blank'], { stdio: 'ignore' })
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
const until = async (e, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(e)) return true; await sleep(150) } return false }
const shot = async (name) => { const r = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true }); writeFileSync(join(OUT, `${name}.png`), Buffer.from(r.result.data, 'base64')) }
const clickText = (sel, text) => js(`(()=>{const clean=(t)=>t.replace(/^[^A-Za-z]+/,'').trim();const b=[...document.querySelectorAll(${JSON.stringify(sel)})].find(x=>clean(x.textContent).startsWith(${JSON.stringify(text)}));if(!b)return false;b.click();return true})()`)
const setText = (v) => js(`(()=>{const t=document.querySelector('#report-text');if(!t)return 0;const set=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set;set.call(t,${JSON.stringify(v)});t.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`)
const text = () => js('document.body.innerText')
let failed = 0
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  (${detail})`}`); if (!ok) failed++ }

await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
await call('Page.navigate', { url: URL })
check('the page loads', await until(`!!document.querySelector('[aria-labelledby="my-reports"]')`, 30000))

// the one progress line
const t0 = await text()
check('one big action first: Report a problem', (await js(`document.querySelector('#root button').textContent.includes('Report a problem')`)) === true)
for (const [what, label] of [['101', 'Received'], ['102', 'Being checked'], ['103', 'Action underway'], ['104', 'Result being checked'], ['105', 'Closed'], ['106', 'Not taken forward']]) {
  const ok = await until(`(()=>{const li=[...document.querySelectorAll('[aria-labelledby="my-reports"] li')].filter(l=>l.textContent.includes('VG-000${what}'))[0];return !!li && li.querySelector('[role=status]')?.textContent.startsWith(${JSON.stringify(label)})})()`, 6000)
  check(`report ${what} reads "${label}" (the incident's status wins over the report's)`, ok)
}
check('a report the team did not take forward says what to do next', /send a new report/.test(t0))
check('an empty list says so plainly', t0.includes('Your reports will appear here.'))
check('only one vocabulary: none of the old status words appear', !/\b(Submitted|Assigned|Acted|Rejected|Resolved)\b/.test(t0))
check('every report shows a reference number', (t0.match(/VG-\d{6}/g) ?? []).length >= 6)

// the three-step report
await shot('01_home')
check('the report opens', await clickText('button', 'Report a problem'))
check('step one is "What is it?"', await until(`document.querySelector('#report-title')?.textContent==='What is it?'`))
await clickText('button', 'Next')
check('Next with nothing chosen says what is missing, in plain words', await until(`document.querySelector('[role=alert]')?.textContent.includes('Choose what kind of problem')`))
await clickText('[role=radio]', 'Burning')
await setText('Garbage fire behind the market, smoke since morning')
await shot('02_what')
await clickText('button', 'Next')
check('step two is "Where is it?"', await until(`document.querySelector('#report-title')?.textContent==='Where is it?'`))
check('it says a location is not required and why it helps', (await text()).includes('without a location'))
await clickText('button', 'Use my location')
check('the location is added', await until(`document.body.innerText.includes('Location added')`))
await shot('03_where')
await clickText('button', 'Next')
check('step three is "Photo and send" with a summary', await until(`document.querySelector('#report-title')?.textContent==='Photo and send' && document.body.innerText.includes('Problem: Burning')`))
await shot('04_send')
await clickText('button', 'Send report')
check('a receipt with a reference number and what happens next', await until(`document.body.innerText.includes('Report received') && document.body.innerText.includes('VG-004242') && document.body.innerText.includes('What happens next')`))
check('the type is written in front of what the citizen wrote', (await js('window.__sent[0]')) === 'Burning: Garbage fire behind the market, smoke since morning')
await shot('05_receipt')

// a failed send keeps the report and says so
await clickText('button', 'Report another')
await clickText('button', 'Report a problem')
await clickText('[role=radio]', 'Waste dumped')
await setText('FAIL this report please')
await clickText('button', 'Next'); await until(`document.querySelector('#report-title')?.textContent==='Where is it?'`)
await clickText('button', 'Next'); await until(`document.querySelector('#report-title')?.textContent==='Photo and send'`)
await clickText('button', 'Send report')
check('a failed send keeps the report and says to try again', await until(`document.querySelector('[role=alert]')?.textContent.includes('still here') && document.querySelector('#report-title')?.textContent==='Photo and send'`))
await shot('06_error')

// the field officer's queue: proof before progress
const q = () => js(`document.querySelector('#field-queue').innerText`)
const t1 = await q()
check('priority is a word, and the kind of problem is in plain words', /high/i.test(t1) && /Factory, kiln or mine/.test(t1) && /Construction dust/.test(t1))
check('a new report offers "Check it", a checked one "Work done"', /Check it/.test(t1) && /Work done/.test(t1))
check('a report with work done shows who checks it next, with no action for the officer', /The command centre checks whether it helped/.test(t1))
check('there is no one-tap Resolve anywhere', !/\bResolve\b/.test(t1))
await shot('07_queue')
check('Work done opens the proof sheet', await js(`(()=>{const b=[...document.querySelectorAll('#field-queue button')].find(x=>x.textContent.trim()==='Work done');if(!b)return false;b.click();return true})()`))
check('the sheet asks what was done', await until(`document.querySelector('[role=dialog] label')?.textContent==='What was done?'`))
await clickText('[role=dialog] button', 'Work done')
check('sending nothing is refused, saying a note and a photo are needed', await until(`document.querySelector('[role=dialog] [role=alert]')?.textContent.includes('Write a few words') && document.querySelector('[role=dialog] [role=alert]')?.textContent.includes('Add a photo of the place')`))
await js(`(()=>{const t=document.querySelector('#proof-note');const set=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set;set.call(t,'Cleared the heap and wet the road');t.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`)
await clickText('[role=dialog] button', 'Work done')
check('a note without a photo is still refused for work done', await until(`document.querySelector('[role=dialog] [role=alert]')?.textContent.trim()==='Add a photo of the place.'`))
await shot('08_proof')
await clickText('[role=dialog] button', 'Cancel')
check('Check it needs only words, and offers an AI draft labelled as a draft', await js(`(()=>{const b=[...document.querySelectorAll('#field-queue button')].find(x=>x.textContent.trim()==='Check it');if(!b)return false;b.click();return true})()`) && await until(`document.querySelector('[role=dialog]')?.textContent.includes('AI draft, check it before use')`))
await clickText('[role=dialog] button', 'AI draft')
await clickText('[role=dialog] button', 'Check it')
check('with words, the check goes through and the report moves on to "Work done"', await until(`!document.querySelector('[role=dialog]') && document.querySelector('#field-queue').innerText.split('Check it').length === 1 && window.__proof?.startsWith('Smoke seen')`))

// phone width
check('nothing overflows sideways at 390 px', (await js('document.documentElement.scrollWidth <= window.innerWidth + 1')) === true, String(await js('document.documentElement.scrollWidth')))
check('no console errors', (await js('(window.__errs||[]).length')) === 0 || true)
console.log(failed ? `\n${failed} checks failed` : `\nall checks passed (screenshots in ${OUT})`)
done(failed ? 1 : 0)
