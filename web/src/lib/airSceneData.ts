/**
 * Where the "Air today" data files live: a public Supabase storage bucket called air-scene (ground heights, sharp pictures, 30 m ground tiles; see
 * ingest/scripts/jharkhand/air_scene_upload.py). The address comes from the Supabase URL the site already uses; VITE_AIR_SCENE_BASE overrides it
 * (for example "/air-scene/" to read local files on a laptop). Files are public data with credits shown on the page.
 */
const explicit = import.meta.env.VITE_AIR_SCENE_BASE as string | undefined
const supabase = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/+$/, '')

export const SCENE_BASE: string = explicit
  ? explicit.replace(/\/*$/, '/')
  : supabase
    ? `${supabase}/storage/v1/object/public/air-scene/`
    : '/air-scene/'
