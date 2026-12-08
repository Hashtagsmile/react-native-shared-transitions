import * as React from 'react'
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native'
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
 * `GestureDetector` around the hero, `contentStyle` to the surrounding content,
 * and `backgroundStyle` to the screen's own background layer. The route is
 * presented see-through (`presentation: 'transparentModal'`, transparent
 * `contentStyle`), so as the transition's progress fades the background and
 * content in and out, the previous screen shows through: the card grows out of
 * it, and it emerges as the hero shrinks back.
 *
 * When the hero is inside a scroll view, also wrap that scroll view in a
 * `GestureDetector` with `scrollGesture`, turn off its bouncing, and report its
 * scroll position with one of the two handlers below. A downward drag on the
 * hero then dismisses when the content is scrolled to the top, and scrolls it
 * otherwise; without them, the scroll view can take a slow downward drag
 * before the hero does, and with no scroll position the hero assumes the
 * content is always at the top.
 *
 * - `scrollHandler`, for a Reanimated `Animated.ScrollView`:
 *   `onScroll={scrollHandler}`. It is a Reanimated event handler, not a
 *   function, so it works only as the `onScroll` prop of a Reanimated animated
 *   component.
 * - `onScroll`, a plain function, for FlashList, FlatList, SectionList and other
 *   lists that own their scroll view's `onScroll`: pass it as the list's
 *   `onScroll` (with `scrollEventThrottle={16}` where the list takes one), or
 *   call it from your own handler. Passing `scrollHandler` there throws
 *   "undefined is not a function" on every scroll event.
 *
 * On Android, call `handleBackPress` from a `BackHandler` listener that is
 * registered only while this screen is focused, so the back button plays the
 * reverse morph too. The hook from `react-native-shared-transitions/expo-router`
 * does that for you.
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
  // The previous screen emerges through the fading background as the clone
  // springs back onto its card; pop only at the end, when the destination is
  // invisible (see the provider's `dismiss`).
  const finishJS = React.useCallback(() => {
    controller?.completeDismiss(id)
    onCloseRef.current?.()
  }, [controller, id])

  // For a hardware back press: play the reverse morph, then `onClose`. Returns
  // whether it took the press. It needs `onClose` to go back at the end, and
  // leaves the press alone when no morph is open (a plain navigation). While a
  // dismiss is already running (a swipe, or a second press), it swallows the
  // press, which would otherwise pop the screen halfway through.
  const handleBackPress = React.useCallback(() => {
    if (!controller || !onCloseRef.current) return false
    const phase = controller.getPhase(id)
    if (phase === 'dismissing') return true
    if (phase !== 'open' && phase !== 'opening') return false
    controller.dismiss(id, () => onCloseRef.current?.())
    return true
  }, [controller, id])

  // Where the current touch went down, and whether the pan has already taken it
  // or let it go: the decision is made once per touch.
  const touchStart = useSharedValue({ x: 0, y: 0, decided: false })
  // How far a surrounding scroll view is scrolled, fed by `scrollHandler` (on
  // the UI thread, for a Reanimated scroll view) or by `onScroll` (from JS, for
  // a list that calls its `onScroll` as a function).
  const scrollY = useSharedValue(0)
  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (e) => {
      scrollY.value = e.contentOffset.y
    },
  })
  const onScroll = React.useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrollY.value = e.nativeEvent.contentOffset.y
    },
    [scrollY]
  )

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
          progress.value = withSpring(0, RELEASE_SPRING, (f) => {
            if (f) runOnJS(finishJS)()
          })
        } else {
          progress.value = withSpring(1, RELEASE_SPRING, (f) => {
            if (f) runOnJS(cancelJS)()
          })
        }
      })
    return { gesture: pan, scrollGesture: scroll }
  }, [progress, beginJS, cancelJS, finishJS, dismissDistance, threshold, touchStart, scrollY])

  // Opacity only — do NOT scale. Scaling the content also scales the hero, which
  // corrupts its measured rect (the clone morphs to a 90% target, then the real
  // hero appears at 100% → a visible "resize" pop at the end of the morph).
  // From 0: the screen is see-through, so any content left visible at the start
  // would float over the previous screen. It fades over the top 35% of the
  // progress, well ahead of the background: a swipe clears the text almost at
  // once and leaves only the image over the emerging screen, and on open the
  // text fades in as the card lands rather than over the previous screen.
  const contentStyle = useAnimatedStyle(() => {
    if (!progress) return { opacity: 1 }
    return { opacity: interpolate(progress.value, [0.65, 1], [0, 1], Extrapolation.CLAMP) }
  })

  // The screen's own background layer: fades in with the morph and out on
  // dismiss, so the see-through screen reveals the previous one smoothly.
  const backgroundStyle = useAnimatedStyle(() => ({
    opacity: progress ? progress.value : 1,
  }))

  return {
    gesture,
    scrollGesture,
    scrollHandler,
    onScroll,
    contentStyle,
    backgroundStyle,
    handleBackPress,
  }
}
