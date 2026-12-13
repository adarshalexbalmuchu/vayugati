/**
 * "For now" switch (27 Nov 2026): the Jharkhand dashboard and its 3D slab open without a sign-in, so anyone with the link can look.
 * Set to false to put the sign-in back; nothing else needs to change.
 *
 * What it opens: /disum (the map; the old address /command sends on to it; shown as the Jharkhand map to a visitor who is not signed in) and /air-scene. Everything else (incidents,
 * tasks, sensors, settings, citizen and field pages) keeps its sign-in. A visitor has no account, so the database's own access rules
 * still apply to anything they might ask it for.
 */
export const PUBLIC_DASHBOARD: boolean = true

/** The one city a visitor sees. Used only when there is no sign-in, or when the city list cannot be read. */
export const PUBLIC_CITY = 'dhanbad' // the code of the Jharkhand map
export const PUBLIC_CITY_ROWS = [{ id: 2, city_code: PUBLIC_CITY, name: 'Dhanbad', is_active: true, config: {} }]
