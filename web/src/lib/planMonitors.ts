/**
 * "Plan monitors" (the Dhanbad card that suggests where a new air monitor would fill a gap) is kept in the code but switched off
 * (owner, 4 Dec 2026: not useful for the public for now). To bring it back, build the web app with VITE_PLAN_MONITORS_ON=true.
 */
export const PLAN_MONITORS_ON: boolean = import.meta.env.VITE_PLAN_MONITORS_ON === 'true'
