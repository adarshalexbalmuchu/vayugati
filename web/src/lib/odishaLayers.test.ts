import { afterEach, describe, expect, it, vi } from 'vitest'

/** The map as opened on ?state=odisha: the state is read once when the modules load, so they are loaded again under that address. */
async function odisha() {
  vi.resetModules()
  vi.stubGlobal('window', { location: { pathname: '/disum', search: '?state=odisha' } })
  return {
    state: await import('./mapState'),
    layers: await import('./contextLayers'),
    topics: await import('../components/map/context/yearTopics'),
    pack: await import('../components/map/context/pack'),
  }
}

const built = Object.keys(import.meta.glob('../../public/city-packs/odisha/*', { query: '?url' })).map((p) => p.split('/').pop())
const JHARKHAND = /Jharkhand|Ranchi|Dhanbad|Jamshedpur|Singhbhum|Saranda|Chandil|1,085/

describe('Odisha', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  it('has every file its map asks for', async () => {
    const { state, pack } = await odisha()
    expect(state.MAP_STATE.slug).toBe('odisha')
    for (const key of state.MAP_STATE.files!) expect(built, key).toContain(pack.FILES[key as keyof typeof pack.FILES])
  })

  it('has the pictures behind every compare view and the flood layer', async () => {
    const { topics } = await odisha()
    for (const t of Object.values(topics.YEAR_TOPICS)) {
      expect(built, t.key).toContain(t.manifest)
      if (t.brighten) expect(built, t.key).toContain(`${t.brighten.folder}.json`)
    }
    for (const o of Object.values(topics.OVERLAYS)) expect(built, o.key).toContain(o.manifest)
  })

  it('never shows words about Jharkhand on a layer it lists', async () => {
    const { state, layers, topics } = await odisha()
    const listed = layers.CONTEXT_LAYER_DEFS.filter((d) => state.hasLayer(d.key))
    expect(listed).toHaveLength(state.MAP_STATE.layers!.length)
    for (const d of listed) expect(`${d.label} ${d.note} ${layers.CONTEXT_SOURCES[d.key].join(' ')}`, d.key).not.toMatch(JHARKHAND)
    for (const t of Object.values(topics.YEAR_TOPICS)) expect(JSON.stringify(t), t.key).not.toMatch(JHARKHAND)
  })
})
