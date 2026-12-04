import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { UnitScene } from './unitScene'
import { Container, Em } from './ui'
import './node.css'

const CONTROL = 'inline-flex min-h-11 min-w-11 items-center justify-center text-sm font-medium text-ink-900/70 transition hover:text-ink-900'
// the slider's range; the scene draws the panel at the start angle
const ANGLE = { min: 10, max: 45, step: 5, start: 25 }
const NOTCHES = (ANGLE.max - ANGLE.min) / ANGLE.step + 1
const VIEWS = [
  { name: 'Front', on: false },
  { name: 'Below', on: true },
]
const MOUNTS = [
  { name: 'Pole', on: false },
  { name: 'Wall', on: true },
]
const RULE = 'border-ink-900/20 xl:border-t xl:pt-4'

/** Two words side by side, the chosen one underlined. */
function Choice({ label, options, value, onPick, className }: { label: string; options: { name: string; on: boolean }[]; value: boolean; onPick: (on: boolean) => void; className: string }) {
  return (
    <div role="group" aria-label={label} className={`flex items-center gap-4 xl:justify-between ${className}`}>
      <span aria-hidden className="hidden text-sm font-medium text-ink-900/70 xl:block">
        {label}
      </span>
      <span className="flex gap-4">
        {options.map((option) => (
          <button
            key={option.name}
            type="button"
            aria-pressed={value === option.on}
            onClick={() => onPick(option.on)}
            className={`min-h-11 border-b-2 text-sm font-medium transition ${
              value === option.on ? 'border-ink-900 text-ink-900' : 'border-transparent text-ink-900/55 hover:text-ink-900'
            }`}
          >
            {option.name}
          </button>
        ))}
      </span>
    </div>
  )
}

export default function NodePage() {
  const stageRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<UnitScene | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [turning, setTurning] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [below, setBelow] = useState(false)
  const [angle, setAngle] = useState(ANGLE.start)
  const [wall, setWall] = useState(false)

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

  const look = (fromBelow: boolean) => {
    sceneRef.current?.setBelow(fromBelow)
    setBelow(fromBelow)
  }

  const mount = (onWall: boolean) => {
    sceneRef.current?.setWall(onWall)
    setWall(onWall)
  }

  const tilt = (degrees: number) => {
    sceneRef.current?.setPanelAngle(degrees)
    setAngle(degrees)
  }

  const replay = () => {
    sceneRef.current?.reset()
    setBelow(false)
  }

  const fill = { '--fill': `${((angle - ANGLE.min) / (ANGLE.max - ANGLE.min)) * 100}%` } as CSSProperties

  return (
    <section className="relative flex h-[100svh] min-h-[640px] flex-col bg-gradient-to-b from-sky-300 via-sky-100 to-cream pt-32 text-ink-900 md:pt-28">
      <Container className="relative z-10 w-full">
        <h1 className="text-3xl font-semibold leading-tight tracking-[-0.015em] sm:text-5xl">
          The Vayu Gati <Em>node</Em>
        </h1>
        <p className="mt-2 text-sm text-ink-900/70">
          {below ? 'Concept design, seen from below, where it takes in the air.' : 'Concept design. Drag to turn it.'}
        </p>
      </Container>

      <div ref={stageRef} className="min-h-0 flex-1" />

      {state !== 'ready' && (
        <p role="status" className="absolute inset-x-0 top-1/2 text-center text-sm text-ink-900/70">
          {state === 'loading' ? 'Loading the 3D picture…' : 'The 3D picture could not be shown in this browser.'}
        </p>
      )}

      {/* one column beside the picture on wide screens; under it on narrower ones, the slider first */}
      {state === 'ready' && (
        <div className="z-10 mx-auto flex w-full max-w-xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 pb-3 xl:absolute xl:right-10 xl:top-1/2 xl:mx-0 xl:w-52 xl:-translate-y-1/2 xl:flex-col xl:flex-nowrap xl:items-stretch xl:gap-y-4 xl:p-0">
          <Choice label="View" options={VIEWS} value={below} onPick={look} className={`order-2 xl:order-1 ${RULE}`} />
          <Choice label="Mount" options={MOUNTS} value={wall} onPick={mount} className={`order-2 xl:order-1 ${RULE}`} />

          <div className={`order-1 w-full border-t pt-3 xl:order-2 ${RULE}`}>
            <div className="flex items-baseline justify-between xl:block">
              <label htmlFor="node-angle" className="text-sm font-medium text-ink-900/70">
                Panel angle
              </label>
              <output htmlFor="node-angle" className="font-display text-3xl italic leading-none tabular-nums xl:mt-2 xl:block xl:text-6xl">
                {angle}°
              </output>
            </div>
            <input
              id="node-angle"
              type="range"
              min={ANGLE.min}
              max={ANGLE.max}
              step={ANGLE.step}
              value={angle}
              onChange={(e) => tilt(Number(e.target.value))}
              style={fill}
              className="node-range mt-1"
            />
            <div aria-hidden className="-mt-1.5 flex justify-between px-[8.5px]">
              {Array.from({ length: NOTCHES }, (_, i) => (
                <span key={i} className="h-1.5 w-px bg-ink-900/30" />
              ))}
            </div>
            <div aria-hidden className="mt-1.5 hidden justify-between text-xs text-ink-900/55 xl:flex">
              <span>Flatter</span>
              <span>Steeper</span>
            </div>
          </div>

          <div className={`order-3 flex w-full items-center justify-end gap-1 xl:w-auto xl:justify-between ${RULE}`}>
            <button type="button" className={CONTROL} onClick={toggleTurning}>
              {turning ? 'Pause' : 'Play'}
            </button>
            <button type="button" className={CONTROL} onClick={replay}>
              Replay
            </button>
            <button type="button" className={`${CONTROL} text-xl`} aria-label="Zoom out" onClick={() => sceneRef.current?.zoom(1 / 1.2)}>
              −
            </button>
            <button type="button" className={`${CONTROL} text-xl`} aria-label="Zoom in" onClick={() => sceneRef.current?.zoom(1.2)}>
              +
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
