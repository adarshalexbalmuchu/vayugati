/**
 * Where the 3D slab's data files live (ground heights, sharp pictures, 30 m ground tiles): the public repository vayugati-slab-data, served by
 * GitHub Pages. They were in a Supabase storage bucket until its free data-transfer limit ran out and took the slab down with it.
 * To change the files, make them in web/public/air-scene (see ingest/scripts/jharkhand/air_scene_*.py) and push them to that repository.
 * VITE_AIR_SCENE_BASE overrides the address (for example "/air-scene/" to read local files on a laptop).
 * Files are public data with credits shown on the page.
 */
const PUBLIC_FILES = 'https://adarshalexbalmuchu.github.io/vayugati-slab-data/'

const explicit = import.meta.env.VITE_AIR_SCENE_BASE as string | undefined

export const SCENE_BASE: string = explicit ? explicit.replace(/\/*$/, '/') : PUBLIC_FILES
