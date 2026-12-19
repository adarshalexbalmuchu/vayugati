import { execSync } from 'node:child_process'
import { rmSync } from 'node:fs'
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

// The "Air today" scene reads its data from the public storage bucket (lib/airSceneData.ts). A laptop also keeps copies in public/air-scene (about 500 MB, git-ignored);
// a build must not carry them into dist, so the build leaves them out.
const leaveOutPreviewData = {
  name: 'leave-out-air-scene-preview',
  apply: 'build' as const,
  closeBundle() {
    rmSync('dist/air-scene', { recursive: true, force: true })
  },
}

export default defineConfig({
  plugins: [react(), leaveOutPreviewData],
  // The airport weather reports, passed through as vercel.json does on the site (lib/airportWeather.ts).
  server: {
    proxy: {
      '/wx/airports': { target: 'https://aviationweather.gov', changeOrigin: true, headers: { 'User-Agent': 'open-data-client/1.0' }, rewrite: () => '/api/data/metar?ids=VERC,VEDO,VEJS,VEBS,VEJH,VERK&format=json' },
    },
  },
  // MapLibre 6 starts its worker from a file next to the library (new URL(..., import.meta.url)); pre-bundling breaks that path.
  optimizeDeps: { exclude: ['maplibre-gl'] },
  // The -r2 suffix renames every built file once. A browser that saved the home page under an old file name (a missing file used to be answered with
  // the home page, cached for a year) would keep failing on that name; new names get a fresh fetch. Bump the suffix if that ever happens again.
  build: {
    rollupOptions: {
      output: {
        entryFileNames: 'assets/[name]-[hash]-r2.js',
        chunkFileNames: 'assets/[name]-[hash]-r2.js',
        assetFileNames: 'assets/[name]-[hash]-r2[extname]',
      },
    },
  },
  define: {
    __BUILD_SHA__: JSON.stringify(process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? gitShortSha()),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  },
})
