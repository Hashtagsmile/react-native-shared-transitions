import { createZoomScreen } from '../internal/ZoomScreenBase'
import { useSharedElementDismiss } from './useSharedElementDismiss'

/**
 * A detail screen that its card morphs into, with the background, the fades, swipe-to-dismiss
 * and scrolling already wired. It closes with `navigation.goBack()`, and Android's back button plays the
 * reverse morph. Mark the hero with `ZoomScreen.Hero`.
 */
export const ZoomScreen = createZoomScreen(useSharedElementDismiss)
