/**
 * "Satellite imagery" and "Elevation (colours)" while the 3D view is on: there they are not layers laid over the ground but the ground
 * picture itself, so their two ticks say which one is on screen and switch it. One of them is always on (the ground must show something).
 */
export type SlabGroundKey = 'satellite' | 'elevation'

export const isSlabGroundKey = (key: string): key is SlabGroundKey => key === 'satellite' || key === 'elevation'

/** The ticks for the picture on screen: 'colours' is the ground coloured by height; every other value is a photograph from above. */
export const slabGroundTicks = (ground: string): Record<SlabGroundKey, boolean> => ({ satellite: ground !== 'colours', elevation: ground === 'colours' })

/** The picture to show after a tick changed. Unticking one shows the other. */
export const slabGroundAfter = (key: SlabGroundKey, checked: boolean): 'aerial' | 'colours' => ((key === 'elevation') === checked ? 'colours' : 'aerial')
