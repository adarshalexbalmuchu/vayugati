/**
 * MapLibre, ready to use. Import MapLibre from here, not from 'maplibre-gl'.
 *
 * MapLibre 6 starts its tile worker from a separate file. Bundlers do not find that file by themselves, so the map would
 * stop with "Worker failed to load". Vite bundles the worker (with the shared code it imports) and gives its URL, and
 * MapLibre is told to use it, once, before any map is created. Living in one module that only the map pages import keeps
 * MapLibre out of the first download.
 */
import * as maplibregl from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { TERRAIN_PROTOCOL, fetchTerrainTile } from './terrainTiles'

maplibregl.setWorkerUrl(workerUrl)
// elevation tiles: our own over Jharkhand, the global ones elsewhere (lib/terrainTiles.ts)
maplibregl.addProtocol(TERRAIN_PROTOCOL, async (request, abort) => ({ data: await fetchTerrainTile(request.url, abort.signal) }))

export * from 'maplibre-gl'
