import React from 'react'
import { type StyleProp, type ViewStyle } from 'react-native'
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  useAnimatedRef,
} from 'react-native-reanimated'
import { useSharedTransitionController } from './context'
import { measureAsync } from './internal/measure'
import type { SharedElementHandle, SharedTransitionType } from './types'

export interface SharedElementProps {
  /** Match id — the SAME id on the source card and the destination hero. */
  id: string
  children: React.ReactNode
  style?: StyleProp<ViewStyle>
  /** Corner radius to interpolate during the morph. Default 0. */
  borderRadius?: number
  /** Morph style, declared on the source. Default `containerTransform`. */
  type?: SharedTransitionType
  /** Open/close morph duration (ms), declared on the source. Default 320. */
  duration?: number
  /**
   * Whether this element takes part in transitions. Default true. Several elements can share an
   * `id`, such as the slides of a hero carousel: only an enabled one is the source or the
   * destination. Set `enabled={index === activeIndex}` and the destination follows the carousel,
   * so a dismiss shrinks the slide on screen back into the card.
   */
  enabled?: boolean
  /**
   * On a destination: whether its content is ready to show, such as its image having loaded.
   * While false, the morph waits for it, for at most 250 ms. Default true.
   */
  ready?: boolean
  /**
   * On a card: called as a swipe or the back button starts closing its detail screen, before the
   * card is measured for the flight home. Scroll your list here (without animating) to bring the
   * card into view, or to put it at the top as Pinterest does; the hero then flies to it there.
   */
  onDismissStart?: () => void
}

/**
 * Marks a node as a shared element. Put one on the source card and one with the
 * same `id` on the destination hero. Navigation-agnostic: pair with any
 * `router.push` / `navigation.navigate`, or use `<Link.Zoom>` from the
 * `react-native-shared-transitions/expo-router` entry to do both at once.
 */
export function SharedElement({
  id,
  children,
  style,
  borderRadius = 0,
  type,
  duration,
  enabled = true,
  ready = true,
  onDismissStart,
}: SharedElementProps) {
  const controller = useSharedTransitionController()
  const aref = useAnimatedRef<Animated.View>()
  const hidden = useSharedValue(0)

  // Latest values captured for the handle getters (kept current across renders).
  const childrenRef = React.useRef(children)
  childrenRef.current = children
  const radiusRef = React.useRef(borderRadius)
  radiusRef.current = borderRadius
  const configRef = React.useRef({ type, duration })
  configRef.current = { type, duration }
  const enabledRef = React.useRef(enabled)
  enabledRef.current = enabled
  const readyRef = React.useRef(ready)
  readyRef.current = ready
  const onDismissStartRef = React.useRef(onDismissStart)
  onDismissStartRef.current = onDismissStart

  const handle = React.useRef<SharedElementHandle>({
    id,
    measure: (origin) => measureAsync(aref, origin),
    getNode: () => childrenRef.current,
    getBorderRadius: () => radiusRef.current,
    getConfig: () => ({ type: configRef.current.type, duration: configRef.current.duration }),
    hidden,
    isEnabled: () => enabledRef.current,
    isReady: () => readyRef.current,
    onDismissStart: () => onDismissStartRef.current?.(),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    getView: () => (aref as any).current,
  }).current

  // Register / unregister with the provider.
  React.useEffect(() => {
    if (!controller) return
    return controller.register(handle)
  }, [controller, handle])

  // If a transition is already pending for this id when we mount, we are the
  // destination: hide immediately (avoid double-vision) and claim it as target.
  React.useLayoutEffect(() => {
    if (!controller) {
      warnNoProvider(id)
      return
    }
    const pending = controller.hasPending(id)
    controller.log(`SharedElement "${id}" mounted (pending=${pending})`)
    // Claiming hides it at once (no double vision), if it is enabled.
    if (pending) controller.claimTarget(handle)
    // Intentionally run once on mount to catch an in-flight transition.
  }, [])

  // Turning `enabled` on or off hands the destination over (a carousel moving to
  // another slide); `ready` turning true lets a waiting morph start.
  const changedOnce = React.useRef(false)
  React.useEffect(() => {
    if (!changedOnce.current) {
      changedOnce.current = true
      return
    }
    controller?.elementChanged(handle)
  }, [enabled, ready])

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: hidden.value ? 0 : 1,
  }))

  return (
    <Animated.View
      ref={aref}
      collapsable={false}
      style={[style, animatedStyle]}
      // In snapshot mode the provider pictures the element as a finger goes
      // down on it, ahead of the transition the touch may start.
      onTouchStart={controller ? () => controller.elementTouched(handle) : undefined}
    >
      {children}
    </Animated.View>
  )
}

// Without a provider no element can morph. Warned once, in development: a
// screen full of elements would otherwise repeat it for every one.
let warnedNoProvider = false
function warnNoProvider(id: string) {
  if (!__DEV__ || warnedNoProvider) return
  warnedNoProvider = true
  // eslint-disable-next-line no-console
  console.warn(
    `react-native-shared-transitions: <SharedElement id="${id}"> has no <SharedTransitionProvider> above it, so it renders without a transition.`
  )
}
