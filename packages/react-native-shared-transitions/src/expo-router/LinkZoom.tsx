import * as React from 'react'
import { Pressable, type StyleProp, type ViewStyle } from 'react-native'
import { Link as ExpoLink } from 'expo-router'
import { SharedElement } from '../SharedElement'
import { useSharedTransition } from '../useSharedTransition'
import type { SharedTransitionType } from '../types'

type ExpoLinkProps = React.ComponentProps<typeof ExpoLink>

export type LinkZoomProps = Omit<ExpoLinkProps, 'children' | 'asChild' | 'style'> & {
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
  children: React.ReactNode
}

/**
 * An Expo Router `<Link>` that registers its child as a shared-element source and
 * fires the transition on press, then navigates to `href` — where a
 * `<SharedElement id>` with the same id morphs in.
 */
export function LinkZoom({
  id,
  borderRadius,
  type,
  duration,
  onPress,
  children,
  style,
  ...linkProps
}: LinkZoomProps) {
  const { begin } = useSharedTransition()

  return (
    <ExpoLink
      {...(linkProps as ExpoLinkProps)}
      asChild
      onPress={(e) => {
        begin(id, { type, duration })
        onPress?.(e)
      }}
    >
      <Pressable>
        <SharedElement
          id={id}
          borderRadius={borderRadius}
          type={type}
          duration={duration}
          style={style}
        >
          {children}
        </SharedElement>
      </Pressable>
    </ExpoLink>
  )
}

/**
 * Expo Router `Link` augmented with `Link.Zoom`. Import from
 * `react-native-shared-transitions/expo-router` to get the `<Link.Zoom>` sugar
 * alongside the normal Link (and its native statics like `Link.Preview`).
 */
export const Link = Object.assign(ExpoLink, { Zoom: LinkZoom })
