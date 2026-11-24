# "Air today" 3D scene: where its data lives and how to rebuild it

Written 25 Nov 2026. The scene is part of the platform. Its data files are public data kept in a
**public Supabase storage bucket called `air-scene`** (not in git, not on Vercel). The page reads them from there (`web/src/lib/airSceneData.ts`:
`<VITE_SUPABASE_URL>/storage/v1/object/public/air-scene/`; set `VITE_AIR_SCENE_BASE` to read local files instead, e.g. `/air-scene/`).

| Folder in the bucket | What | Made by | Size |
|---|---|---|---|
| `terrain.bin/.json` | Dhanbad-Jharia box ground heights | `air_scene_terrain.py` | 1 MB |
| `districts/<slug>.bin/.json`, `index.json` | each district's ground heights (56 or 85 m cells) | `air_scene_districts.py` | 57 MB |
| `sentinel2/*.jpg`, `index.json`, `index_b.json` | sharp Sentinel-2 true-colour pictures (2025 dry-season median), 17-43 m a pixel | `ee_sentinel2.py` (Earth Engine) | 70 MB |
| `tiles30/<row>_<col>.bin`, `index.json` | the state's 30 m ground heights in 0.1 degree tiles (1,360 tiles), joined in the browser to cut a circle of 2-30 km radius | `air_scene_tiles.py` | 353 MB |

The state-wide Landsat and NO2 pictures are part of the site's own map data (`web/public/city-packs/jharkhand/`), not the bucket.

## How the page uses it

- `/air-scene` is behind the commander/admin login (like `/map`). Entry points inside the platform: the circle button in the header of the Overview and Map pages (shown only while the Jharkhand map is on the page), the "View as 3D slab" link in the open-district panel, and the same link on the "Around this site" circle card. In the dev server only, `/air-scene-dev` is the same page without the login (for browser checks).
- A district slab reads its own height file and picture(s) from the bucket. A circle (any radius from 2 to 30 km, centred anywhere in Jharkhand) fetches the 30 m tiles under its box in parallel and joins them in the browser (`web/src/lib/airSceneTiles.ts`); nothing runs on a server.
- The Vercel project needs `VITE_SUPABASE_URL` (it already has it for the rest of the site); the bucket address is built from it.

## Rebuild and upload

1. `ingest/.venv/bin/python ingest/scripts/jharkhand/air_scene_districts.py` (needs the FABDEM tiles in `data/jharkhand/sources/fabdem`)
2. `PYTHONPATH=.ee-tools ingest/.venv/bin/python ingest/scripts/jharkhand/ee_sentinel2.py <slug> ...` (see `docs/EARTH_ENGINE_PLAN.md`; the 19 lighter districts use `--side=2560 --grid=1 --index=index_b.json`)
3. `ingest/.venv/bin/python ingest/scripts/jharkhand/air_scene_tiles.py`
4. `ingest/.venv/bin/python ingest/scripts/jharkhand/air_scene_upload.py` (`--dry` to count first). It creates the bucket if needed, skips files already there with the same size, and always resends the `index*.json` lists. It uses `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` from `ingest/.env` and never prints the key.

## Limits and costs to watch

- Supabase free project: 1 GB storage (this bucket is about 480 MB, plus `report-photos`) and 5 GB a month of egress. One district view downloads about 5-15 MB; a big circle (30 km) about 13 MB of tiles. Files are cached (a day for data, an hour for the lists), which helps. If egress runs out, move the bucket to a paid plan or a CDN.
- Licences: ground heights are FABDEM V1-2 (University of Bristol, CC BY-NC-SA 4.0: non-commercial, share alike, credit shown on the page); pictures are Copernicus Sentinel-2 / Sentinel-5P data (free, credit shown) and USGS Landsat (public domain), read through Earth Engine's non-commercial tier. If the platform ever becomes commercial, the terrain and the Earth Engine use need a fresh look.
- Mine check (25 Nov 2026): the pictures agree with the mapped pit outlines; about three operating coal-mine points in the layer sit 0.7-5 km from any visible pit (Tetulmari, Brahmadiha, Religara). The points are shown as published and described on the page as reported positions, not pit shapes.
