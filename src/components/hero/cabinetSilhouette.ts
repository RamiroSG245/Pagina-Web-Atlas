/**
 * Outline of the 3D enclosure in the hero video (public/media/hero), normalized to the 720×900
 * frame (x, y in 0–1). Traced from the union of every intro and loop frame (luminance above the
 * #090e1b backdrop), so it covers the door at any angle, the body and the stand; the space
 * between the legs is filled in. Regenerate it if the render changes.
 */
export const CABINET_OUTLINE: readonly (readonly [number, number])[] = [
  [0.625, 0.111], [0.41, 0.128], [0.215, 0.128], [0.035, 0.139], [0.042, 0.7], [0.111, 0.711],
  [0.34, 0.717], [0.299, 0.867], [0.285, 0.867], [0.285, 0.883], [0.604, 0.883], [0.59, 0.917],
  [0.618, 0.917], [0.688, 0.883], [0.708, 0.883], [0.792, 0.85], [0.743, 0.706], [0.757, 0.411],
  [0.75, 0.156], [0.785, 0.156], [0.785, 0.133], [0.688, 0.111],
]

/**
 * Solid part of the enclosure (open door + body), same units. Routes never cross it: a pulse
 * there would only be invisible length. They may still reach the outline and fade into it.
 */
export const CABINET_CORE = { left: 0.1, top: 0.2, right: 0.7, bottom: 0.64 } as const
