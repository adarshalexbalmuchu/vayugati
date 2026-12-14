/**
 * Shows the map's words in Hindi (hi.ts). The words on screen are looked up as they appear and put back when English is chosen, so
 * the controls themselves are written once. Anything not in the dictionary stays as it is. A part marked data-no-translate is left
 * alone altogether: the report, the sources list, the assistant's chat.
 */
import { DISTRICTS_HI, HI } from './hi'
import { PATTERNS_COMPARE } from './hiCompare'
import { PATTERNS_WATER } from './hiWater'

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

/** The water card and the ground at a point (components/map/context/waterUseCard.ts, ViewControl.ts, lib/terrainAt.ts). */
const COMPASS_HI: Record<string, string> = { north: 'उत्तर', 'north-east': 'उत्तर-पूर्व', east: 'पूर्व', 'south-east': 'दक्षिण-पूर्व', south: 'दक्षिण', 'south-west': 'दक्षिण-पश्चिम', west: 'पश्चिम', 'north-west': 'उत्तर-पश्चिम' }
/** "under 2 %", "2 to 5 %", "over 60 %" */
const rangeHi = (r: string): string | null => {
  const a = r.match(/^(under|over) (\d+) %$/)
  if (a) return a[1] === 'under' ? `${a[2]} % से कम` : `${a[2]} % से अधिक`
  const b = r.match(/^(\d+) to (\d+) %$/)
  return b ? `${b[1]} से ${b[2]} %` : null
}
/** One part of a line such as "3.2 km down, 0.4 km off the path, 1,200 people in 2011". */
const detailPartHi = (p: string): string | null => {
  if (p === 'at the start') return 'शुरुआत में'
  if (p === 'the path runs through it') return 'रास्ता इसके बीच से गुज़रता है'
  if (p === 'no one counted in 2011') return '2011 में कोई गिना नहीं गया'
  let m = p.match(/^([\d.,]+) km down$/)
  if (m) return `${m[1]} किमी आगे`
  m = p.match(/^([\d.,]+) km off the path$/)
  if (m) return `रास्ते से ${m[1]} किमी दूर`
  m = p.match(/^([\d,]+) people in 2011$/)
  if (m) return `2011 में ${m[1]} लोग`
  m = p.match(/^boundary ([\d.,]+) km off the path$/)
  if (m) return `सीमा रास्ते से ${m[1]} किमी दूर`
  m = p.match(/^centre point ([\d.,]+) km off the path \(no boundary mapped\)$/)
  if (m) return `केंद्र बिंदु रास्ते से ${m[1]} किमी दूर (सीमा नक्शे में नहीं)`
  m = p.match(/^on (.+)$/)
  return m ? `${m[1]} पर` : null
}
const COUNTED = 'towns?|villages?|lakes? or ponds?|dams?|protected areas?|mines?, plants? or yards?'
const COUNTED_HI: [RegExp, string][] = [
  [/^towns?$/, 'नगर'], [/^villages?$/, 'गाँव'], [/^lakes? or ponds?$/, 'झील या तालाब'], [/^dams?$/, 'बाँध'], [/^protected areas?$/, 'संरक्षित क्षेत्र'], [/^mines?, plants? or yards?$/, 'खदानें, संयंत्र या भट्ठे'],
]
/** "2 towns, 5 villages and 1 dam" */
const countedHi = (list: string): string | null => {
  const pieces = list.match(new RegExp(`[\\d,]+ (?:${COUNTED})`, 'g'))
  if (!pieces) return null
  // nothing but the pieces and their joins may be left over
  if (list.replace(new RegExp(`[\\d,]+ (?:${COUNTED})`, 'g'), '').replace(/[,\s]|and/g, '') !== '') return null
  const out: string[] = []
  for (const p of pieces) {
    const at = p.indexOf(' ')
    const kind = COUNTED_HI.find(([re]) => re.test(p.slice(at + 1)))
    if (!kind) return null
    out.push(`${p.slice(0, at)} ${kind[1]}`)
  }
  return out.length === 1 ? out[0] : `${out.slice(0, -1).join(', ')} और ${out[out.length - 1]}`
}
/** How far the traced water goes, as the cards say it. */
const flowEndHi = (e: string): string | null => {
  let m: RegExpMatchArray | null
  if (e === 'out of Jharkhand at once: this point is at the state’s edge') return 'तुरंत झारखंड से बाहर चला जाता है: यह बिंदु राज्य की सीमा पर है'
  if ((m = e.match(/^([\d.,]+) km, then it leaves Jharkhand$/))) return `${m[1]} किमी बहता है, फिर झारखंड से बाहर चला जाता है`
  if ((m = e.match(/^([\d.,]+) km, to a low point with no outlet in the data$/))) return `${m[1]} किमी बहकर एक निचले बिंदु पर रुकता है, जिसका आँकड़ों में कोई निकास नहीं`
  if ((m = e.match(/^([\d.,]+) km, to the edge of the mapped area$/))) return `${m[1]} किमी बहकर नक्शे के क्षेत्र के किनारे तक पहुँचता है`
  if ((m = e.match(/^([\d.,]+) km \(path cut short\)$/))) return `${m[1]} किमी बहता है (रास्ता बीच में काटा गया)`
  if ((m = e.match(/^([\d.,]+) km, to the (.+) reservoir, where the model stops \(it does not follow water through a dam\)$/))) return `${m[1]} किमी बहकर ${m[2]} जलाशय तक पहुँचता है, जहाँ मॉडल रुक जाता है (वह पानी को बाँध के आर-पार नहीं ले जाता)`
  if ((m = e.match(/^about ([\d.,]+) km, then it leaves the area shown here$/))) return `लगभग ${m[1]} किमी बहता है, फिर यहाँ दिखाए इलाके से बाहर चला जाता है`
  if ((m = e.match(/^about ([\d.,]+) km$/))) return `लगभग ${m[1]} किमी बहता है`
  return null
}

