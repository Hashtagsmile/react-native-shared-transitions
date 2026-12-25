import { createZoomScreen } from './internal/ZoomScreenBase'
import { useSharedElementDismiss } from './useSharedTransition'

/**
 * `ZoomScreen` for any navigator: pass `onClose` to go back when the reverse morph ends, and
 * register `useZoomScreen().handleBackPress` for Android's back button. The
 * `react-native-shared-transitions/expo-router` and `/react-navigation` entries do both for you.
 */
export const ZoomScreen = createZoomScreen(useSharedElementDismiss)
