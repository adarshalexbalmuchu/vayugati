import { Link } from 'react-router-dom'
import { CONTACT_EMAIL } from '../lib/contact'
import { BTN_PRIMARY, Band, Em, Lead, PageHero, TEXT_LINK } from './ui'

const LINKEDIN = 'https://www.linkedin.com/in/adarshalexbalmuchu/'
const EMAIL = CONTACT_EMAIL

const mail = (subject: string, body: string) => `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
const REPORT = mail('Vayu Gati: report a problem', 'Where I saw it (the page address, or the layer and place):\n\nWhat looked wrong:\n\nWhat I expected:\n')
const ASK = mail('Vayu Gati: a question', '')

export default function ContactPage() {
  return (
    <>
      <PageHero
        title={
          <>
            Get <Em>in touch</Em>
          </>
        }
        lead="For questions, for something that looks wrong on the map or in the data, and for partnerships and pilots."
      />
      <Band tone="white">
        <div className="grid gap-12 md:grid-cols-2">
          <div>
            <h2 className="font-display text-3xl leading-tight">
              Something looks <Em>wrong?</Em>
            </h2>
            <Lead className="mt-3 max-w-md">A place on the wrong side of a boundary, a figure that does not match its source, a layer that will not load. Tell us where you saw it and we will look.</Lead>
            <a href={REPORT} className={`${BTN_PRIMARY} mt-6`}>Report a problem</a>
          </div>
          <div>
            <h2 className="font-display text-3xl leading-tight">
              A question, <Em>or an idea</Em>
            </h2>
            <p className="mt-3 max-w-md text-lg leading-relaxed">
              Write to <a href={ASK} className={TEXT_LINK}>{EMAIL}</a>, or find Adarsh Alex Balmuchu, Founder, on{' '}
              <a href={LINKEDIN} target="_blank" rel="noopener noreferrer" className={TEXT_LINK}>LinkedIn</a>.
            </p>
            <p className="mt-6 max-w-md text-sm leading-relaxed text-ink-900/70">
              Your email address is used only to reply. How the site treats your information is on the <Link to="/privacy" className={TEXT_LINK}>privacy page</Link>.
            </p>
          </div>
        </div>
      </Band>
    </>
  )
}
