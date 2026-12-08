/** Finger travel (pt) before the swipe-to-dismiss pan decides whether the touch is its own. */
export const DISMISS_ACTIVATION_SLOP = 12

export type DismissActivation = 'activate' | 'fail' | 'wait'

/**
 * Whether a touch that started on the hero is a swipe-to-dismiss, from how far
 * the finger has moved (`dx`, `dy`) and how far the surrounding scroll view is
 * scrolled (`scrollY`, 0 without one).
 *
 * - `activate`: a downward drag with the content at the top. The hero follows
 *   the finger.
 * - `fail`: an upward or sideways drag, or a downward one while scrolled down.
 *   The scroll view gets the touch.
 * - `wait`: still inside the slop; decide on a later move.
 *
 * `slop` has no default on purpose: this runs as a worklet, and the worklets
 * Babel plugin doesn't capture a module constant used only in a default
 * parameter, so on the UI thread it would throw (and abort the app). Callers
 * pass `DISMISS_ACTIVATION_SLOP` from their own worklet body, where it is captured.
 */
export function dismissActivation(
  dx: number,
  dy: number,
  scrollY: number,
  slop: number
): DismissActivation {
  'worklet'
  if (Math.abs(dx) > slop && Math.abs(dx) > Math.abs(dy)) return 'fail'
  if (dy < -slop) return 'fail'
  if (dy > slop) return scrollY > 0.5 ? 'fail' : 'activate'
  return 'wait'
}
