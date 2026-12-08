import * as React from 'react'
import { useFocusEffect, useRouter } from 'expo-router'
import { listenForBackPress } from '../internal/backPress'
import {
  useSharedElementDismiss as useCoreSharedElementDismiss,
  type UseSharedElementDismissOptions,
} from '../useSharedTransition'

/**
 * `useSharedElementDismiss` for Expo Router. Same as the main entry's, but
 * `onClose` defaults to `router.back()`, and on Android the hardware back
 * button (or back gesture) plays the reverse morph before going back.
 *
 * The back press is taken only while this screen is focused. A screen pushed
 * on top of the detail (comments, say) then goes back as usual, rather than
 * closing the detail underneath it.
 */
export function useSharedElementDismiss(
  id: string,
  options: UseSharedElementDismissOptions = {}
) {
  const router = useRouter()
  const dismiss = useCoreSharedElementDismiss(id, {
    ...options,
    onClose: options.onClose ?? (() => router.back()),
  })
  const { handleBackPress } = dismiss

  useFocusEffect(
    React.useCallback(() => listenForBackPress(handleBackPress), [handleBackPress])
  )

  return dismiss
}
