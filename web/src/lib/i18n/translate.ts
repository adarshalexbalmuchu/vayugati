/**
 * Shows the map's words in Hindi (hi.ts). The words on screen are looked up as they appear and put back when English is chosen, so
 * the controls themselves are written once. Anything not in the dictionary stays as it is. A part marked data-no-translate is left
 * alone altogether: the report, the sources list, the assistant's chat.
 */
import { DISTRICTS_HI, HI } from './hi'

export type Lang = 'en' | 'hi'
const KEY = 'vg-lang'

const district = (name: string): string | null => DISTRICTS_HI[name] ?? null
/** The Hindi of the two halves of the dictionary's "subject (detail)" entries, so a layer name shown in two lines is translated too. */
let halves: Map<string, string> | null = null
function half(text: string): string | null {
  if (!halves) {
    halves = new Map()
    const split = (t: string) => t.match(/^(.*?)\s*\((.*)\)\s*$/)
    for (const [en, hi] of Object.entries(HI)) {
      const a = split(en)
      const b = split(hi)
      if (a && b) { halves.set(a[1], b[1]); halves.set(a[2], b[2]) }
    }
  }
  return halves.get(text) ?? null
}
const known = (text: string): string | null => HI[text] ?? district(text) ?? half(text)

/** The chart headings of lib/charts.ts: their ranks and kinds of land. */
const rankHi = (r: string, of: string) => (r === 'the highest' ? `${of} ज़िलों में सबसे अधिक` : r === 'the lowest' ? `${of} ज़िलों में सबसे कम` : `${of} ज़िलों में स्थान ${r.replace(/\D+$/, '')}`)
const LAND_HI: Record<string, string> = { 'tree cover': 'वृक्ष आवरण', shrubland: 'झाड़ी भूमि', grassland: 'घास भूमि', cropland: 'खेती', 'built-up land': 'निर्मित क्षेत्र', 'bare land': 'बंजर भूमि', water: 'पानी', wetland: 'आर्द्र भूमि' }
const FOREST_HI: Record<string, string> = { 'very dense forest': 'अति सघन वन', 'moderately dense forest': 'मध्यम सघन वन', 'open forest': 'खुला वन' }
const DISTRICT_HI = (name: string) => DISTRICTS_HI[name] ?? name

