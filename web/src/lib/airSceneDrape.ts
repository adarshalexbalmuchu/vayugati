/**
 * The platform's own data layers on the 3D slab.
 *
 * The map page draws every layer with MapLibre (styles, colours, legends, district-by-district data). Rather than draw them a second time,
 * the slab asks a hidden MapLibre map of the same layers to draw the area it shows, looking straight down, over the same Web Mercator box as the
 * ground picture. The picture is then laid over the ground in 3D (engine.setDrape), cut to the area's outline like everything else.
 * So a layer looks the same here as on the map, and a layer added to the map later can be offered here by adding its key to DRAPE_KEYS.
 *
 * Left out: the pictures that need a base map or their own time controls (satellite, relief, elevation, and the "change over time" views),
 * the click-to-trace water tool (the slab has its own Follow water), and name labels (they need a font; the slab draws its own town names).
 */
import * as maplibregl from './maplibre'
import { CONTEXT_GROUPS, type CityContextLayerKey, type CityContextVisibility } from './contextLayers'
import { addAll } from '../components/map/context/layers'
import { addLazyLayers } from '../components/map/context/layers'
import { LAYERS, MASK_DISTRICT, MASK_STATE } from '../components/map/context/ids'
import { loadLandcover, loadPack } from '../components/map/context/pack'
import { mercatorCanvasSize } from './airScene'
import { SLAB_COAL } from './airSceneLegend'

type Box = [number, number, number, number] // west, south, east, north

/** Layers the slab can show (everything else in the map's list is left out, see the note above). */
const LEFT_OUT = new Set<CityContextLayerKey>([
  'satellite', 'elevation', 'relief', 'waterflow',
  'forestloss', 'waterchange', 'lightschange', 'builtchange', 'burnchange', 'no2change', 'rainchange',
])

/** The map's own groups, with the layers the slab cannot show taken out (a group with nothing left is dropped). */
export const DRAPE_GROUPS: { label: string; keys: CityContextLayerKey[] }[] = CONTEXT_GROUPS
  .map((g) => ({ label: g.label, keys: g.keys.filter((k) => !LEFT_OUT.has(k)) }))
  .filter((g) => g.keys.length > 0)

export const DRAPE_KEYS: CityContextLayerKey[] = DRAPE_GROUPS.flatMap((g) => g.keys)

/** Every layer off. */
export function allOff(): CityContextVisibility {
  return Object.fromEntries(Object.keys(LAYERS).map((k) => [k, false])) as CityContextVisibility
}

const BLANK = { version: 8 as const, sources: {}, layers: [] }


export class LayerDrape {
  private map: maplibregl.Map | null = null
  private host: HTMLDivElement | null = null
  private ready: Promise<boolean> | null = null
  private disposed = false
  private seq = 0
  readonly size: { w: number; h: number }

  /** `bbox` is the ground picture's box in degrees (the same box the ground picture covers). */
  constructor(private bbox: Box, private base: string, maxDim = 2048) {
    this.size = mercatorCanvasSize(bbox, maxDim)
  }

  private start(): Promise<boolean> {
    if (this.ready) return this.ready
    this.ready = (async () => {
      const [data, landcover] = await Promise.all([loadPack(this.base), loadLandcover(this.base)])
      if (this.disposed) return false
      const host = document.createElement('div')
      host.setAttribute('aria-hidden', 'true')
      host.style.cssText = `position:fixed;left:-20000px;top:0;width:${this.size.w}px;height:${this.size.h}px;pointer-events:none`
      document.body.appendChild(host)
      this.host = host
      const map = new maplibregl.Map({
        container: host,
        style: BLANK,
        bounds: this.bbox,
        fitBoundsOptions: { padding: 0, animate: false },
        interactive: false,
        attributionControl: false,
        fadeDuration: 0,
        pixelRatio: 1,
        canvasContextAttributes: { preserveDrawingBuffer: true },
      })
      this.map = map
      await new Promise<void>((res) => map.once('load', () => res()))
      if (this.disposed) return false
      addAll(map, data, allOff(), landcover, this.base)
      // the covers that hide everything outside Jharkhand (and outside an open district) on the map page are not wanted here
      for (const id of [MASK_DISTRICT, MASK_STATE]) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'none')
      for (const id of ['ctx-coaloutlines-fill', 'ctx-coalboundaries-fill']) if (map.getLayer(id)) map.setPaintProperty(id, 'fill-color', SLAB_COAL)
      for (const id of ['ctx-coaloutlines-line', 'ctx-coalboundaries-line']) if (map.getLayer(id)) map.setPaintProperty(id, 'line-color', SLAB_COAL)
      // tested wells are raised as pins that can be opened, so the map's flat dot is not painted as well
      if (map.getLayer('ctx-watertests')) { map.setPaintProperty('ctx-watertests', 'circle-opacity', 0); map.setPaintProperty('ctx-watertests', 'circle-stroke-opacity', 0) }
      // the slab raises a cube for each mine with no outline, so the map's ring for it is not drawn as well
      if (map.getLayer('ctx-coalmines')) map.setPaintProperty('ctx-coalmines', 'circle-stroke-opacity', 0)
      return true
    })()
    return this.ready
  }

  /** Draw the layers that are on and give the picture (null if it could not be drawn). Calls that overlap: only the last one finishes. */
  async render(visible: CityContextVisibility): Promise<HTMLCanvasElement | null> {
    const mine = ++this.seq
    const ok = await this.start().catch(() => false)
    const map = this.map
    if (!ok || !map || this.disposed || mine !== this.seq) return null
    for (const [key, ids] of Object.entries(LAYERS)) {
      for (const id of ids) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visible[key as CityContextLayerKey] ? 'visible' : 'none')
    }
    // the heavy layers (all mines, water bodies, facilities, the satellite water picture) arrive the first time they are switched on
    await addLazyLayers(map, this.base, () => visible).catch(() => false)
    if (this.disposed || mine !== this.seq) return null
    // a symbol layer needs a font, and this map has none: keep names off
    for (const l of map.getStyle().layers) if (l.type === 'symbol') map.setLayoutProperty(l.id, 'visibility', 'none')
    for (const id of LAYERS.districts) if (map.getLayer(id) && id.endsWith('-fill')) map.setLayoutProperty(id, 'visibility', 'none') // the district shading is a map-page aid, not a data layer
    await settle(map)
    if (this.disposed || mine !== this.seq) return null
    const out = document.createElement('canvas')
    out.width = this.size.w
    out.height = this.size.h
    const ctx = out.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(map.getCanvas(), 0, 0, out.width, out.height)
    return out
  }

  dispose(): void {
    this.disposed = true
    try {
      this.map?.remove()
    } catch {
      /* already gone */
    }
    this.host?.remove()
    this.map = null
    this.host = null
  }
}

/** Wait until the map has drawn everything it is loading (with a limit, so a layer that cannot load does not hold the picture back). */
function settle(map: maplibregl.Map): Promise<void> {
  return new Promise((res) => {
    let done = false
    const finish = () => {
      if (done) return
      done = true
      res()
    }
    const t = setTimeout(finish, 20000)
    const check = () => {
      if (map.loaded() && !map.isMoving()) {
        clearTimeout(t)
        // one more frame, so the canvas holds what was just drawn
        map.once('render', finish)
        map.triggerRepaint()
      } else map.once('idle', check)
    }
    map.triggerRepaint()
    map.once('idle', check)
  })
}
