import type { Rect } from '../types'

/**
 * The least of a hero that must be on screen for it to fly home (see
 * `shareOnScreen`). Under it, as on a detail scrolled down past its hero, the
 * flight would come in from beyond the screen's edge, so the whole page shrinks
 * into the card instead (see internal/pageCollapse).
 */
export const MIN_SHARE_TO_FLY = 0.25

/**
 * How much of `rect`'s height is on a screen `screenHeight` tall, from 0 (none
 * of it) to 1 (all of it). `rect` is measured from the top of the screen.
 */
export function shareOnScreen(rect: Rect, screenHeight: number): number {
  if (rect.height <= 0) return 0
  const top = Math.max(rect.y, 0)
  const bottom = Math.min(rect.y + rect.height, screenHeight)
  return Math.max(bottom - top, 0) / rect.height
}
