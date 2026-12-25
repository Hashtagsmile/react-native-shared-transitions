import * as React from 'react'
import { useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native'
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
import {
  dragAmount,
  dragBackgroundAmount,
  dragOffsetY,
  dragScale,
  pageTransform,
} from './internal/dragDismiss'
import {
  collapseOpacity,
  collapseRadius,
  collapseScale,
  collapseTransform,
} from './internal/pageCollapse'

// A swipe let go short of the threshold: the hero settles back.
const RELEASE_SPRING = {
  damping: 24,
  stiffness: 220,
  mass: 1,
  overshootClamping: true,
} as const
// A swipe let go past it: the hero flies home into its card, briskly, as
// Pinterest's does (about 170 ms).
const FLY_SPRING = {
  damping: 30,
  stiffness: 420,
  mass: 1,
  overshootClamping: true,
  restDisplacementThreshold: 0.01,
  restSpeedThreshold: 2,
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
  /**
   * @deprecated No longer used: the hero now follows the finger, shrinking slowly, and flies home
   * on release.
   */
  dismissDistance?: number
  /** Downward drag (pt) past which letting go closes the screen. A flick down closes it too. Default 120. */
  threshold?: number
}

/**
 * Interactive swipe-down-to-dismiss for a detail screen. Attach `gesture` to a
 * `GestureDetector` around the hero, `contentStyle` to the surrounding content,
 * and `backgroundStyle` to the screen's own background layer, each a view that
 * fills the screen. Under a swipe, the content moves and shrinks with the hero,
 * staying pinned to it as Pinterest's page does, and fades out. The route is
 * presented see-through (`presentation: 'transparentModal'`, transparent
 * `contentStyle`), so as the transition's progress fades the background and
 * content in and out, the previous screen shows through: the card grows out of
 * it, and it emerges as the hero shrinks back.
 *
 * When the hero is inside a scroll view, also wrap that scroll view in a
 * `GestureDetector` with `scrollGesture`, turn off its bouncing, pass it
 * `scrollEnabled`, and report its scroll position with one of the two handlers
 * below. A downward drag on the hero then dismisses when the content is
 * scrolled to the top, and scrolls it otherwise; without them, the scroll view
 * can take a slow downward drag before the hero does, and with no scroll
 * position the hero assumes the content is always at the top. `scrollEnabled`
 * is false while the hero is dragged, so the page holds still under it: the
 * scroll view would otherwise scroll the page when the drag turns back up. Pass
 * it to any other scroll view on the page the finger can move, such as a hero
 * carousel, too.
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
 * `close` is for a close button: it plays the reverse morph, then `onClose`.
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
  const { onClose, threshold = 120 } = options
  const { width: screenWidth, height: screenHeight } = useWindowDimensions()
  const controller = useSharedTransitionController()
  const onCloseRef = React.useRef(onClose)
  onCloseRef.current = onClose

  const progress = controller?.getProgress(id) ?? null
  const drag = controller?.getDrag(id) ?? null
  const collapse = controller?.getCollapse(id) ?? null

  // Whether the hero is under the finger: the page's scroll views hold still
  // meanwhile (`scrollEnabled`).
  const [dragging, setDragging] = React.useState(false)
  const prepareJS = React.useCallback(() => controller?.prepareDismiss(id), [controller, id])
  const beginJS = React.useCallback(() => {
    setDragging(true)
    controller?.beginDismiss(id)
  }, [controller, id])
  const cancelJS = React.useCallback(() => {
    controller?.cancelDismiss(id)
    setDragging(false)
  }, [controller, id])
  // The previous screen emerges through the fading background as the clone
  // springs back onto its card; pop only at the end, when the destination is
  // invisible (see the provider's `dismiss`).
  const finishJS = React.useCallback(() => {
    controller?.completeDismiss(id)
    setDragging(false)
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

  // For a close button: the reverse morph, then `onClose`; when no morph is
  // open (a plain navigation), `onClose` right away.
  const close = React.useCallback(() => {
    if (!handleBackPress()) onCloseRef.current?.()
  }, [handleBackPress])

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
          // The hero is measured where it rests before the page may follow a
          // drag (see the provider's prepareDismiss). Not while it is still
          // settling back from a swipe let go short.
          if (drag && drag.x.value === 0 && drag.y.value === 0 && drag.scale.value === 1) {
            drag.follow.value = 0
            runOnJS(prepareJS)()
          }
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
    if (!progress || !drag) return { gesture: pan, scrollGesture: scroll }
    // The hero follows the finger in every direction, scaling about the point
    // grabbed and shrinking only slowly (see internal/dragDismiss); the rest of
    // the page rides along under it and fades into a dark scrim. The morph's
    // progress stays at 1 until release.
    pan
      .onStart((e) => {
        'worklet'
        drag.pivotX.value = e.x
        drag.pivotY.value = e.y
        drag.grabX.value = e.absoluteX
        drag.grabY.value = e.absoluteY
        runOnJS(beginJS)()
      })
      .onUpdate((e) => {
        'worklet'
        drag.x.value = e.translationX
        drag.y.value = dragOffsetY(e.translationY)
        drag.scale.value = dragScale(e.translationY, screenHeight)
        drag.amount.value = dragAmount(e.translationY)
      })
      .onEnd((e) => {
        'worklet'
        const shouldDismiss = e.translationY > threshold || e.velocityY > 800
        if (shouldDismiss) {
          // Home from wherever it was let go: the morph runs back to the card.
          progress.value = withSpring(0, FLY_SPRING, (f) => {
            if (f) runOnJS(finishJS)()
          })
        } else {
          drag.x.value = withSpring(0, RELEASE_SPRING)
          drag.scale.value = withSpring(1, RELEASE_SPRING)
          drag.amount.value = withSpring(0, RELEASE_SPRING)
          drag.y.value = withSpring(0, RELEASE_SPRING, (f) => {
            if (f) runOnJS(cancelJS)()
          })
        }
      })
    return { gesture: pan, scrollGesture: scroll }
  }, [progress, drag, screenHeight, prepareJS, beginJS, cancelJS, finishJS, threshold, touchStart, scrollY])

  // From 0: the screen is see-through, so any content left visible at the start
  // would float over the previous screen. It fades over the top 35% of the
  // progress, well ahead of the background: the flight home clears the text
  // almost at once and leaves only the image over the emerging screen, and on
  // open the text fades in as the card lands rather than over the previous
  // screen.
  // Under a swipe it moves and shrinks with the hero, pinned to it, and fades
  // into the scrim between 20 and 100 pt (see dragAmount). It never moves
  // otherwise: a moved page moves the hero's measured rect with it, and the
  // morph would land on the wrong spot. So it follows a drag only once the hero
  // has been measured where it rests (`follow`, see the provider's
  // prepareDismiss), and the morphs at either end see it in place.
  // The one other time it moves is a close with the hero scrolled out of view:
  // no hero flies home then, and the whole page shrinks into the card (see
  // internal/pageCollapse), clipped to the card's rounded corners as it lands.
  const contentStyle = useAnimatedStyle(() => {
    if (!progress) return { opacity: 1 }
    if (collapse && collapse.on.value === 1) {
      const p = progress.value
      const scale = collapseScale(collapse.width.value, screenWidth, p)
      return {
        opacity: collapseOpacity(p),
        overflow: 'hidden' as const,
        borderRadius: collapseRadius(collapse.radius.value, scale, p),
        transform: collapseTransform(
          {
            x: collapse.x.value,
            y: collapse.y.value,
            width: collapse.width.value,
            height: collapse.height.value,
          },
          screenWidth,
          screenHeight,
          p
        ),
      }
    }
    const shown = interpolate(progress.value, [0.65, 1], [0, 1], Extrapolation.CLAMP)
    if (!drag) return { opacity: shown }
    return {
      opacity: shown * (1 - drag.amount.value),
      transform: pageTransform(
        { x: drag.x.value, y: drag.y.value, scale: drag.scale.value },
        drag.grabX.value,
        drag.grabY.value,
        screenWidth / 2,
        screenHeight / 2,
        drag.follow.value
      ),
    }
  })

  // The screen's own background layer: fades in with the morph and out on
  // dismiss, so the see-through screen reveals the previous one smoothly. Under
  // a swipe it stays put, and fades a little after the content (60–140 pt), so
  // the text fades over it rather than over the feed. When the page shrinks
  // into the card (see contentStyle), it shrinks with it.
  const backgroundStyle = useAnimatedStyle(() => {
    if (!progress) return { opacity: 1 }
    if (collapse && collapse.on.value === 1) {
      const p = progress.value
      const scale = collapseScale(collapse.width.value, screenWidth, p)
      return {
        opacity: collapseOpacity(p),
        borderRadius: collapseRadius(collapse.radius.value, scale, p),
        transform: collapseTransform(
          {
            x: collapse.x.value,
            y: collapse.y.value,
            width: collapse.width.value,
            height: collapse.height.value,
          },
          screenWidth,
          screenHeight,
          p
        ),
      }
    }
    return {
      opacity: progress.value * (1 - (drag ? dragBackgroundAmount(drag.y.value) : 0)),
    }
  })

  return {
    gesture,
    scrollGesture,
    scrollHandler,
    onScroll,
    scrollEnabled: !dragging,
    contentStyle,
    backgroundStyle,
    handleBackPress,
    close,
  }
}
