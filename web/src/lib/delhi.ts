/**
 * Delhi's air-quality platform (its pages, staff and citizen sign-in, and everything it reads from the database) is kept in the code but
 * switched off (owner, 29 Nov 2026). The Jharkhand map and its 3D view need none of it. To turn it back on, set VITE_DELHI_ON=true for the
 * web build and DELHI_ENABLED=true on the server (ingest/app/config.py).
 */
export const DELHI_ON: boolean = import.meta.env.VITE_DELHI_ON === 'true'
