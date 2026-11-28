# 3D slab (first called "Air today"): where its data lives and how to rebuild it

Written 25 Nov 2026, updated 28 Nov 2026. The slab is part of the platform. Its data files are public data kept in a **public GitHub repository,
`vayugati-slab-data`**, served by GitHub Pages (not in this repository, not on Vercel). The page reads them from there (the address is in
`web/src/lib/airSceneData.ts`; set `VITE_AIR_SCENE_BASE` to read local files instead, e.g. `/air-scene/`). Until 27 Nov 2026 they were in a
Supabase storage bucket; Supabase's free data-transfer limit ran out and the slab stopped loading.

| Folder | What | Made by | Size |
|---|---|---|---|
| `terrain.bin/.json` | Dhanbad-Jharia box ground heights | `air_scene_terrain.py` | 1 MB |
| `districts/<slug>.bin/.json`, `index.json` | each district's ground heights (56 or 85 m cells) | `air_scene_districts.py` | 57 MB |
| `sentinel2/*.jpg`, `index.json`, `index_b.json` | sharp Sentinel-2 true-colour pictures (2025 dry-season median), 17-43 m a pixel | `ee_sentinel2.py` (Earth Engine) | 70 MB |
| `tiles30/<row>_<col>.bin`, `index.json` | the state's 30 m ground heights in 0.1 degree tiles (1,360 tiles), joined in the browser to cut a circle of 2-30 km radius | `air_scene_tiles.py` | 353 MB |

The state-wide Landsat and NO2 pictures are part of the site's own map data (`web/public/city-packs/jharkhand/`), not the data repository.

## How the page uses it

- `/air-scene` is open to visitors while the dashboard is public (`web/src/lib/publicDashboard.ts`). Entry points inside the platform: the circle button in the header (press and drag on the map to draw the circle; the slab opens in the same tab), the "View as 3D slab" button in the open-district card, and the circle card's radius chips. In the dev server only, `/air-scene-dev` is the same page without any sign-in check (for browser checks).
- A district slab reads its own height file and picture(s) from the data repository. A circle (any radius from 2 to 30 km, centred anywhere in Jharkhand) fetches the 30 m tiles under its box in parallel and joins them in the browser (`web/src/lib/airSceneTiles.ts`); nothing runs on a server.
- The slab needs no Supabase setting and no server.

## Rebuild and publish

1. `ingest/.venv/bin/python ingest/scripts/jharkhand/air_scene_districts.py` (needs the FABDEM tiles in `data/jharkhand/sources/fabdem`)
2. `PYTHONPATH=.ee-tools ingest/.venv/bin/python ingest/scripts/jharkhand/ee_sentinel2.py <slug> ...` (see `docs/EARTH_ENGINE_PLAN.md`; the 19 lighter districts use `--side=2560 --grid=1 --index=index_b.json`)
3. `ingest/.venv/bin/python ingest/scripts/jharkhand/air_scene_tiles.py`
4. Copy the changed files from `web/public/air-scene/` (not `circles/`) into a clone of `vayugati-slab-data`, commit and push. GitHub Pages publishes them within a few minutes. (`air_scene_upload.py` sent them to Supabase and is no longer used.)

## Limits and costs to watch

- GitHub Pages: the published site may be up to 1 GB (the files are about 464 MB) with a soft limit of about 100 GB of traffic a month. One district view downloads about 5-15 MB; a big circle (30 km) about 13 MB of tiles. The repository is public, so anyone can download the files.
- Licences: ground heights are FABDEM V1-2 (University of Bristol, CC BY-NC-SA 4.0: non-commercial, share alike, credit shown on the page); pictures are Copernicus Sentinel-2 / Sentinel-5P data (free, credit shown) and USGS Landsat (public domain), read through Earth Engine's non-commercial tier. If the platform ever becomes commercial, the terrain and the Earth Engine use need a fresh look.
- Mine check (25 Nov 2026): the pictures agree with the mapped pit outlines; about three operating coal-mine points in the layer sit 0.7-5 km from any visible pit (Tetulmari, Brahmadiha, Religara). The points are shown as published and described on the page as reported positions, not pit shapes.

## Aerial picture (Esri), since 28 Nov 2026

The slab's opening ground picture is Esri World Imagery, fetched by the browser straight from `services.arcgisonline.com` (no file of ours). Credit is shown under the slab. No key is used yet: Esri's terms for this have **not** been confirmed; the owner chose to publish with the credit and to add an ArcGIS Location Platform key after the evaluation. If Esri refuses or blocks it, choose a satellite picture instead (or set the page's opening ground back to `'sharp'` in `AirScenePage.tsx`). Phones get a smaller whole-area picture and hold fewer sharp squares.

## Buildings and trees (trial, not published)

`ingest/scripts/jharkhand/slab_objects.py <District>` writes `web/public/air-scene/objects/` (Dhanbad: 17 MB). The tick box appears only where `objects/index.json` is found at the data address; the files have not been uploaded to the data repository, so the live site does not show it.
