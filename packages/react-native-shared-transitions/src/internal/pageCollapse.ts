import { makeMutable, type SharedValue } from 'react-native-reanimated'
import type { Rect } from '../types'

/**
 * A close from a detail whose hero is scrolled out of view (see
 * internal/onScreen): there is no hero on screen to fly home, so the whole
 * page shrinks into the card instead. The provider sets the card's place and
 * turns it on; the detail's layers follow it (useSharedElementDismiss).
 */
export interface CollapseValues {
  /** 1 while the page shrinks into the card. */
  on: SharedValue<number>
  /** The card, in window coordinates, and its corner radius. */
  x: SharedValue<number>
  y: SharedValue<number>
  width: SharedValue<number>
  height: SharedValue<number>
  radius: SharedValue<number>
}

export const makeCollapse = (): CollapseValues => ({
  on: makeMutable(0),
  x: makeMutable(0),
  y: makeMutable(0),
  width: makeMutable(0),
  height: makeMutable(0),
  radius: makeMutable(0),
})

/**
 * The page's scale at morph progress `p` (1 = the open page, 0 = on the card):
 * down to the card's width, kept uniform so the page is not distorted. A
 * screen is taller for its width than most cards, so the page ends a little
 * taller than the card, centred on it and faded out (see collapseOpacity).
 */
export function collapseScale(cardWidth: number, screenWidth: number, p: number): number {
  'worklet'
  if (screenWidth <= 0 || cardWidth <= 0) return 1
  return 1 + (cardWidth / screenWidth - 1) * (1 - p)
}

/**
 * The transform that shrinks a full-screen layer onto `card` as `p` goes from
 * 1 to 0: its centre moves to the card's, and it scales to the card's width.
 * React Native scales a view about its centre, so a translation is all that
 * is needed besides.
 */
export function collapseTransform(card: Rect, screenWidth: number, screenHeight: number, p: number) {
  'worklet'
  const t = 1 - p
  return [
    { translateX: (card.x + card.width / 2 - screenWidth / 2) * t },
    { translateY: (card.y + card.height / 2 - screenHeight / 2) * t },
    { scale: collapseScale(card.width, screenWidth, p) },
  ]
}

// Declared before the worklet that reads it: a worklet captures what it uses
// when it is defined, and a constant declared further down is still undefined.
/** The progress under which the shrinking page fades (see collapseOpacity). */
export const COLLAPSE_FADE_UNTIL = 0.55

/**
 * The shrinking page's opacity at `p`: whole for the first part of the way,
 * so it reads as the page itself going into the card, then fading out over the
 * card, which shows under it.
 */
export function collapseOpacity(p: number): number {
  'worklet'
  const t = p / COLLAPSE_FADE_UNTIL
  return t >= 1 ? 1 : t <= 0 ? 0 : t
}
/**
 * The corner radius to give the shrinking layer so that it looks rounded like
 * the card when it lands: a layer's radius is scaled with it, so the style's
 * value is the visible one divided by the scale.
 */
export function collapseRadius(cardRadius: number, scale: number, p: number): number {
  'worklet'
  return scale > 0 ? (cardRadius * (1 - p)) / scale : 0
}