/** Phrases with a number or a district in them. */
const PATTERNS: [RegExp, (m: RegExpMatchArray) => string | null][] = [
  [/^Show all (\d+) districts$/, (m) => `सभी ${m[1]} ज़िले दिखाएँ`],
  [/^Largest (tribe|caste) here: (.+), ([\d,]+) people$/, (m) => `यहाँ की सबसे बड़ी ${m[1] === 'tribe' ? 'जनजाति' : 'जाति'}: ${m[2]}, ${m[3]} लोग`],
  [/^Largest town here: (.+), ([\d,]+) people$/, (m) => `यहाँ का सबसे बड़ा नगर: ${m[1]}, ${m[2]} लोग`],
  [/^(.+): ([\d,]+) people, (the highest|the lowest|\d+(?:st|nd|rd|th)) of (\d+) districts$/, (m) => `${DISTRICT_HI(m[1])}: ${m[2]} लोग, ${rankHi(m[3], m[4])}`],
  [/^([\d.]+%) of (.+) is forest, (the highest|the lowest|\d+(?:st|nd|rd|th)) of (\d+) districts$/, (m) => `${DISTRICT_HI(m[2])} का ${m[1]} वन है, ${rankHi(m[3], m[4])}`],
  [/^Only 1 of (\d+) districts has a monitor in the national live feed$/, (m) => `${m[1]} में से सिर्फ़ 1 ज़िले का मॉनिटर राष्ट्रीय लाइव फ़ीड में है`],
  [/^(\d+) of (\d+) districts have a monitor in the national live feed$/, (m) => `${m[2]} में से ${m[1]} ज़िलों के मॉनिटर राष्ट्रीय लाइव फ़ीड में हैं`],
  [/^(.+) is the only district with a monitor in the national live feed$/, (m) => `${DISTRICT_HI(m[1])} अकेला ज़िला है जिसका मॉनिटर राष्ट्रीय लाइव फ़ीड में है`],
  [/^(.+) is one of (\d+) districts with a monitor in the national live feed$/, (m) => `राष्ट्रीय लाइव फ़ीड में मॉनिटर वाले ${m[2]} ज़िलों में ${DISTRICT_HI(m[1])} एक है`],
  [/^(.+) has manual monitoring, but no monitor in the national live feed$/, (m) => `${DISTRICT_HI(m[1])} में मैनुअल निगरानी है, पर राष्ट्रीय लाइव फ़ीड में कोई मॉनिटर नहीं`],
  [/^(.+) has no monitor in the national live feed or on the manual list$/, (m) => `${DISTRICT_HI(m[1])} का कोई मॉनिटर राष्ट्रीय लाइव फ़ीड या मैनुअल सूची में नहीं`],
  [/^(\d+) of (\d+) blocks here (?:is|are) rated over-exploited$/, (m) => `यहाँ के ${m[2]} में से ${m[1]} ब्लॉक अति-दोहित श्रेणी में`],
  [/^(\d+) of (\d+) blocks here (?:is|are) rated critical or semi-critical$/, (m) => `यहाँ के ${m[2]} में से ${m[1]} ब्लॉक गंभीर या अर्ध-गंभीर श्रेणी में`],
  [/^All (\d+) assessed blocks here are rated safe$/, (m) => `यहाँ आकलन वाले सभी ${m[1]} ब्लॉक सुरक्षित श्रेणी में`],
  [/^The one assessed block here is rated safe$/, () => 'यहाँ आकलन वाला एकमात्र ब्लॉक सुरक्षित श्रेणी में'],
  [/^No block here has been assessed$/, () => 'यहाँ किसी ब्लॉक का आकलन नहीं हुआ'],
  [/^Of every 100 squares of land, about (\d+) are (.+?)(?: and (\d+) (.+))?$/, (m) => {
    const a = LAND_HI[m[2]]
    const b = m[4] ? LAND_HI[m[4]] : ''
    return a && b != null ? `ज़मीन के हर 100 खानों में लगभग ${m[1]} ${a}${m[3] ? ` और ${m[3]} ${b}` : ''} के` : null
  }],
  [/^(Most|The largest part) of the forest here is (.+)$/, (m) => (FOREST_HI[m[2]] ? `यहाँ ${m[1] === 'Most' ? 'का अधिकांश वन' : 'वन का सबसे बड़ा हिस्सा'} ${FOREST_HI[m[2]]} है` : null)],
  [/^Forest · ([\d,.]+) km² by density$/, (m) => `वन · ${m[1]} वर्ग किमी, घनत्व के अनुसार`],
  [/^The whole bar is the ([\d,]+) Scheduled (Tribe|Caste) people counted here\. Pale: all others\.$/, (m) => `पूरी पट्टी यहाँ गिने गए ${m[1]} अनुसूचित ${m[2] === 'Tribe' ? 'जनजाति' : 'जाति'} के लोग हैं। हल्का हिस्सा: बाकी सभी।`],
  [/^(\d+) on$/, (m) => `${m[1]} चालू`],
  [/^Yearly mean, (\d{4})$/, (m) => `वार्षिक औसत, ${m[1]}`],
  [/^(.+) district website$/, (m) => (district(m[1]) ? `${district(m[1])} ज़िले की वेबसाइट` : null)],
  [/^Show the (\d+) on the map$/, (m) => `नक्शे पर की ${m[1]} परतें दिखाएँ`],
  [/^Hide the layers on the map$/, () => 'नक्शे पर की परतें छिपाएँ'],
  [/^Whole Jharkhand$/, () => 'पूरा झारखंड'],
  [/^Tell me about (.+)$/, (m) => (district(m[1]) ? `${district(m[1])} के बारे में बताइए` : null)],
  [/^Show coal mines and rivers in (.+)$/, (m) => (district(m[1]) ? `${district(m[1])} में कोयला खदानें और नदियाँ दिखाएँ` : null)],
  [/^Where does the water from (.+) go\?$/, (m) => (district(m[1]) ? `${district(m[1])} का पानी कहाँ जाता है?` : null)],
  [/^Legend \((\d+)\)$/, (m) => `${HI.Legend ?? 'Legend'} (${m[1]})`],
  [/^Show all (\d+) (tribes|castes)$/, (m) => `सभी ${m[1]} ${m[2] === 'tribes' ? 'जनजातियाँ' : 'जातियाँ'} दिखाएँ`],
  [/^limit ([\d.]+) mg\/L$/, (m) => `सीमा ${m[1]} mg/L`],
  [/^(.+): well tested 2024$/, (m) => `${m[1]}: 2024 में जाँचा गया कुआँ`],
  [/^Forest · ([\d,.]+) km²$/, (m) => `वन · ${m[1]} वर्ग किमी`],
  [/^Ground water · (\d+) blocks?$/, (m) => `भूजल · ${m[1]} ब्लॉक`],
  [/^(\d+) blocks?$/, (m) => `${m[1]} ब्लॉक`],
  [/^(\d+)(?:st|nd|rd|th) of (\d+)$/, (m) => `${m[2]} में स्थान ${m[1]}`],
  [/^‹ Back to (.+)$/, (m) => (district(m[1]) ? `‹ ${district(m[1])} पर वापस` : null)],
  [/^(.+) report$/, (m) => (district(m[1]) ? `${district(m[1])} की रिपोर्ट` : null)],
  [/^(.+) figures$/, (m) => (district(m[1]) ? `${district(m[1])} के आँकड़े` : null)],
  [/^Learn more about (.+)$/, (m) => (district(m[1]) ? `${district(m[1])} के बारे में और जानें` : null)],
  [/^(.+): (.+)$/, (m) => (district(m[1]) ? `${district(m[1])}: ${m[2]}` : null)],
  [/^(.+), ([\d,.]+%?)$/, (m) => (district(m[1]) ? `${district(m[1])}, ${m[2]}` : null)],
  [/^Satellite, (\d{4})( \(Landsat\))?$/, (m) => `उपग्रह चित्र, ${m[1]}${m[2] ?? ''}`],
  [/^Hills ×([\d.]+)$/, (m) => `पहाड़ ×${m[1]}`],
]

