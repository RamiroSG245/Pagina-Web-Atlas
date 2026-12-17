/**
 * Timing shared by every "grid beam" pulse (/historial hero and home hero). The CSS keyframes
 * (`.grid-beam-*` in globals.css) work in normalized path length (pathLength=1), so these values
 * must stay in sync with them.
 */

/** Pulse speed in px per second. */
export const BEAM_SPEED = 240

/**
 * One cycle in path-length units: the head travels 1 (the whole trace) plus an off-path rest;
 * must match the `--beam-*` offsets and the node keyframes in globals.css.
 */
export const BEAM_CYCLE = 1.7

/** Seconds for one cycle along a trace of `length` px at `speed` px/s. */
export const beamDuration = (length: number, speed: number = BEAM_SPEED) => (length * BEAM_CYCLE) / speed
