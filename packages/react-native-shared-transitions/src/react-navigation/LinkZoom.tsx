import * as React from 'react'
import {
  useNavigation,
  type NavigationAction,
  type NavigationProp,
  type ParamListBase,
} from '@react-navigation/native'
import { LinkZoomBase, type LinkZoomBaseProps } from '../internal/LinkZoomBase'

/** Where a `LinkZoom` goes: a screen to navigate to, or an action to dispatch. */
export type LinkZoomTarget =
  | {
      /** Screen to go to, as `navigation.navigate(screen, params)` does. */
      screen: string
      /** Params for `screen`. */
      params?: object
      action?: undefined
    }
  | {
      /**
       * A navigation action to dispatch instead of `navigate`, such as
       * `StackActions.push('Pin', { id })` to open a screen of the same name
       * as the current one on top of it.
       */
      action: NavigationAction
      screen?: undefined
      params?: undefined
    }

export type LinkZoomProps = LinkZoomBaseProps & LinkZoomTarget

/**
 * A pressable that registers its child as a shared-element source, fires the
 * transition, then navigates with React Navigation — to a screen where a
 * `<SharedElement id>` with the same id morphs in. Must be rendered inside a
 * navigator's screen (it uses `useNavigation`).
 */
export function LinkZoom({ screen, params, action, ...props }: LinkZoomProps) {
  const navigation = useNavigation<NavigationProp<ParamListBase>>()
  const navigate = action
    ? () => navigation.dispatch(action)
    : () => navigation.navigate(screen, params)
  return <LinkZoomBase {...props} navigate={navigate} />
}
