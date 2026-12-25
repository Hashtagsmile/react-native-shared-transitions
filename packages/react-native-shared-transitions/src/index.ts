// Core (navigation-agnostic)
export { SharedTransitionProvider } from './context'
export { SharedElement } from './SharedElement'
export { useSharedTransition, useSharedElementDismiss } from './useSharedTransition'
export { ZoomScreen } from './ZoomScreen'
export { useZoomScreen } from './internal/ZoomScreenBase'

// Types
export type { SharedElementProps } from './SharedElement'
export type { UseSharedElementDismissOptions } from './useSharedTransition'
export type {
  ZoomScreenProps,
  ZoomScreenHeroProps,
  ZoomScreenDragAreaProps,
  ZoomScreenState,
} from './internal/ZoomScreenBase'
export type {
  Rect,
  SharedTransitionType,
  SharedTransitionConfig,
  SharedTransitionAPI,
  SharedElementHandle,
} from './types'
