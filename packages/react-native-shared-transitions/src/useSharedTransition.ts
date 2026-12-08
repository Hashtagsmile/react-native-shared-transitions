import * as React from 'react'
import { Gesture } from 'react-native-gesture-handler'
import {
  useAnimatedStyle,
  useAnimatedScrollHandler,
  useSharedValue,
  withSpring,
  runOnJS,
  interpolate,
  Extrapolation,
} from 'react-native-reanimated'
import { dismissActivation, DISMISS_ACTIVATION_SLOP } from './internal/dismissActivation'

const RELEASE_SPRING = {
  damping: 24,
  stiffness: 220,
  mass: 1,
  overshootClamping: true,
} as const
import { useSharedTransitionController } from './context'
import type { SharedTransitionAPI, SharedTransitionConfig } from './types'

/**
 * Imperative access to the transition controller. Use `begin` to start a
 * transition when navigating with `router.push`/`navigation.navigate`, and
 * `dismiss` to play the reverse morph before going back.
 */
export function useSharedTransition(): SharedTransitionAPI {
  const controller = useSharedTransitionController()
  return React.useMemo<SharedTransitionAPI>(
    () => ({
      begin: (id: string, config?: SharedTransitionConfig) =>
        controller?.begin(id, config),
      dismiss: (id: string, onClose?: () => void) =>
        controller ? controller.dismiss(id, onClose) : onClose?.(),
      isActive: (id: string) => controller?.isActive(id) ?? false,
    }),
    [controller]
  )
}

export interface UseSharedElementDismissOptions {
  /** Called after the reverse morph finishes — do your `router.back()` here. */
  onClose?: () => void
  /** Drag distance (px) that maps to a full close. Default 220. */
  dismissDistance?: number
  /** Drag distance (px) past which release dismisses. Default 120. */
  threshold?: number
}

/**
 * Interactive swipe-down-to-dismiss for a detail screen. Attach `gesture` to a
 * `GestureDetector` around the hero, and (optionally) `contentStyle` to the
 * surrounding content so it fades as the hero shrinks back.
 *
 * When the hero is inside a scroll view, also wrap that scroll view in a
 * `GestureDetector` with `scrollGesture`, and make it an `Animated.ScrollView`
 * with `onScroll={scrollHandler}` and `bounces={false}`. A downward drag on the
 * hero then dismisses when the content is scrolled to the top, and scrolls it
 * otherwise; without them, the scroll view can take a slow downward drag
 * before the hero does.
 */
export function useSharedElementDismiss(
  id: string,
  options: UseSharedElementDismissOptions = {}
) {
  const { onClose, dismissDistance = 220, threshold = 120 } = options
  const controller = useSharedTransitionController()
  const onCloseRef = React.useRef(onClose)
  onCloseRef.current = onClose

  const progress = controller?.getProgress(id) ?? null

  const beginJS = React.useCallback(() => controller?.beginDismiss(id), [controller, id])
  const cancelJS = React.useCallback(() => controller?.cancelDismiss(id), [controller, id])
  // On release-to-dismiss we pop FIRST (feed appears behind), then let the clone
  // spring back onto the source card over the feed, then finalize.
  const popJS = React.useCallback(() => onCloseRef.current?.(), [])
  const completeJS = React.useCallback(() => controller?.completeDismiss(id), [controller, id])

  // Where the current touch went down, and whether the pan has already taken it
  // or let it go: the decision is made once per touch.
  const touchStart = useSharedValue({ x: 0, y: 0, decided: false })
  // How far a surrounding scroll view is scrolled, fed by `scrollHandler`.
  const scrollY = useSharedValue(0)
  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (e) => {
      scrollY.value = e.contentOffset.y
    },
  })

  const { gesture, scrollGesture } = React.useMemo(() => {
    // A scroll view's native pan starts at ~10 pt, before an activeOffsetY(12)
    // pan, and cancelled it: a slow downward drag on the hero then did nothing.
    // So the two recognize together (`scrollGesture` is the scroll view's side
    // of that), and manual activation decides whether the hero takes the drag
    // (see dismissActivation); when it gives up, the scroll view simply goes on.
    // Making the scroll view wait for the pan instead left an upward drag that
    // started on the hero unable to scroll on iOS.
    const scroll = Gesture.Native()
    const pan = Gesture.Pan()
      .manualActivation(true)
      .enabled(progress != null)
      .simultaneousWithExternalGesture(scroll)
      .onTouchesDown((e) => {
        'worklet'
        // Only the first finger starts a decision; a second one landing must
        // not reset a drag that is already under way.
        const t = e.allTouches[0]
        if (t && e.numberOfTouches === 1) {
          touchStart.value = { x: t.absoluteX, y: t.absoluteY, decided: false }
        }
      })
      .onTouchesMove((e, manager) => {
        'worklet'
        const t = e.allTouches[0]
        const start = touchStart.value
        if (!t || start.decided) return
        const decision = dismissActivation(
          t.absoluteX - start.x,
          t.absoluteY - start.y,
          scrollY.value,
          DISMISS_ACTIVATION_SLOP
        )
        if (decision === 'wait') return
        touchStart.value = { x: start.x, y: start.y, decided: true }
        if (decision === 'activate') manager.activate()
        else manager.fail()
      })
      .onTouchesUp((_e, manager) => {
        'worklet'
        if (!touchStart.value.decided) manager.fail()
      })
    if (!progress) return { gesture: pan, scrollGesture: scroll }
    pan
      .onStart(() => {
        'worklet'
        runOnJS(beginJS)()
      })
      .onUpdate((e) => {
        'worklet'
        const p = 1 - e.translationY / dismissDistance
        progress.value = p < 0 ? 0 : p > 1 ? 1 : p
      })
      .onEnd((e) => {
        'worklet'
        const shouldDismiss = e.translationY > threshold || e.velocityY > 800
        if (shouldDismiss) {
          runOnJS(popJS)()
          progress.value = withSpring(0, RELEASE_SPRING, (f) => {
            if (f) runOnJS(completeJS)()
          })
        } else {
          progress.value = withSpring(1, RELEASE_SPRING, (f) => {
            if (f) runOnJS(cancelJS)()
          })
        }
      })
    return { gesture: pan, scrollGesture: scroll }
  }, [progress, beginJS, cancelJS, popJS, completeJS, dismissDistance, threshold, touchStart, scrollY])

  // Opacity only — do NOT scale. Scaling the content also scales the hero, which
  // corrupts its measured rect (the clone morphs to a 90% target, then the real
  // hero appears at 100% → a visible "resize" pop at the end of the morph).
  const contentStyle = useAnimatedStyle(() => {
    if (!progress) return { opacity: 1 }
    const p = progress.value
    return { opacity: interpolate(p, [0, 1], [0.4, 1], Extrapolation.CLAMP) }
  })

  return { gesture, scrollGesture, scrollHandler, contentStyle }
}
