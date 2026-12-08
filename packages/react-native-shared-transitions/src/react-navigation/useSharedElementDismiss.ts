import * as React from 'react'
import { useFocusEffect, useNavigation } from '@react-navigation/native'
import { listenForBackPress } from '../internal/backPress'
import {
  useSharedElementDismiss as useCoreSharedElementDismiss,
  type UseSharedElementDismissOptions,
} from '../useSharedTransition'

/**
 * `useSharedElementDismiss` for React Navigation. Same as the main entry's,
 * but `onClose` defaults to `navigation.goBack()`, and on Android the hardware
 * back button (or back gesture) plays the reverse morph before going back.
 *
 * The back press is taken only while this screen is focused. A screen pushed
 * on top of the detail (comments, say) then goes back as usual, rather than
 * closing the detail underneath it.
 */
export function useSharedElementDismiss(
  id: string,
  options: UseSharedElementDismissOptions = {}
) {
  const navigation = useNavigation()
  const dismiss = useCoreSharedElementDismiss(id, {
    ...options,
    onClose: options.onClose ?? (() => navigation.goBack()),
  })
  const { handleBackPress } = dismiss

  useFocusEffect(
    React.useCallback(() => listenForBackPress(handleBackPress), [handleBackPress])
  )

  return dismiss
}
