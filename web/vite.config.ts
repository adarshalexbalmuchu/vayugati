import { execFile, execSync } from 'node:child_process'
import { createReadStream, existsSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Build-identifying constants (plan §15: "add a deployment version/build
// identifier"). Read once at build time, not runtime — falls back to
// 'unknown' rather than failing the build when .git is unavailable (a
// shallow-clone edge case on some CI runners), since a missing build id is
// a much smaller problem than a broken deploy.
function gitShortSha(): string {
  try {
    return execSync('git rev-parse --short HEAD').toString().trim()
  } catch {
    return 'unknown'
  }
}

// The "Air today" preview page (dev server only, see App.tsx) keeps its height files in public/air-scene. They are about 25 MB,
// and nothing in a production build can open them, so the build leaves them out.
const leaveOutPreviewData = {
  name: 'leave-out-air-scene-preview',
  apply: 'build' as const,
  closeBundle() {
    rmSync('dist/air-scene', { recursive: true, force: true })
  },
}

// "Air today" circle slabs (dev server only): /air-scene-api/circle?lat=&lon=&km= cuts the ground heights for that circle out of the local height tiles
// (ingest/scripts/jharkhand/air_scene_circle.py) and answers with where the files are. Numbers only go to the script as separate arguments, never through a shell.
const circleSlabs = {
  name: 'air-scene-circle-slabs',
  apply: 'serve' as const,
  configureServer(server: import('vite').ViteDevServer) {
    server.middlewares.use('/air-scene-api/circle', (req, res) => {
      const q = new URL(req.url ?? '', 'http://localhost').searchParams
      const [lat, lon, km] = ['lat', 'lon', 'km'].map((k) => Number(q.get(k)))
      const send = (code: number, body: object) => {
        res.statusCode = code
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify(body))
      }
      if (![lat, lon, km].every(Number.isFinite) || lat < 21 || lat > 26 || lon < 83 || lon > 88 || km < 2 || km > 30) {
        send(400, { error: 'lat 21-26, lon 83-88 and km 2-30 are needed' })
        return
      }
      const root = resolve(import.meta.dirname, '..')
      execFile(resolve(root, 'ingest/.venv/bin/python'), [resolve(root, 'ingest/scripts/jharkhand/air_scene_circle.py'), String(lat), String(lon), String(km)], { cwd: root, timeout: 120000 }, (err, stdout, stderr) => {
        if (err) send(500, { error: (stderr || String(err)).slice(-300) })
        else send(200, { base: `/air-scene-api/ground/${stdout.trim()}` })
      })
    })
    // The files are sent from here, not from public/: Vite lists public files when it starts and is slow to notice new ones, so a circle cut just now would be answered with the page's HTML.
    server.middlewares.use('/air-scene-api/ground', (req, res) => {
      const name = decodeURIComponent((req.url ?? '').split('?')[0].replace(/^\//, ''))
      const file = resolve(import.meta.dirname, 'public/air-scene/circles', name)
      if (!/^c_[0-9.]+_[0-9.]+_[0-9.]+\.(bin|json)$/.test(name) || !existsSync(file)) {
        res.statusCode = 404
        res.end('not found')
        return
      }
      res.setHeader('Content-Type', name.endsWith('.json') ? 'application/json' : 'application/octet-stream')
      res.setHeader('Cache-Control', 'no-store')
      createReadStream(file).pipe(res)
    })
  },
}

export default defineConfig({
  plugins: [react(), leaveOutPreviewData, circleSlabs],
  // MapLibre 6 starts its worker from a file next to the library (new URL(..., import.meta.url)); pre-bundling breaks that path.
  optimizeDeps: { exclude: ['maplibre-gl'] },
  define: {
    __BUILD_SHA__: JSON.stringify(process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? gitShortSha()),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  },
})
