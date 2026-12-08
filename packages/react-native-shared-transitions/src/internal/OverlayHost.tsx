import React from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle } from 'react-native-reanimated'
import type { Transition } from '../context'
import { crossfadeOpacities } from './crossfade'

/**
 * Renders one absolutely-positioned "clone" per live transition, morphing it from
 * the source rect to the target rect as `progress` animates 0→1. Sits in a Portal
 * above the whole app; never intercepts touches. An optional `dimColor` backdrop
 * darkens the background as the card expands (and brightens back on dismiss).
 */
export function OverlayHost({
  transitions,
  dimColor,
  onCloneLayout,
}: {
  transitions: Transition[]
  dimColor?: string
  /** A clone laid out: its content is about to be drawn (see the provider's cloneLaidOut). */
  onCloneLayout: (key: number) => void
}) {
  if (transitions.length === 0) return null
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {transitions.map((t) => (
        <Clone key={t.key} transition={t} dimColor={dimColor} onLayout={onCloneLayout} />
      ))}
    </View>
  )
}

function Clone({
  transition,
  dimColor,
  onLayout,
}: {
  transition: Transition
  dimColor?: string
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
  } = transition

  // Until a target is claimed, morph endpoints are both the source rect (no movement).
  const from = sourceRect ?? { x: 0, y: 0, width: 0, height: 0 }
  const to = targetRect ?? from
  const rFrom = radiusFrom
  const rTo = targetRect ? radiusTo : radiusFrom

  const containerStyle = useAnimatedStyle(() => {
    const p = progress.value
    return {
      opacity: cloneOpacity.value,
      left: from.x + (to.x - from.x) * p,
      top: from.y + (to.y - from.y) * p,
      width: from.width + (to.width - from.width) * p,
      height: from.height + (to.height - from.height) * p,
      borderRadius: rFrom + (rTo - rFrom) * p,
    }
  })

  // The target fades in over the source, then the source fades out under it
  // (see crossfadeOpacities). Opacity only: scaling the content would distort it.
  const sourceLayerStyle = useAnimatedStyle(() => ({
    opacity: crossfadeOpacities(progress.value).source,
  }))
  const targetLayerStyle = useAnimatedStyle(() => ({
    opacity: crossfadeOpacities(progress.value).target,
  }))

  // Backdrop dims in as the card expands, and out again as it settles/dismisses.
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: progress.value * cloneOpacity.value,
  }))

  // Nothing to show until the source has been measured.
  if (!sourceRect) return null

  return (
    <>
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
          <Animated.View style={[StyleSheet.absoluteFill, targetLayerStyle]}>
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