/** Phrases with a number or a district in them. */
const PATTERNS: [RegExp, (m: RegExpMatchArray) => string | null][] = [
  ...PATTERNS_WATER.map(([re, make]): [RegExp, (m: RegExpMatchArray) => string | null] => [re, (m) => make(m, { end: flowEndHi, counted: countedHi, name: (n) => { const c = n.match(/^The ([\d.]+) km circle$/); return c ? `${c[1]} किमी का गोला` : district(n) ?? known(n) ?? n } })]),
  ...PATTERNS_COMPARE.map(([re, make]): [RegExp, (m: RegExpMatchArray) => string | null] => [re, (m) => make(m, district, (t) => known(t) ?? t)]),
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
  // the water card: the lines under each place, the counts, the sentence at the top, the notes
  [/^(?:at the start|the path runs through it|[\d.,]+ km down)(?:, (?:[\d.,]+ km down|[\d.,]+ km off the path|boundary [\d.,]+ km off the path|centre point [\d.,]+ km off the path \(no boundary mapped\)|[\d,]+ people in 2011|no one counted in 2011|on .+))*$/, (m) => {
    const parts = m[0].split(', ').map(detailPartHi)
    return parts.every((p) => p != null) ? parts.join(', ') : null
  }],
  [/^Show fewer$/, () => 'कम दिखाएँ'],
  [/^and (\d+) more( further down)?$/, (m) => `और ${m[1]} अन्य${m[2] ? ' आगे' : ''}`],
  [/^(and )?(\d+) without a name on the map$/, (m) => `${m[1] ? 'और ' : ''}${m[2]} नक्शे पर बिना नाम के`],
  [/^Nothing mapped lies within (\d+) km of the path\.$/, (m) => `रास्ते के ${m[1]} किमी के भीतर नक्शे में कुछ दर्ज नहीं है।`],
  [/^Mapped features within (\d+) km of the modelled surface-water path, ordered by distance downstream\.$/, (m) => `मॉडल किए गए सतही-जल रास्ते के ${m[1]} किमी के भीतर नक्शे में दर्ज चीज़ें, नीचे की ओर दूरी के क्रम में।`],
  [/^If something were spilled or let out at this point, the surface water would pass these, within (\d+) km of its path, in the order it reaches them\.$/, (m) => `अगर इस बिंदु पर कुछ गिरा या छोड़ा जाए, तो सतही पानी अपने रास्ते के ${m[1]} किमी के भीतर इन सबके पास से, पहुँचने के क्रम में, गुज़रेगा।`],
  [/^The land inside the blue area sends its water here( \(and more beyond the mapped area\))?\.$/, (m) => `नीले क्षेत्र के भीतर की ज़मीन अपना पानी यहाँ भेजती है${m[1] ? ' (और नक्शे के क्षेत्र से बाहर की भी)' : ''}।`],
  [/^The path is about ([\d.,]+) km long\. Only what is mapped is listed \(mines, plants and yards are a partial list\)\. A town is tested by its mapped boundary \(which can take in farmland or forest\) where it has one, otherwise \(and for every village\) by its centre point\. Population is Census 2011 for the whole settlement, not the corridor\. It shows where surface water goes, not how much, and not whether anything reaches the people or places named: it is not a measure of pollution or flooding\.$/, (m) =>
    `रास्ता लगभग ${m[1]} किमी लंबा है। केवल वही सूचीबद्ध है जो नक्शे पर दर्ज है (खदानों, संयंत्रों और भट्ठों की सूची अधूरी है)। नगर की जाँच उसकी नक्शे में दर्ज सीमा (जिसमें खेत या जंगल भी आ सकते हैं) से होती है जहाँ सीमा है, अन्यथा (और हर गाँव की) उसके केंद्र बिंदु से। जनसंख्या पूरी बस्ती की 2011 की जनगणना की है, केवल गलियारे की नहीं। यह दिखाता है कि सतही पानी कहाँ जाता है, कितना जाता है यह नहीं, और न यह कि कुछ नामित लोगों या जगहों तक पहुँचता है या नहीं: यह प्रदूषण या बाढ़ का माप नहीं है।`],
  [/^Water that falls here runs (.+?)\. (?:Within (\d+) km of that path the map shows (.+)|The map shows nothing within (\d+) km of that path)\.$/, (m) => {
    const end = flowEndHi(m[1])
    if (end == null) return null
    if (m[4]) return `यहाँ गिरा पानी ${end}। उस रास्ते के ${m[4]} किमी के भीतर नक्शे में कुछ दर्ज नहीं है।`
    const list = countedHi(m[3])
    return list == null ? null : `यहाँ गिरा पानी ${end}। उस रास्ते के ${m[2]} किमी के भीतर नक्शे में ${list} हैं।`
  }],
  [/^([\d,]+) \(largest: (.+)\)$/, (m) => `${m[1]} (सबसे बड़े: ${m[2]})`],
  [/^(.+) and (\d+) more$/, (m) => `${m[1]} और ${m[2]} अन्य`],
  // the ground at a point: steepness with its range, which way it faces, height
  [/^(Flat to very gently sloping|Gently sloping|Sloping|Strongly sloping|Moderately steep|Steep|Very steep) \((.+)\)$/, (m) => {
    const name = HI[m[1]]
    const range = rangeHi(m[2])
    return name && range ? `${name} (${range})` : null
  }],
  [/^(?:Slope )?(.+?)(?:, no clear direction|, faces (north|north-east|east|south-east|south|south-west|west|north-west))$/i, (m) => {
    const range = rangeHi(m[1].toLowerCase())
    if (!range) return null
    return m[2] ? `${range}, ${COMPASS_HI[m[2].toLowerCase()]} की ओर` : `ढलान ${range}, कोई साफ़ दिशा नहीं`
  }],
  [/^about ([\d,]+) m$/, (m) => `लगभग ${m[1]} मीटर`],
  [/^Height and ground are for (the middle of the circle|the point itself), from the FABDEM elevation model \(University of Bristol, 30 m, as it was in 2011 to 2015\): an estimate\. Steepness classes: FAO Guidelines for soil description \(2006\)\.$/, (m) =>
    `ऊँचाई और ज़मीन ${m[1] === 'the point itself' ? 'इसी बिंदु' : 'गोले के बीच'} की है, FABDEM ऊँचाई मॉडल (University of Bristol, 30 मीटर, जैसा 2011 से 2015 में था) से: यह एक अनुमान है। ढलान के वर्ग: FAO Guidelines for soil description (2006)।`],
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
