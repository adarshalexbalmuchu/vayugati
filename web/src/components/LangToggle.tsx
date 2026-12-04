/** "हिन्दी | English" in the header of the Jharkhand map. English unless chosen; the choice is remembered on this device. */
import { useEffect, useState } from 'react'
import { rememberLang, storedLang, translatePage, type Lang } from '../lib/i18n/translate'

export default function LangToggle() {
  const [lang, setLang] = useState<Lang>(storedLang)
  useEffect(() => (lang === 'hi' ? translatePage() : undefined), [lang])
  const next: Lang = lang === 'hi' ? 'en' : 'hi'
  return (
    // the button names the language it switches to, in that language, and is never translated itself
    <button type="button" data-no-translate data-lang-toggle lang={next} onClick={() => { rememberLang(next); setLang(next) }}
      aria-label={next === 'hi' ? 'हिन्दी में देखें (show in Hindi)' : 'Show in English'}
      className="focus-ring h-8 shrink-0 max-sm:h-11 max-sm:min-w-11 whitespace-nowrap rounded-md border border-slate-300 bg-white/90 px-2.5 text-xs font-semibold text-slate-800 hover:bg-white">
      {next === 'hi' ? 'हिन्दी' : 'English'}
    </button>
  )
}