/** The Hindi for a piece of text, keeping the spaces around it; null when there is none. */
export function toHindi(text: string): string | null {
  const inner = text.replace(/\s+/g, ' ').trim()
  if (!inner) return null
  let found = known(inner)
  if (found == null) {
    for (const [pattern, make] of PATTERNS) {
      const m = inner.match(pattern)
      if (m) found = make(m)
      if (found != null) break
    }
  }
  if (found == null || found === inner) return null
  return `${/^\s/.test(text) ? ' ' : ''}${found}${/\s$/.test(text) ? ' ' : ''}`
}

export function storedLang(): Lang {
  try {
    const asked = new URLSearchParams(window.location.search).get('lang')
    if (asked === 'hi' || asked === 'en') localStorage.setItem(KEY, asked)
    return (asked ?? localStorage.getItem(KEY)) === 'hi' ? 'hi' : 'en'
  } catch {
    return 'en'
  }
}

export function rememberLang(lang: Lang): void {
  try { localStorage.setItem(KEY, lang) } catch { /* private window: the choice lasts until the page is left */ }
}

/** Translate everything under `root`, now and as it changes. Returns the way back to English. */
export function translatePage(root: HTMLElement = document.body): () => void {
  /** what each node said before, and what we made it say */
  const texts = new WeakMap<Text, { en: string; hi: string }>()
  const left = (n: Node) => {
    const el = n.nodeType === Node.ELEMENT_NODE ? (n as Element) : n.parentElement
    return !!el?.closest('script, style, [data-no-translate]')
  }
  const text = (n: Text) => {
    const had = texts.get(n)
    if (had && n.nodeValue === had.hi) return
    if (left(n)) return
    const en = n.nodeValue ?? ''
    const hi = toHindi(en)
    if (hi == null) {
      texts.delete(n)
      return
    }
    texts.set(n, { en, hi })
    n.nodeValue = hi
  }
  // a box's grey words are an attribute, not text
  const boxes = new Map<HTMLInputElement, string>()
  const placeholder = (el: Element) => {
    if (!(el instanceof HTMLInputElement) || !el.placeholder || boxes.has(el) || left(el)) return
    const hi = toHindi(el.placeholder)
    if (hi == null) return
    boxes.set(el, el.placeholder)
    el.placeholder = hi
  }
  const walk = (from: Node) => {
    if (from.nodeType === Node.TEXT_NODE) return text(from as Text)
    if (from instanceof Element) { placeholder(from); from.querySelectorAll('input[placeholder]').forEach(placeholder) }
    const it = document.createTreeWalker(from, NodeFilter.SHOW_TEXT)
    for (let n = it.nextNode(); n; n = it.nextNode()) text(n as Text)
  }
  const watch = new MutationObserver((changes) => {
    for (const c of changes) {
      if (c.type === 'characterData') text(c.target as Text)
      else c.addedNodes.forEach(walk)
    }
  })
  walk(root)
  watch.observe(root, { childList: true, characterData: true, subtree: true })
  document.documentElement.lang = 'hi'
  return () => {
    watch.disconnect()
    for (const [el, en] of boxes) el.placeholder = en
    const it = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    for (let n = it.nextNode(); n; n = it.nextNode()) {
      const had = texts.get(n as Text)
      if (had && n.nodeValue === had.hi) n.nodeValue = had.en
    }
    document.documentElement.lang = 'en'
  }
}
