import * as React from 'react'
import { Gesture } from 'react-native-gesture-handler'
import {
  useAnimatedStyle,
  withSpring,
  runOnJS,
  interpolate,
  Extrapolation,
} from 'react-native-reanimated'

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
 * surrounding content so it fades/scales as the hero shrinks back.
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
  // Reveal happens via the detail's fading background (driven by progress), so we
  // pop only at the very end — by then the detail is transparent and the feed is
  // already fully shown behind it.
  const finishJS = React.useCallback(() => {
    controller?.completeDismiss(id)
    onCloseRef.current?.()
  }, [controller, id])

  const gesture = React.useMemo(() => {
    const pan = Gesture.Pan().activeOffsetY(12).failOffsetY(-12)
    if (!progress) return pan
    return pan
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
  }, [progress, beginJS, cancelJS, finishJS, dismissDistance, threshold])

  // Opacity only — do NOT scale. Scaling the content also scales the hero, which
  // corrupts its measured rect (the clone morphs to a 90% target, then the real
  // hero appears at 100% → a visible "resize" pop at the end of the morph).
  const contentStyle = useAnimatedStyle(() => {
    if (!progress) return { opacity: 1 }
    const p = progress.value
    return { opacity: interpolate(p, [0, 1], [0.4, 1], Extrapolation.CLAMP) }
  })

  // Opacity for the detail's OWN background layer: fades in with the morph and out
  // on dismiss, so the transparently-presented detail reveals the feed smoothly.
  const backgroundStyle = useAnimatedStyle(() => ({
    opacity: progress ? progress.value : 1,
  }))

  return { gesture, contentStyle, backgroundStyle }
}
