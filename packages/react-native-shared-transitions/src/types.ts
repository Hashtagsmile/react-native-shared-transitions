import type { ReactNode } from 'react'
import type { AnimatedRef, SharedValue } from 'react-native-reanimated'

/** A rectangle in window (screen) coordinates. */
export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/**
 * How the source morphs into the target.
 * - `containerTransform` (default): interpolates width/height/corner-radius so the
 *   container itself grows. Best for images/cards whose child covers the box.
 * - `zoom`: same visual for v0.1 (kept as an explicit alias; distinct quality tiers land in a later version).
 */
export type SharedTransitionType = 'containerTransform' | 'zoom'

export interface SharedTransitionConfig {
  /** Morph style. Default `containerTransform`. */
  type?: SharedTransitionType
  /** Open/close morph duration in ms. Default `320`. */
  duration?: number
}

/** Registered source/target element the controller can drive. */
export interface SharedElementHandle {
  id: string
  /**
   * Measure the element's current rect relative to `origin`'s top-left corner
   * (the overlay's), or in window coordinates without one. Null if not measurable.
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  measure: (origin?: AnimatedRef<any> | null) => Promise<Rect | null>
  /** The React node to clone into the overlay. */
  getNode: () => ReactNode
  /** Corner radius to interpolate from/to. */
  getBorderRadius: () => number
  /** Config declared on the source. */
  getConfig: () => SharedTransitionConfig
  /** 0 = visible, 1 = hidden. Toggled while the overlay clone stands in for it. */
  hidden: SharedValue<number>
  /** Whether it takes part in transitions now (its `enabled` prop). Absent means yes. */
  isEnabled?: () => boolean
  /** Whether a destination's content is ready for the morph (its `ready` prop). Absent means yes. */
  isReady?: () => boolean
  /** On a card: called as a dismiss back to it starts (its `onDismissStart` prop). */
  onDismissStart?: () => void
  /**
   * The mounted view to take a picture of, in the provider's `snapshot` mode. Absent means the
   * element can't be pictured, and the clone re-renders its content.
   */
  getView?: () => unknown
}

/** Imperative controller returned by {@link useSharedTransition}. */
export interface SharedTransitionAPI {
  /** Begin a transition from the currently-mounted source with this `id`. Fire-and-forget. */
  begin: (id: string, config?: SharedTransitionConfig) => void
  /** Play the reverse morph for `id`, then invoke `onClose` (e.g. `router.back`). */
  dismiss: (id: string, onClose?: () => void) => void
  /** Is there a live (pending/open) transition for this id? */
  isActive: (id: string) => boolean
}
