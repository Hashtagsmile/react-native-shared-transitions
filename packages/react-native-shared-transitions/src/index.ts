// Core (navigation-agnostic)
export { SharedTransitionProvider } from './context'
export { SharedElement } from './SharedElement'
export { useSharedTransition, useSharedElementDismiss } from './useSharedTransition'

// Types
export type { SharedElementProps } from './SharedElement'
export type { UseSharedElementDismissOptions } from './useSharedTransition'
export type {
  Rect,
  SharedTransitionType,
  SharedTransitionConfig,
  SharedTransitionAPI,
  SharedElementHandle,
} from './types'
