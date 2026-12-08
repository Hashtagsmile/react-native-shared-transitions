import React from 'react'
import { Image, StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle } from 'react-native-reanimated'
import type { Snapshot, Transition } from '../context'
import { crossfadeOpacities } from './crossfade'
import { pictureBleed } from './snapshot'
import { draggedRadius, draggedRect, scrimOpacity } from './dragDismiss'

type PictureEvent = (key: number, which: 'source' | 'target', uri: string) => void

/**
 * Renders one absolutely-positioned "clone" per live transition, morphing it from
 * the source rect to the target rect as `progress` animates 0→1. Sits in a Portal
 * above the whole app; never intercepts touches. An optional `dimColor` backdrop
 * darkens the background as the card expands (and brightens back on dismiss).
 * `scrimColor` is the backdrop behind a hero held by a swipe.
 *
 * In snapshot mode the clone draws a picture of the card instead of its content,
 * and a picture of the hero over the hero's content on the way back (see the
 * provider's Snapshot).
 */
export function OverlayHost({
  transitions,
  dimColor,
  scrimColor,
  onCloneLayout,
  onPictureLoad,
  onPictureError,
}: {
  transitions: Transition[]
  dimColor?: string
  scrimColor: string
  /** A clone laid out: its content is about to be drawn (see the provider's cloneLaidOut). */
  onCloneLayout: (key: number) => void
  /** A picture the clone draws has loaded (see the provider's pictureLoaded). */
  onPictureLoad: PictureEvent
  /** A picture the clone draws couldn't load. */
  onPictureError: PictureEvent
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
          onPictureLoad={onPictureLoad}
          onPictureError={onPictureError}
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
  onPictureLoad,
  onPictureError,
}: {
  transition: Transition
  dimColor?: string
  scrimColor: string
  onLayout: (key: number) => void
  onPictureLoad: PictureEvent
  onPictureError: PictureEvent
}) {
  const {
    key,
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
    sourceShot,
    targetShots,
  } = transition
  // Pictures of the hero are drawn only while it is still the hero: a carousel
  // may have moved on to another slide since.
  const heroShots = targetShots.filter((shot) => shot.of === transition.target)
  const picture = (shot: Snapshot | null, which: 'source' | 'target') =>
    shot?.uri ? (
      <Picture
        key={shot.uri}
        testID={`shared-transition-${which}-picture`}
        uri={shot.uri}
        onLoad={() => onPictureLoad(key, which, shot.uri!)}
        onError={() => onPictureError(key, which, shot.uri!)}
      />
    ) : null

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

  // The card's picture spills past the clone just enough to keep its own
  // rounded corners outside the clone's as it grows (see pictureBleed).
  const bleeds = !!sourceShot && rFrom > 0
  const sourcePictureStyle = useAnimatedStyle(() => {
    if (!bleeds || from.width <= 0 || from.height <= 0) return { top: 0, left: 0, right: 0, bottom: 0 }
    const p = progress.value
    const end = draggedRect(to, {
      x: drag.x.value,
      y: drag.y.value,
      scale: drag.scale.value,
      pivotX: drag.pivotX.value,
      pivotY: drag.pivotY.value,
    })
    const endRadius = draggedRadius(rTo, rFrom, drag.scale.value)
    const width = from.width + (end.width - from.width) * p
    const height = from.height + (end.height - from.height) * p
    const scale = Math.max(width / from.width, height / from.height)
    const b = pictureBleed(rFrom, scale, rFrom + (endRadius - rFrom) * p)
    return { top: -b, left: -b, right: -b, bottom: -b }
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
        onLayout={() => onLayout(key)}
      >
        <Animated.View style={[StyleSheet.absoluteFill, sourceLayerStyle]}>
          {/* The card's picture replaces its content; while it is being taken,
              the clone draws nothing over the card, which is still on screen. */}
          {sourceShot ? (
            <Animated.View style={[styles.picture, sourcePictureStyle]}>
              {picture(sourceShot, 'source')}
            </Animated.View>
          ) : (
            sourceNode
          )}
        </Animated.View>
        {targetNode ? (
          <Animated.View
            testID="shared-transition-clone-target"
            style={[StyleSheet.absoluteFill, targetLayerStyle]}
          >
            {targetNode}
            {/* Cover the hero's content once drawn, the newest on top; until
                then the content shows. */}
            {heroShots.map((shot) => picture(shot, 'target'))}
          </Animated.View>
        ) : null}
      </Animated.View>
    </>
  )
}

/**
 * A picture of an element, filling the clone. No fade-in: Android's Image fades
 * a new picture in over 300 ms by default, and the clone would show through.
 * Scaled, not resized: Android decodes a local file again at every new size of
 * its view by default, which the clone's is, every frame of the morph.
 */
function Picture({
  uri,
  testID,
  onLoad,
  onError,
}: {
  uri: string
  testID: string
  onLoad: () => void
  onError: () => void
}) {
  return (
    <Image
      testID={testID}
      source={{ uri }}
      fadeDuration={0}
      resizeMethod="scale"
      resizeMode="cover"
      style={StyleSheet.absoluteFill}
      onLoad={onLoad}
      onError={onError}
    />
  )
}

const styles = StyleSheet.create({
  picture: { position: 'absolute' },
  clone: {
    position: 'absolute',
    overflow: 'hidden',
  },
})
