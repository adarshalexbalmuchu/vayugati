import { afterEach, describe, expect, it, vi } from 'vitest'
import scriptRaw from '../../../ingest/scripts/jharkhand/terrain_tiles.py?raw'
import districtsRaw from '../../public/city-packs/jharkhand/districts.geojson?raw'
import odishaRaw from '../../public/city-packs/odisha/districts.geojson?raw'
import { TERRAIN_BOXES, TERRAIN_MAX_ZOOM, TERRAIN_MIN_ZOOM, fetchTerrainTile, globalTileUrl, isOwnTile, terrainTileRange, terrainTileUrl } from './terrainTiles'

describe('which elevation tile is loaded', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('uses the same squares and zooms as the script that builds the tiles', () => {
    const box = (b: readonly number[]) => `(${b.map((v) => v.toFixed(1)).join(', ')})`
    expect(scriptRaw).toContain(`BOXES = (${TERRAIN_BOXES.map(box).join(', ')})`)
    expect(scriptRaw).toContain(`MIN_ZOOM, MAX_ZOOM = ${TERRAIN_MIN_ZOOM}, ${TERRAIN_MAX_ZOOM}`)
    // as many tiles as the build wrote; a tile in both squares is one tile
    let count = 0
    for (let z = TERRAIN_MIN_ZOOM; z <= TERRAIN_MAX_ZOOM; z++) {
      const found = new Set<string>()
      for (const b of TERRAIN_BOXES) {
        const r = terrainTileRange(z, b)
        for (let x = r.x[0]; x < r.x[1]; x++) for (let y = r.y[0]; y < r.y[1]; y++) found.add(`${x}/${y}`)
      }
      count += found.size
    }
    expect(count).toBe(10955)
  })

  it('covers every district of both states at every zoom', () => {
    const all = (c: unknown): number[][] => (typeof (c as number[])[0] === 'number' ? [c as number[]] : (c as unknown[]).flatMap(all))
    for (const [raw, districts] of [[districtsRaw, 24], [odishaRaw, 30]] as const) {
      const features = (JSON.parse(raw) as { features: { geometry: { coordinates: unknown } }[] }).features
      expect(features).toHaveLength(districts)
      for (const f of features) {
        for (const [lon, lat] of all(f.geometry.coordinates)) {
          for (const z of [TERRAIN_MIN_ZOOM, 9, TERRAIN_MAX_ZOOM]) {
            const x = Math.floor(((lon + 180) / 360) * 2 ** z)
            const y = Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * 2 ** z)
            if (!isOwnTile(z, x, y)) throw new Error(`no tile of ours at ${lon},${lat}, zoom ${z}`)
          }
        }
      }
    }
  })

  it('takes the global tile outside the square and above or below our zooms', () => {
    // Delhi, and a zoom we did not build
    expect(isOwnTile(12, 2926, 1708)).toBe(false)
    expect(terrainTileUrl(12, 2926, 1708)).toBe(globalTileUrl(12, 2926, 1708))
    expect(isOwnTile(4, 11, 6)).toBe(false)
    expect(isOwnTile(13, 6025, 3550)).toBe(false)
    // the Damodar spot where the global tiles read 829 m
    expect(terrainTileUrl(12, 3024, 1775)).toContain('terrain/12/3024/1775.webp')
  })

  it('falls back to the global tile when ours cannot be fetched', async () => {
    const asked: string[] = []
    vi.stubGlobal('fetch', async (url: string) => {
      asked.push(url)
      return url.endsWith('.webp') ? new Response('', { status: 404 }) : new Response(new Uint8Array([1, 2, 3]))
    })
    const data = await fetchTerrainTile('vgdem://12/3024/1775')
    expect(data.byteLength).toBe(3)
    expect(asked).toEqual([terrainTileUrl(12, 3024, 1775), globalTileUrl(12, 3024, 1775)])
  })

  it('does not fetch anything more once the map has given up on the tile', async () => {
    const abort = new AbortController()
    abort.abort()
    const asked: string[] = []
    vi.stubGlobal('fetch', async (url: string) => {
      asked.push(url)
      throw new DOMException('aborted', 'AbortError')
    })
    await expect(fetchTerrainTile('vgdem://12/3024/1775', abort.signal)).rejects.toThrow('aborted')
    expect(asked).toHaveLength(1)
  })
})
