import { BackHandler, Platform } from 'react-native'

/**
 * The body of a navigator's `useFocusEffect` that lets `handleBackPress` (from
 * `useSharedElementDismiss`) take Android's hardware back press and back
 * gesture, returning the cleanup. Run from `useFocusEffect`, it listens only
 * while the screen is focused, so a screen pushed on top of the detail
 * (comments, say) goes back as usual rather than closing the detail under it.
 */
export function listenForBackPress(handleBackPress: () => boolean): (() => void) | undefined {
  if (Platform.OS !== 'android') return undefined
  const subscription = BackHandler.addEventListener('hardwareBackPress', handleBackPress)
  return () => subscription.remove()
}
