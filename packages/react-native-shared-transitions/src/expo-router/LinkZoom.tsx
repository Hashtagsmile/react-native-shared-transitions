import * as React from 'react'
import { Pressable, type StyleProp, type ViewStyle } from 'react-native'
import { Link as ExpoLink, useRouter } from 'expo-router'
import { SharedElement } from '../SharedElement'
import { useSharedTransition } from '../useSharedTransition'
import { log } from '../internal/debug'
import type { SharedTransitionType } from '../types'

type ExpoLinkProps = React.ComponentProps<typeof ExpoLink>

export type LinkZoomProps = {
  /** Route to navigate to (same as Expo Router's Link href). */
  href: ExpoLinkProps['href']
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
  onPress?: () => void
  children: React.ReactNode
}

/**
 * A pressable that registers its child as a shared-element source, fires the
 * transition, then navigates to `href` — where a `<SharedElement id>` with the
 * same id morphs in. Navigates imperatively (via `useRouter`) so `begin()` is
 * guaranteed to run before navigation.
 */
export function LinkZoom({
  id,
  href,
  borderRadius,
  type,
  duration,
  onPress,
  children,
  style,
}: LinkZoomProps) {
  const { begin } = useSharedTransition()
  const router = useRouter()

  return (
    <Pressable
      onPress={() => {
        log(`▶ Link.Zoom pressed "${id}" → push ${String(href)}`)
        begin(id, { type, duration })
        onPress?.()
        router.push(href)
      }}
    >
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
  )
}

/**
 * Expo Router `Link` augmented with `Link.Zoom`. Import from
 * `react-native-shared-transitions/expo-router` to get the `<Link.Zoom>` sugar
 * alongside the normal Link (and its native statics like `Link.Preview`).
 */
export const Link = Object.assign(ExpoLink, { Zoom: LinkZoom })
