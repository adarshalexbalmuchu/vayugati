import { useEffect, useRef, useState } from 'react'
import type { UnitScene } from './unitScene'
import { Container, Em } from './ui'

const CONTROL = 'inline-flex min-h-11 min-w-11 items-center justify-center text-sm font-medium text-ink-900/70 transition hover:text-ink-900'

export default function NodePage() {
  const stageRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<UnitScene | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [turning, setTurning] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches)

  useEffect(() => {
    const host = stageRef.current
    if (!host) return
    const abort = new AbortController()
    setState('loading')
    // three.js is only downloaded by visitors of this page
    import('./unitScene')
      .then(({ createUnitScene }) => createUnitScene(host, abort.signal))
      .then((scene) => {
        if (abort.signal.aborted) return scene.dispose()
        sceneRef.current = scene
        setState('ready')
      })
      .catch((error) => {
        if (abort.signal.aborted) return
        console.error(error)
        setState('failed')
      })
    return () => {
      abort.abort()
      sceneRef.current?.dispose()
      sceneRef.current = null
    }
  }, [])

  const toggleTurning = () => {
    sceneRef.current?.setTurning(!turning)
    setTurning(!turning)
  }

  return (
    <section className="relative flex h-[100svh] min-h-[560px] flex-col bg-gradient-to-b from-sky-300 via-sky-100 to-cream pt-32 text-ink-900 md:pt-28">
      <Container className="relative z-10 w-full">
        <h1 className="text-3xl font-semibold leading-tight tracking-[-0.015em] sm:text-5xl">
          The Vayu Gati <Em>node</Em>
        </h1>
        <p className="mt-2 text-sm text-ink-900/70">Concept design. Drag to turn it.</p>
      </Container>

      <div ref={stageRef} className="min-h-0 flex-1" />

      {state !== 'ready' && (
        <p role="status" className="absolute inset-x-0 top-1/2 text-center text-sm text-ink-900/70">
          {state === 'loading' ? 'Loading the 3D picture…' : 'The 3D picture could not be shown in this browser.'}
        </p>
      )}

      {state === 'ready' && (
        <Container className="flex w-full items-center justify-end gap-5 pb-4">
          <button type="button" className={CONTROL} onClick={toggleTurning}>
            {turning ? 'Pause' : 'Play'}
          </button>
          <button type="button" className={CONTROL} onClick={() => sceneRef.current?.reset()}>
            Replay
          </button>
          <button type="button" className={`${CONTROL} text-xl`} aria-label="Zoom out" onClick={() => sceneRef.current?.zoom(1 / 1.2)}>
            −
          </button>
          <button type="button" className={`${CONTROL} text-xl`} aria-label="Zoom in" onClick={() => sceneRef.current?.zoom(1.2)}>
            +
          </button>
        </Container>
      )}
    </section>
  )
}
