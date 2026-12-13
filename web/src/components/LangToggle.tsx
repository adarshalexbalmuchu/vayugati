/** "हिन्दी | English" in the header of the Jharkhand map. English unless chosen; the choice is remembered on this device. */
import { useEffect, useState } from 'react'
import { rememberLang, storedLang, translatePage, type Lang } from '../lib/i18n/translate'

/** Said once when someone switches to Hindi: the map is mostly in Hindi, not all of it. Never translated by the page itself (it is both languages already). */
function HindiNote({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const t = window.setTimeout(onClose, 15000)
    return () => window.clearTimeout(t)
  }, [onClose])
  return (
    <div data-no-translate role="status" data-lang-note
      className="fixed right-3 top-14 z-50 max-w-[22rem] rounded-lg border border-slate-300 bg-white p-3 text-[13px] leading-snug text-slate-800 shadow-lg max-sm:left-3 max-sm:max-w-none">
      <p className="font-semibold">नक्शे का ज़्यादातर हिस्सा हिन्दी में है, पूरा नहीं।</p>
      <p className="mt-1 text-slate-600">डेटा के स्रोत और उनके नाम, कुछ लंबे नोट, सहायक के जवाब और जनजाति, ब्लॉक व बाँध जैसे नाम अभी अंग्रेज़ी में ही हैं।</p>
      <p className="mt-1.5 text-[12px] text-slate-500">Most of the map is in Hindi, not all of it. Data sources and their names, some long notes, the assistant&rsquo;s answers and names of tribes, blocks and dams are still in English.</p>
      <button type="button" onClick={onClose} className="focus-ring mt-2 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50">ठीक है · OK</button>
    </div>
  )
}

export default function LangToggle() {
  const [lang, setLang] = useState<Lang>(storedLang)
  const [note, setNote] = useState(false)
  useEffect(() => (lang === 'hi' ? translatePage() : undefined), [lang])
  const next: Lang = lang === 'hi' ? 'en' : 'hi'
  return (
    <>
      {/* the button names the language it switches to, in that language, and is never translated itself */}
      <button type="button" data-no-translate data-lang-toggle lang={next} onClick={() => { rememberLang(next); setLang(next); setNote(next === 'hi') }}
        aria-label={next === 'hi' ? 'हिन्दी में देखें (show in Hindi)' : 'Show in English'}
        className="focus-ring h-8 shrink-0 max-sm:h-11 max-sm:min-w-11 whitespace-nowrap rounded-md border border-slate-300 bg-white/90 px-2.5 text-xs font-semibold text-slate-800 hover:bg-white">
        {next === 'hi' ? 'हिन्दी' : 'English'}
      </button>
      {note && <HindiNote onClose={() => setNote(false)} />}
    </>
  )
}
