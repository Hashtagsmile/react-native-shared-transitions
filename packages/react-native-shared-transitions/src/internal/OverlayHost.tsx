import React from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle } from 'react-native-reanimated'
import type { Transition } from '../context'
import { crossfadeOpacities } from './crossfade'
import { draggedRadius, draggedRect, scrimOpacity } from './dragDismiss'

/**
 * Renders one absolutely-positioned "clone" per live transition, morphing it from
 * the source rect to the target rect as `progress` animates 0→1. Sits in a Portal
 * above the whole app; never intercepts touches. An optional `dimColor` backdrop
 * darkens the background as the card expands (and brightens back on dismiss).
 * `scrimColor` is the backdrop behind a hero held by a swipe.
 */
export function OverlayHost({
  transitions,
  dimColor,
  scrimColor,
  onCloneLayout,
}: {
  transitions: Transition[]
  dimColor?: string
  scrimColor: string
  /** A clone laid out: its content is about to be drawn (see the provider's cloneLaidOut). */
  onCloneLayout: (key: number) => void
}) {
  if (transitions.length === 0) return null
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {transitions.map((t) => (
        <Clone
          key={t.key}
          transition={t}
          dimColor={dimColor}
          scrimColor={scrimColor}
          onLayout={onCloneLayout}
        />
      ))}
    </View>
  )
}

function Clone({
  transition,
  dimColor,
  scrimColor,
  onLayout,
}: {
  transition: Transition
  dimColor?: string
  scrimColor: string
  onLayout: (key: number) => void
}) {
  const {
    sourceRect,
    targetRect,
    sourceNode,
    targetNode,
    radiusFrom,
    radiusTo,
    progress,
    cloneOpacity,
    drag,
    closing,
  } = transition

  // Until a target is claimed, morph endpoints are both the source rect (no movement).
  const from = sourceRect ?? { x: 0, y: 0, width: 0, height: 0 }
  const to = targetRect ?? from
  const rFrom = radiusFrom
  const rTo = targetRect ? radiusTo : radiusFrom

  // The morph runs between the card (`from`, at progress 0) and the hero where
  // the finger has it (at progress 1): the hero itself until a swipe moves it.
  // So during a swipe the clone follows the finger, and on release it flies
  // home from wherever it was let go.
  const containerStyle = useAnimatedStyle(() => {
    const p = progress.value
    const end = draggedRect(to, {
      x: drag.x.value,
      y: drag.y.value,
      scale: drag.scale.value,
      pivotX: drag.pivotX.value,
      pivotY: drag.pivotY.value,
    })
    const endRadius = draggedRadius(rTo, rFrom, drag.scale.value)
    return {
      opacity: cloneOpacity.value,
      left: from.x + (end.x - from.x) * p,
      top: from.y + (end.y - from.y) * p,
      width: from.width + (end.width - from.width) * p,
      height: from.height + (end.height - from.height) * p,
      borderRadius: rFrom + (endRadius - rFrom) * p,
    }
  })

  // Behind the hero while a swipe holds it (dark by default), lifting as it
  // flies home.
  const scrimStyle = useAnimatedStyle(() => ({
    opacity: scrimOpacity(drag.amount.value, progress.value),
  }))

  // The target fades in over the source, then the source fades out under it,
  // eased so the change of look spreads over the morph (see
  // crossfadeOpacities). Opacity only: scaling the content would distort it.
  const sourceLayerStyle = useAnimatedStyle(() => ({
    opacity: crossfadeOpacities(progress.value, closing.value === 1).source,
  }))
  const targetLayerStyle = useAnimatedStyle(() => ({
    opacity: crossfadeOpacities(progress.value, closing.value === 1).target,
  }))

  // Backdrop dims in as the card expands, and out again as it settles/dismisses.
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: progress.value * cloneOpacity.value,
  }))

  // Nothing to show until the source has been measured.
  if (!sourceRect) return null

  return (
    <>
      <Animated.View
        testID="shared-transition-scrim"
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: scrimColor }, scrimStyle]}
      />
      {dimColor ? (
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: dimColor }, backdropStyle]}
        />
      ) : null}
      <Animated.View
        testID="shared-transition-clone"
        pointerEvents="none"
        style={[styles.clone, containerStyle]}
        onLayout={() => onLayout(transition.key)}
      >
        <Animated.View style={[StyleSheet.absoluteFill, sourceLayerStyle]}>
          {sourceNode}
        </Animated.View>
        {targetNode ? (
          <Animated.View
            testID="shared-transition-clone-target"
            style={[StyleSheet.absoluteFill, targetLayerStyle]}
          >
            {targetNode}
          </Animated.View>
        ) : null}
      </Animated.View>
    </>
  )
}

const styles = StyleSheet.create({
  clone: {
    position: 'absolute',
    overflow: 'hidden',
  },
})
