import { Link } from 'react-router-dom'
import { Band, Em, Lead, PageHero, TEXT_LINK } from './ui'

/**
 * What the site keeps and sends, as it is in the code (checked 18 Dec 2026: no cookies, no accounts; page visits are counted with Vercel Web Analytics, which sets no cookies; location is only used by
 * the switched-off Delhi screens). When a service is added to the site or the assistant, this page changes with it.
 */
const KEPT: [string, string][] = [
  ['In your browser only', 'Your language, the order and strength of the map layers you set, the map provider that worked for you, which first-time tips you have seen, and the layout chosen for your screen. These stay on your device. The site itself sets no cookies, and has no accounts or advertising.'],
  ['Your location', 'The public map does not ask for it.'],
]

const SENT: [string, string][] = [
  ['The website and its data', 'Pages come from our host, Vercel, and map data and terrain heights from our own data pages on GitHub. Like any web host, they see your IP address and which files you ask for.'],
  ['Counting visits', 'We count how many people open the site and which pages they open, using Vercel Web Analytics. It sets no cookies and does not follow you from one site to another. It records the page, the country, and the kind of browser and device, and keeps no name, email address or IP address. We use the counts only to see whether the site is being used.'],
  ['Ask the map', 'What you type, the last few messages of the conversation, which layers are on, the district you have open and the map zoom are sent to our assistant server and from there to an AI model made by Anthropic, which writes the reply. Our server does not save what you ask. It keeps your IP address in memory for a short time, only to limit how many questions one person can ask. Anthropic handles what it receives under its own terms. Please do not type personal details.'],
  ['The map background', 'The street map comes from MapTiler, or from OpenFreeMap when MapTiler cannot be used. The satellite pictures come from Esri. They see your IP address and the part of the map you are looking at.'],
  ['Fonts and weather', 'The site’s fonts come from Google Fonts. The weather shown comes from Open-Meteo, which is asked about the centre of each district, or in the 3D view the centre of the area shown (including one you draw), not about where you are. Both see your IP address. In districts with an airport, its weather report comes from the US National Weather Service (aviationweather.gov) through our site.'],
  ['Links', 'Source links and the LinkedIn link open other sites, with their own rules.'],
]

function Rows({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="mt-8 border-t border-ink-900/25">
      {rows.map(([name, text]) => (
        <div key={name} className="grid gap-2 border-b border-ink-900/15 py-5 sm:grid-cols-[14rem_1fr] sm:gap-8">
          <dt className="font-display text-2xl leading-tight">{name}</dt>
          <dd className="max-w-2xl leading-relaxed text-ink-900/80">{text}</dd>
        </div>
      ))}
    </dl>
  )
}

export default function PrivacyPage() {
  return (
    <>
      <PageHero
        title={
          <>
            What happens to <Em>your information</Em>
          </>
        }
        lead="Written as the site works today. We do not ask who you are, and we do not sell anything."
      />
      <Band tone="white">
        <h2 className="text-3xl font-semibold tracking-[-0.015em]">Kept on your device</h2>
        <Rows rows={KEPT} />
      </Band>
      <Band tone="cream">
        <h2 className="text-3xl font-semibold tracking-[-0.015em]">Sent to others</h2>
        <Lead className="mt-4 max-w-2xl">Your browser talks to these services when you use the site.</Lead>
        <Rows rows={SENT} />
        <p className="mt-10 max-w-2xl text-sm leading-relaxed text-ink-900/70">
          Last updated 18 December 2026. Questions about this page: <Link to="/contact" className={TEXT_LINK}>get in touch</Link>.
        </p>
      </Band>
    </>
  )
}
