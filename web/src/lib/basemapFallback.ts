import type { StyleSpecification, TransformStyleFunction } from 'maplibre-gl'
import { FALLBACK_STYLE } from './basemaps'

export type BasemapStyle = string | StyleSpecification

/** How long a background map style may take before the next one is tried. */
export const STYLE_WAIT_MS = 12_000

const FREE_STYLE = 'https://tiles.openfreemap.org/styles/liberty'

/** What to try when the first background map does not load: the free street map, then the grey style that is written into the app (it
 *  needs nothing to load, so our own layers are always drawn, with or without the pictures behind them). */
export const styleFallbacks = (first: BasemapStyle): BasemapStyle[] => [FREE_STYLE, FALLBACK_STYLE].filter((s) => s !== first)

interface StyleHost {
  on(event: 'style.load' | 'error', listener: (e: { sourceId?: string }) => void): unknown
  off(event: 'style.load' | 'error', listener: (e: { sourceId?: string }) => void): unknown
  setStyle(style: BasemapStyle | null, options?: { diff?: boolean; transformStyle?: TransformStyleFunction }): unknown
}

/**
 * MapTiler can be unreachable without refusing the key (a blocked or weak network, an outage), and then the map stays empty, our own layers
 * with it. Until a first style has loaded, a failed or overdue one is replaced by the next. Once any has loaded, nothing is switched.
 * Returns what stops watching.
 */
export function fallBackWhenStyleFails(map: StyleHost, fallbacks: BasemapStyle[], transformStyle?: TransformStyleFunction, waitMs = STYLE_WAIT_MS): () => void {
  let next = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let done = false
  const stop = () => {
    done = true
    clearTimeout(timer)
    map.off('style.load', stop)
    map.off('error', failed)
  }
  const wait = () => {
    clearTimeout(timer)
    timer = setTimeout(replace, waitMs)
  }
  const replace = () => {
    if (done) return
    const style = fallbacks[next++]
    if (style === undefined) { stop(); return }
    console.warn('[map] the background map did not load; trying another')
    wait()
    // The failed style is dropped first. With a transform set (the map's own is passed on to every swap), MapLibre holds a new style back
    // until the current one has loaded, and a failed one never does.
    map.setStyle(null, { diff: false, transformStyle: undefined })
    map.setStyle(style, { diff: false, transformStyle })
  }
  // before a style is in, nothing but the style itself is being loaded; an error naming a source is about tiles, not the style
  const failed = (e: { sourceId?: string }) => { if (!e.sourceId) replace() }
  map.on('style.load', stop)
  map.on('error', failed)
  wait()
  return stop
}
