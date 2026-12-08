import * as React from 'react'
import { Pressable, type StyleProp, type ViewStyle } from 'react-native'
import { SharedElement } from '../SharedElement'
import { useSharedTransition } from '../useSharedTransition'
import type { SharedTransitionType } from '../types'

/** What every navigator's `LinkZoom` takes, besides where it navigates to. */
export type LinkZoomBaseProps = {
  /** Match id — must equal the `<SharedElement id>` on the destination hero. */
  id: string
  /** Corner radius to interpolate during the morph. Default 0. */
  borderRadius?: number
  /** Morph style. Default `containerTransform`. */
  type?: SharedTransitionType
  /** Open morph duration (ms). Default 320. */
  duration?: number
  /** Box style for the shared element (its child should fill it, e.g. width/height `'100%'`). */
  style?: StyleProp<ViewStyle>
  /** Called on press, after the morph starts and before navigating. */
  onPress?: () => void
  /** Called as its detail screen starts closing; see `SharedElement`'s `onDismissStart`. */
  onDismissStart?: () => void
  children: React.ReactNode
}

/**
 * A pressable shared-element source. On press it starts the transition, then
 * calls `navigate`: starting first guarantees the pending transition exists
 * before the destination mounts and looks for it. Each navigator's adapter
 * supplies `navigate`.
 */
export function LinkZoomBase({
  navigate,
  id,
  borderRadius,
  type,
  duration,
  style,
  onPress,
  onDismissStart,
  children,
}: LinkZoomBaseProps & { navigate: () => void }) {
  const { begin } = useSharedTransition()

  return (
    <Pressable
      onPress={() => {
        begin(id, { type, duration })
        onPress?.()
        navigate()
      }}
    >
      <SharedElement
        id={id}
        borderRadius={borderRadius}
        type={type}
        duration={duration}
        style={style}
        onDismissStart={onDismissStart}
      >
        {children}
      </SharedElement>
    </Pressable>
  )
}
