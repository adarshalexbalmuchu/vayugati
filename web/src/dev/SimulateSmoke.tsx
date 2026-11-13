/**
 * Development only: the What If page on its own (no login), with a handle on `window` for scripts that drive it.
 * Not imported by the app and not part of the production build.
 */
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import '../index.css'
import { SimulateWorkspace } from '../pages/SimulatePage'

const center: [number, number] = [86.47, 23.84]
;(window as unknown as Record<string, unknown>).__errs = []
window.addEventListener('error', (e) => ((window as unknown as { __errs: string[] }).__errs).push(`window: ${e.message}`))
createRoot(document.getElementById('root')!).render(
  <MemoryRouter>
    <SimulateWorkspace center={center} zoom={9} cityCode="dhanbad" onMap={(m) => { (window as unknown as Record<string, unknown>).__map = m }} />
  </MemoryRouter>,
)
