import React from 'react'
import { View, type StyleProp, type ViewStyle } from 'react-native'
import Animated, { useSharedValue, useAnimatedStyle } from 'react-native-reanimated'
import { useSharedTransitionController } from './context'
import { measureInWindowAsync } from './internal/measure'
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
}: SharedElementProps) {
  const controller = useSharedTransitionController()
  const viewRef = React.useRef<View>(null)
  const hidden = useSharedValue(0)

  // Latest values captured for the handle getters (kept current across renders).
  const childrenRef = React.useRef(children)
  childrenRef.current = children
  const radiusRef = React.useRef(borderRadius)
  radiusRef.current = borderRadius
  const configRef = React.useRef({ type, duration })
  configRef.current = { type, duration }

  const handle = React.useRef<SharedElementHandle>({
    id,
    measure: () => measureInWindowAsync(viewRef.current),
    getNode: () => childrenRef.current,
    getBorderRadius: () => radiusRef.current,
    getConfig: () => ({ type: configRef.current.type, duration: configRef.current.duration }),
    hidden,
  }).current

  // Register / unregister with the provider.
  React.useEffect(() => {
    if (!controller) return
    return controller.register(handle)
  }, [controller, handle])

  // If a transition is already pending for this id when we mount, we are the
  // destination: hide immediately (avoid double-vision) and claim it as target.
  React.useLayoutEffect(() => {
    if (!controller) return
    if (controller.hasPending(id)) {
      hidden.value = 1
      void controller.claimTarget(handle)
    }
    // Intentionally run once on mount to catch an in-flight transition.
  }, [])

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: hidden.value ? 0 : 1,
  }))

  return (
    <Animated.View ref={viewRef} collapsable={false} style={[style, animatedStyle]}>
      {children}
    </Animated.View>
  )
}
