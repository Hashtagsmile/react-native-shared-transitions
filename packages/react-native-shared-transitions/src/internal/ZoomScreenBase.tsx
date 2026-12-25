import * as React from 'react'
import { StyleSheet, View, type ColorValue, type StyleProp, type ViewStyle } from 'react-native'
import { GestureDetector } from 'react-native-gesture-handler'
import Animated from 'react-native-reanimated'
import { SharedElement } from '../SharedElement'
import type {
  useSharedElementDismiss,
  UseSharedElementDismissOptions,
} from '../useSharedTransition'

type Dismiss = ReturnType<typeof useSharedElementDismiss>

/**
 * What `useZoomScreen` returns inside a `ZoomScreen`: the screen's shared id and everything
 * `useSharedElementDismiss` returns for it, `close` included.
 */
export type ZoomScreenState = Dismiss & {
  /** The id the screen was given, shared with its card. */
  id: string
}

const ZoomScreenContext = React.createContext<ZoomScreenState | null>(null)

/**
 * The `ZoomScreen` this component is rendered in: `close()` for a close button, `scrollEnabled`
 * for a hero carousel's scroll view, and the rest of what `useSharedElementDismiss` returns, to
 * wire a list of your own (with `scroll={false}`).
 */
export function useZoomScreen(): ZoomScreenState {
  const screen = React.useContext(ZoomScreenContext)
  if (!screen) {
    throw new Error(
      'react-native-shared-transitions: useZoomScreen, ZoomScreen.Hero and ZoomScreen.DragArea must be rendered inside a <ZoomScreen>.'
    )
  }
  return screen
}

type AnimatedScrollViewProps = React.ComponentProps<typeof Animated.ScrollView>

export interface ZoomScreenProps extends Pick<UseSharedElementDismissOptions, 'threshold'> {
  /** The same id as the card that opens this screen. */
  id: string
  /** The page: a `ZoomScreen.Hero` (or `ZoomScreen.DragArea`) and the rest of the content. */
  children: React.ReactNode
  /** The screen's background, faded in and out by the morph. Default `'#fff'`. */
  backgroundColor?: ColorValue
  /**
   * Whether the page scrolls. Default true: the children are rendered in a scroll view, where a
   * downward drag on the hero closes the screen at the top and scrolls the content otherwise.
   * With false they are rendered as they are, for a page that doesn't scroll or one that brings
   * its own list (wire that list with `useZoomScreen`).
   */
  scroll?: boolean
  /**
   * Props for the page's scroll view, such as `contentContainerStyle`. `onScroll`,
   * `scrollEnabled` and `bounces` are the screen's own.
   */
  scrollViewProps?: Omit<
    AnimatedScrollViewProps,
    'children' | 'onScroll' | 'scrollEnabled' | 'bounces'
  >
  /**
   * Fixed content above the page that doesn't scroll, such as a back button. It fades and moves
   * with the page. A function is given the screen's state: `({ close }) => <BackButton onPress={close} />`.
   */
  overlay?: React.ReactNode | ((screen: ZoomScreenState) => React.ReactNode)
  /** Runs when the reverse morph ends. The navigator entries go back by default. */
  onClose?: () => void
}

export interface ZoomScreenHeroProps {
  /** The hero's content. It should fill the box (`width` and `height` of `'100%'`). */
  children: React.ReactNode
  /** The box that morphs. Give it the card's aspect ratio. */
  style?: StyleProp<ViewStyle>
  /** The hero's corner radius. Default 0. */
  borderRadius?: number
  /** Whether the hero's content is ready, such as its image having loaded. Default true. */
  ready?: boolean
}

/**
 * The hero of a `ZoomScreen`: the element its card morphs into, which a swipe down drags to
 * close. One per screen; for a carousel of several photos, use `ZoomScreen.DragArea`.
 */
function ZoomScreenHero({ children, style, borderRadius, ready }: ZoomScreenHeroProps) {
  const { id, gesture } = useZoomScreen()
  return (
    <GestureDetector gesture={gesture}>
      <SharedElement id={id} style={style} borderRadius={borderRadius} ready={ready}>
        {children}
      </SharedElement>
    </GestureDetector>
  )
}

export interface ZoomScreenDragAreaProps {
  children: React.ReactNode
  style?: StyleProp<ViewStyle>
}

/**
 * The area a swipe down drags to close, for a hero made of several shared elements, such as a
 * photo carousel: wrap the carousel in it, and give every slide a `SharedElement` with the
 * screen's id, enabling only the one on screen. Use it instead of `ZoomScreen.Hero`, not with it:
 * a screen has one or the other.
 */
function ZoomScreenDragArea({ children, style }: ZoomScreenDragAreaProps) {
  const { gesture } = useZoomScreen()
  return (
    <GestureDetector gesture={gesture}>
      <View collapsable={false} style={style}>
        {children}
      </View>
    </GestureDetector>
  )
}

/**
 * Builds a navigator's `ZoomScreen` from its `useSharedElementDismiss`, which decides how the
 * screen goes back and who takes Android's back button.
 */
export function createZoomScreen(useDismiss: typeof useSharedElementDismiss) {
  /**
   * A detail screen that its card morphs into: it draws the screen's background, fades the page
   * in and out with the morph, and closes on a swipe down on the hero, with every part of
   * `useSharedElementDismiss` already wired. Mark the hero with `ZoomScreen.Hero`.
   */
  function ZoomScreen({
    id,
    children,
    backgroundColor = '#fff',
    scroll = true,
    scrollViewProps,
    overlay,
    onClose,
    threshold,
  }: ZoomScreenProps) {
    const dismiss = useDismiss(id, { onClose, threshold })
    const screen: ZoomScreenState = { ...dismiss, id }
    const { backgroundStyle, contentStyle, scrollGesture, scrollHandler, scrollEnabled } = dismiss

    return (
      <ZoomScreenContext.Provider value={screen}>
        <View style={styles.fill}>
          <Animated.View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { backgroundColor }, backgroundStyle]}
          />
          <Animated.View style={[styles.fill, contentStyle]}>
            {scroll ? (
              <GestureDetector gesture={scrollGesture}>
                <Animated.ScrollView
                  scrollEventThrottle={16}
                  {...scrollViewProps}
                  onScroll={scrollHandler}
                  scrollEnabled={scrollEnabled}
                  bounces={false}
                >
                  {children}
                </Animated.ScrollView>
              </GestureDetector>
            ) : (
              children
            )}
          </Animated.View>
          {overlay != null && (
            <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, contentStyle]}>
              {typeof overlay === 'function' ? overlay(screen) : overlay}
            </Animated.View>
          )}
        </View>
      </ZoomScreenContext.Provider>
    )
  }

  return Object.assign(ZoomScreen, { Hero: ZoomScreenHero, DragArea: ZoomScreenDragArea })
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
})
