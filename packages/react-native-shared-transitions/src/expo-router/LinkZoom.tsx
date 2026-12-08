import * as React from 'react'
import { Link as ExpoLink, useRouter } from 'expo-router'
import { LinkZoomBase, type LinkZoomBaseProps } from '../internal/LinkZoomBase'

type ExpoLinkProps = React.ComponentProps<typeof ExpoLink>

export type LinkZoomProps = LinkZoomBaseProps & {
  /** Route to navigate to (same as Expo Router's Link href). */
  href: ExpoLinkProps['href']
}

/**
 * A pressable that registers its child as a shared-element source, fires the
 * transition, then navigates to `href` — where a `<SharedElement id>` with the
 * same id morphs in. Navigates imperatively (via `useRouter`) so `begin()` is
 * guaranteed to run before navigation.
 */
export function LinkZoom({ href, ...props }: LinkZoomProps) {
  const router = useRouter()
  return <LinkZoomBase {...props} navigate={() => router.push(href)} />
}

/**
 * Expo Router `Link` augmented with `Link.Zoom`. Import from
 * `react-native-shared-transitions/expo-router` to get the `<Link.Zoom>` sugar
 * alongside the normal Link (and its native statics like `Link.Preview`).
 */
export const Link = Object.assign(ExpoLink, { Zoom: LinkZoom })
