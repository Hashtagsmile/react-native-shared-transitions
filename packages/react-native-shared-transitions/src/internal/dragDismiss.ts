import type { Rect } from '../types'

// The interactive dismiss, modelled on Pinterest's (measured from a 60 fps
// screen recording): the hero follows the finger in every direction and
// shrinks only slowly, over a dark scrim, with the rest of the page riding
// along under it and fading out; let go and it flies home into its card from
// wherever it is.

/** How much the hero shrinks per screen height dragged down. Pinterest: about 0.36. */
export const DRAG_SHRINK_PER_SCREEN = 0.36
/** The smallest the hero gets under the finger. */
export const DRAG_MIN_SCALE = 0.5
/** How dark the scrim behind the dragged hero gets. Pinterest: about 0.85. */
export const DRAG_SCRIM_OPACITY = 0.85
/** An upward drag moves the hero this fraction of the way: it resists. */
export const DRAG_UP_RESISTANCE = 0.25
/** The scale by which the hero's corners have rounded to the card's. */
export const DRAG_ROUNDED_SCALE = 0.85
/**
 * The rest of the page rides along under the hero, and fades out into the
 * scrim between these two points of a downward drag (pt): whole for the first
 * 20, gone by 100. Pinterest's, measured; dragging back up fades it in again.
 */
export const DRAG_FADE_START = 20
export const DRAG_FADE_END = 100
/**
 * The page's background goes later, between these two points (pt): the text
 * fades out over it rather than over the feed, then it gives way to the feed.
 */
export const DRAG_BACKGROUND_FADE_START = 60
export const DRAG_BACKGROUND_FADE_END = 140

/** The hero under the finger: moved by the drag, and scaled about the point grabbed. */
export interface Drag {
  /** Offset (pt) from where the hero rests. */
  x: number
  y: number
  scale: number
  /** The point grabbed, relative to the hero's top-left corner; it stays under the finger. */
  pivotX: number
  pivotY: number
}

/** The hero's scale for a drag of `dy` (down is positive) on a screen `screenHeight` tall. */
export function dragScale(dy: number, screenHeight: number): number {
  'worklet'
  if (dy <= 0) return 1
  const scale = 1 - (DRAG_SHRINK_PER_SCREEN * dy) / screenHeight
  return scale < DRAG_MIN_SCALE ? DRAG_MIN_SCALE : scale
}

/** How far the hero moves for a finger's vertical travel `dy`: all of it down, less of it up. */
export function dragOffsetY(dy: number): number {
  'worklet'
  return dy < 0 ? dy * DRAG_UP_RESISTANCE : dy
}

/** Where the hero is under the finger: `rect` scaled about the grabbed point, then moved. */
export function draggedRect(rect: Rect, drag: Drag): Rect {
  'worklet'
  return {
    x: rect.x + drag.pivotX * (1 - drag.scale) + drag.x,
    y: rect.y + drag.pivotY * (1 - drag.scale) + drag.y,
    width: rect.width * drag.scale,
    height: rect.height * drag.scale,
  }
}

/**
 * The transform that keeps a screen-filling layer (the rest of the page, its
 * background) pinned to the dragged hero: scaled by the same amount about the
 * same grabbed point, and moved as far. `grabX`/`grabY` is where the hero was
 * grabbed and `centerX`/`centerY` the layer's centre, both in window
 * coordinates: React Native scales a view about its centre, so the translation
 * makes up the difference. `follow` (0–1) eases the layer onto the hero.
 */
export function pageTransform(
  drag: Pick<Drag, 'x' | 'y' | 'scale'>,
  grabX: number,
  grabY: number,
  centerX: number,
  centerY: number,
  follow = 1
) {
  'worklet'
  const scale = 1 + (drag.scale - 1) * follow
  return [
    { translateX: drag.x * follow + (1 - scale) * (grabX - centerX) },
    { translateY: drag.y * follow + (1 - scale) * (grabY - centerY) },
    { scale },
  ]
}

/** The dragged hero's corner radius: from its own toward the card's as it shrinks. */
export function draggedRadius(heroRadius: number, cardRadius: number, scale: number): number {
  'worklet'
  const t = (1 - scale) / (1 - DRAG_ROUNDED_SCALE)
  return heroRadius + (cardRadius - heroRadius) * (t > 1 ? 1 : t < 0 ? 0 : t)
}

/**
 * How far the drag has got, 0–1, for a downward drag `dy` (pt): 0 until
 * DRAG_FADE_START, 1 from DRAG_FADE_END. The rest of the page fades out by it
 * and the scrim darkens by it, so the page fades into the dark.
 */
export function dragAmount(dy: number): number {
  'worklet'
  const amount = (dy - DRAG_FADE_START) / (DRAG_FADE_END - DRAG_FADE_START)
  return amount < 0 ? 0 : amount > 1 ? 1 : amount
}

/** How far the page's background has faded for a downward drag `dy` (pt), 0–1. */
export function dragBackgroundAmount(dy: number): number {
  'worklet'
  const amount =
    (dy - DRAG_BACKGROUND_FADE_START) / (DRAG_BACKGROUND_FADE_END - DRAG_BACKGROUND_FADE_START)
  return amount < 0 ? 0 : amount > 1 ? 1 : amount
}

/**
 * The scrim's opacity: dark while the finger holds the hero (morph progress 1),
 * lifting over the start of the flight home (progress 1 → 0.6), so the feed is
 * back by the time the hero lands.
 */
export function scrimOpacity(amount: number, progress: number): number {
  'worklet'
  const lift = (progress - 0.6) / 0.4
  return DRAG_SCRIM_OPACITY * amount * (lift < 0 ? 0 : lift > 1 ? 1 : lift)
}
