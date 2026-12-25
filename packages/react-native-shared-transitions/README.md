# react-native-shared-transitions

[![npm version](https://img.shields.io/npm/v/react-native-shared-transitions.svg)](https://www.npmjs.com/package/react-native-shared-transitions)
[![CI](https://github.com/Hashtagsmile/react-native-shared-transitions/actions/workflows/ci.yml/badge.svg)](https://github.com/Hashtagsmile/react-native-shared-transitions/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](https://github.com/Hashtagsmile/react-native-shared-transitions/blob/main/LICENSE)

**Want Pinterest's smooth tap-to-expand morph in your React Native app? This is the package.**

Tap a card and it grows into the detail screen. Swipe down and it shrinks back into the card it came
from, following your finger. Flick through a photo carousel and close on any photo: it lands back in
the card. It looks the same on **iOS and Android**, runs on the New Architecture with no native code
of its own, and plugs into **Expo Router** and **React Navigation**.

| Open, then swipe to close | Close on any photo of a carousel |
| :---: | :---: |
| <img src="https://raw.githubusercontent.com/Hashtagsmile/react-native-shared-transitions/main/docs/media/open-close.gif" width="240" alt="A card grows into its detail screen, and shrinks back into the feed when swiped down" /> | <img src="https://raw.githubusercontent.com/Hashtagsmile/react-native-shared-transitions/main/docs/media/carousel.gif" width="240" alt="Swiping through photos on the detail screen, then closing: the photo on screen shrinks back into the card" /> |
| **Go deeper, then back out** | **The same on Android** |
| <img src="https://raw.githubusercontent.com/Hashtagsmile/react-native-shared-transitions/main/docs/media/going-deeper.gif" width="240" alt="Opening a related card from the detail screen, then closing each detail back into its card" /> | <img src="https://raw.githubusercontent.com/Hashtagsmile/react-native-shared-transitions/main/docs/media/android.gif" width="240" alt="The carousel close on Android, with the hardware back button" /> |

```tsx
<Link.Zoom href={`/pin/${pin.id}`} id={`pin-${pin.id}`} borderRadius={16} style={styles.card}>
  <Image source={{ uri: pin.uri }} style={{ width: '100%', height: '100%' }} />
</Link.Zoom>
```

## Features

- **The same on iOS and Android.** A Reanimated overlay animates position, size and corner radius
  above the navigator, so both platforms render the same frames.
- **Drag to close, like Pinterest.** The photo follows your finger in any direction, shrinking
  slowly, with the rest of the page riding along under it and fading into a dark backdrop; let go
  and it flies home into its card, or drag it back up to stay.
  Inside a `ScrollView`, `FlashList` or `FlatList`, a downward drag closes the screen at the top and
  scrolls the content otherwise.
- **Back from a scrolled page.** When the photo has scrolled out of view, the whole page shrinks
  into its card instead.
- **Android back button** plays the reverse morph too.
- **Chains.** Cards on a detail screen open further details, and each one closes back into the card
  it came from.
- **Carousels.** Several elements can share an id: mark the slide on screen `enabled`, and closing
  shrinks that photo back into the card, blending into the card's own image as it lands.
- **No flicker.** The morph cross-fades from the card's content to the hero's, spread over the
  growth, and hands over to the real screen with a short fade, so differences blend instead of
  popping. A hero can hold the morph back until its image has loaded.
- **Expo Router, React Navigation or any navigator.** Each has an adapter that navigates and goes
  back for you; for anything else there's a small imperative API.
- **Safe fallback.** With no matching hero on the next screen, or with Reduce Motion on, it's a
  plain navigation.

## How it compares

- Expo Router's `Link.AppleZoom` uses iOS 18's native zoom transition. It's iOS only: on Android it
  falls back to a plain push.
- Reanimated's `sharedTransitionTag` is experimental and sits behind a feature flag.
- `react-native-shared-element` doesn't support the New Architecture.

If you only target iOS 18 and later, the native zoom is a good choice. This library is for apps that
want the same transition on Android.

## Requirements

- The New Architecture (the default since React Native 0.76 and Expo SDK 52)
- `react-native-reanimated` 3.6 or later, with its Babel plugin
- `react-native-gesture-handler` 2 or later
- `react-native-screens` 3.29 or later
- `react-native-portalize` 1 or later
- `expo-router` 3 or later, only for the `react-native-shared-transitions/expo-router` entry
- `@react-navigation/native` 6 or later, only for the `react-native-shared-transitions/react-navigation`
  entry

Developed and tested with Expo SDK 54 (React Native 0.81, Reanimated 4.1, Gesture Handler 2.28).

## Installation

With Expo:

```sh
npx expo install react-native-shared-transitions react-native-reanimated react-native-gesture-handler react-native-screens react-native-portalize
```

Without Expo:

```sh
npm install react-native-shared-transitions react-native-reanimated react-native-gesture-handler react-native-screens react-native-portalize
```

Expo's Babel preset already includes Reanimated's plugin. Without Expo, add it to `babel.config.js`
as Reanimated's installation guide describes.

## Quick start with Expo Router

### 1. Add the provider and present the detail screen see-through

```tsx
// app/_layout.tsx
import { Stack } from 'expo-router'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SharedTransitionProvider } from 'react-native-shared-transitions'

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SharedTransitionProvider>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="index" />
          <Stack.Screen
            name="pin/[id]"
            options={{
              presentation: 'transparentModal',
              animation: 'none',
              gestureEnabled: false,
              contentStyle: { backgroundColor: 'transparent' },
            }}
          />
        </Stack>
      </SharedTransitionProvider>
    </GestureHandlerRootView>
  )
}
```

The detail screen has no animation of its own, so the morph is the only motion. It's transparent,
so the feed stays visible while the card grows out of it; `ZoomScreen` draws the screen's background, which
fades in and out with the morph (step 3). `gestureEnabled: false` stops the native back swipe from
competing with swipe-to-dismiss.

### 2. Wrap the card

```tsx
import { Image } from 'react-native'
import { Link } from 'react-native-shared-transitions/expo-router'

<Link.Zoom
  href={`/pin/${pin.id}`}
  id={`pin-${pin.id}`}
  borderRadius={16}
  style={{ width: '100%', height: 240, borderRadius: 16, overflow: 'hidden' }}
>
  <Image source={{ uri: pin.uri }} style={{ width: '100%', height: '100%' }} />
</Link.Zoom>
```

### 3. Build the detail screen with `ZoomScreen`

`ZoomScreen` is the detail screen: it draws the background, fades the page in and out with the
morph, scrolls it, and closes on a swipe down on the hero. Give it the card's `id`, and mark the
hero with `ZoomScreen.Hero`:

```tsx
// app/pin/[id].tsx
import { Image, Text, useWindowDimensions } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { ZoomScreen } from 'react-native-shared-transitions/expo-router'

export default function PinDetail() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { width } = useWindowDimensions()
  const pin = usePin(id) // your data

  return (
    <ZoomScreen id={`pin-${id}`} backgroundColor="#fff">
      <ZoomScreen.Hero style={{ width, height: width * pin.aspectRatio }}>
        <Image source={{ uri: pin.uri }} style={{ width: '100%', height: '100%' }} />
      </ZoomScreen.Hero>
      <Text>{pin.title}</Text>
      {/* The rest of the detail screen */}
    </ZoomScreen>
  )
}
```

Tapping the card now opens the detail screen with the morph. Swiping the hero down, or pressing
Android's back button, plays it in reverse and then calls `router.back()`.

The rest of the page fades in as the card lands. Under a swipe it moves and shrinks with the image,
pinned under it, and fades out over the first 100 pt, so only the image is left over the feed; drag
back up and it fades in again. Give the hero the card's aspect ratio, so the image scales evenly
during the morph instead of being cropped differently.

The page is a scroll view: a downward drag on the hero closes the screen only when the content is
at the top, and scrolls it otherwise. Style it with `scrollViewProps`, or pass `scroll={false}` for
a page that doesn't scroll.

Going back with the page scrolled down, there is no photo on screen to fly home, so the whole page
shrinks into its card instead. That happens once less than a quarter of the photo is on screen.

### A back button

Put anything fixed on top, such as a back button, in `overlay`. It stays put while the page
scrolls, and fades and moves with it. `close` plays the reverse morph and goes back:

```tsx
<ZoomScreen
  id={`pin-${id}`}
  overlay={({ close }) => (
    <Pressable onPress={close} style={styles.backButton}>
      <Text>Back</Text>
    </Pressable>
  )}
>
  {/* The hero and the page */}
</ZoomScreen>
```

### A hero carousel

Wrap the carousel in `ZoomScreen.DragArea` instead of using `ZoomScreen.Hero`, wrap every slide in
a `SharedElement` with the screen's `id`, and enable only the one on screen. The destination
follows the carousel: closing shrinks the photo you're looking at back into the card. There's no
carousel component to adopt; this works with the one you have. `useZoomScreen` gives a component
inside a `ZoomScreen` its `id`, and `scrollEnabled`, which holds the carousel still while the image
is dragged.

```tsx
import { SharedElement } from 'react-native-shared-transitions'
import { ZoomScreen, useZoomScreen } from 'react-native-shared-transitions/expo-router'

function HeroCarousel({ photos }: { photos: Photo[] }) {
  const { id, scrollEnabled } = useZoomScreen()
  const { width } = useWindowDimensions()
  const [active, setActive] = React.useState(0)

  return (
    <ZoomScreen.DragArea>
      <ScrollView
        horizontal
        pagingEnabled
        scrollEnabled={scrollEnabled}
        onMomentumScrollEnd={(e) => setActive(Math.round(e.nativeEvent.contentOffset.x / width))}
      >
        {photos.map((photo, i) => (
          <SharedElement key={photo.id} id={id} enabled={i === active} style={{ width, height: 480 }}>
            <Image source={{ uri: photo.uri }} style={{ width: '100%', height: '100%' }} />
          </SharedElement>
        ))}
      </ScrollView>
    </ZoomScreen.DragArea>
  )
}
```

With a horizontal FlashList or FlatList, pass `extraData={active}` so the slides re-render when it
changes:

```tsx
<FlashList
  horizontal
  pagingEnabled
  data={photos}
  extraData={active}
  scrollEnabled={scrollEnabled}
  onMomentumScrollEnd={(e) => setActive(Math.round(e.nativeEvent.contentOffset.x / width))}
  renderItem={({ item, index }) => (
    <SharedElement id={id} enabled={index === active} style={{ width, height: 480 }}>
      <Image source={{ uri: item.uri }} style={{ width: '100%', height: '100%' }} />
    </SharedElement>
  )}
/>
```

The card can show a different photo from the one you close on: the clone blends into the card's own
image as it lands. If the card can show that photo too (say, its own preview scrolls to it), the
landing is seamless.

### Waiting for the hero's image

If the hero's image may not have loaded when the detail opens, pass `ready`. The morph waits for it,
for at most 250 ms, so the card doesn't grow into an empty box:

```tsx
const [loaded, setLoaded] = React.useState(false)

<ZoomScreen.Hero ready={loaded} style={{ width, height: 480 }}>
  <Image source={{ uri }} onLoad={() => setLoaded(true)} style={{ width: '100%', height: '100%' }} />
</ZoomScreen.Hero>
```

Leave it out when the image is already cached, as it is when the card showed the same one.

### Going deeper

Put `Link.Zoom` cards on the detail screen, such as a "More like this" grid, to open further detail
screens. Each one closes back into the card it was opened from.

### Landing where the card is now

Closing flies the photo home to its card. To bring the card into view first, or to put it at the
top of the feed as Pinterest does, scroll your list in the card's `onDismissStart`, without
animating. It runs as a swipe or the back button starts closing the detail, and the card is measured
a frame later, so the photo flies to where the card is then:

```tsx
<Link.Zoom
  href={`/pin/${pin.id}`}
  id={`pin-${pin.id}`}
  onDismissStart={() => listRef.current?.scrollToIndex({ index, viewPosition: 0, animated: false })}
  style={cardStyle}
>
  <Image source={{ uri: pin.uri }} style={{ width: '100%', height: '100%' }} />
</Link.Zoom>
```

The detail screen still covers the feed at that moment, so the jump doesn't show. A list that
recycles its cells, such as FlashList, may replace the card while the detail is open; closing finds
the card showing that id at the time.

### For a clean morph

Render the same image with the same framing on the card and the hero: the same `uri`, both filling
their box (`resizeMode="cover"`, `width` and `height` of `'100%'`), and the hero with the card's
aspect ratio, so the image scales evenly instead of being cropped differently. The clone cross-fades
from the card's content to the hero's as it grows, and back to the card's as it lands, so a
difference (a tinted card image against a hero on white, say) blends rather than pops, but matching
content makes the morph invisible.

The clone draws its own copy of the card's content, so turn off any fade-in on images inside shared
elements (such as expo-image's `transition`): the copy can fade in again while the morph starts, and
show as a faint ghost.

## With React Navigation

The `react-native-shared-transitions/react-navigation` entry works the same way. Mount the provider
around your `NavigationContainer`, and present the detail screen as in step 1, which in a native
stack looks like this:

```tsx
<Stack.Screen
  name="Pin"
  component={PinDetail}
  options={{
    presentation: 'transparentModal',
    animation: 'none',
    gestureEnabled: false,
    contentStyle: { backgroundColor: 'transparent' },
  }}
/>
```

Wrap the card with `LinkZoom`, naming the screen to open and its params:

```tsx
import { LinkZoom } from 'react-native-shared-transitions/react-navigation'

<LinkZoom
  screen="Pin"
  params={{ id: pin.id }}
  id={`pin-${pin.id}`}
  borderRadius={16}
  style={{ width: '100%', height: 240, borderRadius: 16, overflow: 'hidden' }}
>
  <Image source={{ uri: pin.uri }} style={{ width: '100%', height: '100%' }} />
</LinkZoom>
```

On the detail screen, everything is as in step 3 except the import:

```tsx
import { ZoomScreen } from 'react-native-shared-transitions/react-navigation'
```

It goes back with `navigation.goBack()` when the reverse morph ends, and makes Android's back button
play the morph too.

To open a detail from a detail of the same screen, such as a "More like this" card, push it with
`action`. `navigate` to the screen you're already on updates its params instead of opening a new
one:

```tsx
import { StackActions } from '@react-navigation/native'

<LinkZoom action={StackActions.push('Pin', { id: related.id })} id={`pin-${related.id}`} style={cardStyle}>
  <Image source={{ uri: related.uri }} style={{ width: '100%', height: '100%' }} />
</LinkZoom>
```

## Other navigators

The core works with any navigator. Give the card and the hero the same `SharedElement` id, and call
`begin` right before you navigate:

```tsx
import { SharedElement, useSharedTransition } from 'react-native-shared-transitions'

const { begin } = useSharedTransition()

<Pressable
  onPress={() => {
    begin(`pin-${pin.id}`)
    openPin(pin.id) // your navigation
  }}
>
  <SharedElement id={`pin-${pin.id}`} borderRadius={16} style={{ width: '100%', height: 240 }}>
    <Image source={{ uri: pin.uri }} style={{ width: '100%', height: '100%' }} />
  </SharedElement>
</Pressable>
```

Present the detail screen as in step 1: transparent, with no animation of its own. On it, import
`ZoomScreen` from the main entry and pass `onClose`, which runs when the reverse morph ends:

```tsx
import { ZoomScreen } from 'react-native-shared-transitions'

<ZoomScreen id={`pin-${id}`} onClose={() => goBack() /* your navigation */}>
  {/* The hero and the page */}
</ZoomScreen>
```

For Android's back button, add `useZoomScreen().handleBackPress` as a `BackHandler` listener while
the screen is focused, from a component inside the `ZoomScreen`. It plays the reverse morph and
returns `true` when it takes the press.

## Wiring the detail screen yourself

`ZoomScreen` is built on `useSharedElementDismiss`, which you can use directly when the screen
needs a layout `ZoomScreen` doesn't give you. Import it from your navigator's entry, give the hero
the same `id` as the card, and apply what it returns:

```tsx
// app/pin/[id].tsx
import { Image, StyleSheet, View, useWindowDimensions } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import Animated from 'react-native-reanimated'
import { GestureDetector } from 'react-native-gesture-handler'
import { SharedElement } from 'react-native-shared-transitions'
import { useSharedElementDismiss } from 'react-native-shared-transitions/expo-router'

export default function PinDetail() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { width } = useWindowDimensions()
  const pin = usePin(id) // your data
  const { gesture, contentStyle, backgroundStyle } = useSharedElementDismiss(`pin-${id}`)

  return (
    <View style={{ flex: 1 }}>
      {/* The screen's background, faded in and out by the morph */}
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: '#fff' }, backgroundStyle]}
      />
      <Animated.View style={[{ flex: 1 }, contentStyle]}>
        <GestureDetector gesture={gesture}>
          <SharedElement id={`pin-${id}`} style={{ width, height: width * pin.aspectRatio }}>
            <Image source={{ uri: pin.uri }} style={{ width: '100%', height: '100%' }} />
          </SharedElement>
        </GestureDetector>
        {/* The rest of the detail screen */}
      </Animated.View>
    </View>
  )
}
```

Put anything fixed on top, such as a back button, under `contentStyle` too. Apply `contentStyle`
and `backgroundStyle` to views that fill the screen.

### When that screen scrolls

Wrap the scroll view in a `GestureDetector` with `scrollGesture`, turn off bouncing, pass it
`scrollEnabled`, and give the hook the scroll position. A downward drag on the hero then closes the
screen only when the content is at the top, and scrolls it otherwise. Without this, the scroll view
takes slow downward drags and the swipe does nothing. `scrollEnabled` is `false` while the image is
under the finger, so the page holds still: without it, a drag that turns back up scrolls the page
under the image. Pass it to a hero carousel's scroll view too.

For a Reanimated `Animated.ScrollView`, pass `scrollHandler`:

```tsx
const { gesture, scrollGesture, scrollHandler, scrollEnabled, contentStyle, backgroundStyle } =
  useSharedElementDismiss(`pin-${id}`)

<GestureDetector gesture={scrollGesture}>
  <Animated.ScrollView
    onScroll={scrollHandler}
    scrollEventThrottle={16}
    bounces={false}
    scrollEnabled={scrollEnabled}
  >
    <GestureDetector gesture={gesture}>
      <SharedElement id={`pin-${id}`} style={heroStyle}>{/* image */}</SharedElement>
    </GestureDetector>
    {/* The rest of the detail screen */}
  </Animated.ScrollView>
</GestureDetector>
```

For FlashList, FlatList and other lists that call `onScroll` themselves, pass `onScroll` instead.
`scrollHandler` works only as the `onScroll` prop of a Reanimated component; a list that calls it as
a function throws "undefined is not a function".

```tsx
import * as React from 'react'
import { ScrollView, type ScrollViewProps } from 'react-native'
import { FlashList } from '@shopify/flash-list'

const { gesture, scrollGesture, onScroll, scrollEnabled } = useSharedElementDismiss(`pin-${id}`)

// Keep it stable across renders, or the list remounts its scroll view.
const renderScrollComponent = React.useMemo(
  () =>
    React.forwardRef<ScrollView, ScrollViewProps>((props, ref) => (
      <GestureDetector gesture={scrollGesture}>
        <ScrollView {...props} ref={ref} bounces={false} />
      </GestureDetector>
    )),
  [scrollGesture]
)

<FlashList
  data={related}
  renderItem={renderItem}
  onScroll={onScroll}
  scrollEnabled={scrollEnabled}
  renderScrollComponent={renderScrollComponent}
  ListHeaderComponent={
    <GestureDetector gesture={gesture}>
      <SharedElement id={`pin-${id}`} style={heroStyle}>{/* image */}</SharedElement>
    </GestureDetector>
  }
/>
```

With a list of your own inside a `ZoomScreen`, pass the screen `scroll={false}` and wire the list
the same way from a component inside it, with `useZoomScreen()` in place of the hook.

## API

### `<SharedTransitionProvider>`

Mount it once, inside `GestureHandlerRootView` and around your navigator. It draws the morph in an
overlay above the screens.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `dimColor` | `string` | none | A backdrop color that fades in behind the morph, such as `'rgba(0,0,0,0.4)'`. |
| `scrimColor` | `string` | `'#000'` | The backdrop behind the photo while it's dragged to close: the page fades into it, and it lifts as the photo flies home. It reaches 85% opacity. `'#fff'` for a white one, `'transparent'` for none; a color with its own alpha is lighter still. |
| `debug` | `boolean` | `false` | Logs transition events to the console and shows them on screen, in development. Off, the library logs nothing. |

### `<SharedElement>`

Marks a card or a hero. A card and a hero with the same `id` morph into each other. Its child should
fill it (`width` and `height` of `'100%'`).

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `id` | `string` | required | The same on the card and the hero. |
| `style` | `ViewStyle` | | The box that morphs. |
| `borderRadius` | `number` | `0` | The corner radius the morph animates from and to. |
| `duration` | `number` | `320` | The morph's length in milliseconds. Set it on the card. |
| `type` | `'containerTransform' \| 'zoom'` | `'containerTransform'` | Set it on the card. Both look the same for now. |
| `enabled` | `boolean` | `true` | Whether it takes part in transitions. Of several elements with the same `id`, such as a carousel's slides, only an enabled one is the card or the hero. |
| `ready` | `boolean` | `true` | On a hero: whether its content is ready, such as its image having loaded. While `false`, the morph waits, for at most 250 ms. |
| `onDismissStart` | `() => void` | | On a card: runs as its detail screen starts closing, before the card is measured for the flight home. Scroll your list here, without animating. |

### `<Link.Zoom>` and `<LinkZoom>`

A card that starts the morph and then navigates when pressed. Both take `onPress` (called before
navigating) and these `SharedElement` props: `id`, `style`, `borderRadius`, `duration`, `type` and
`onDismissStart`. Plus where to go:

| Entry | Component | Where to go |
| --- | --- | --- |
| `/expo-router` | `Link.Zoom` (or `LinkZoom`) | `href`, as for Expo Router's `Link`. `Link` is Expo Router's `Link` with `Zoom` added, so `<Link href>` works as usual. |
| `/react-navigation` | `LinkZoom` | `screen` and `params`, as for `navigation.navigate`, or an `action` to dispatch instead, such as `StackActions.push(...)`. |

### `<ZoomScreen>`

The detail screen a card morphs into, with the background, the fades, swipe-to-dismiss and
scrolling wired. Import it from your navigator's entry: from `/expo-router` it closes with
`router.back()`, from `/react-navigation` with `navigation.goBack()`, and both handle Android's back
button while the screen is focused. The main entry's version does neither, so pass `onClose`.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `id` | `string` | required | The same as the card's. |
| `backgroundColor` | `ColorValue` | `'#fff'` | The screen's background, faded in and out by the morph. |
| `scroll` | `boolean` | `true` | Whether the children are rendered in a scroll view. |
| `scrollViewProps` | `ScrollViewProps` | | Props for that scroll view, such as `contentContainerStyle`. `onScroll`, `scrollEnabled` and `bounces` are the screen's own. |
| `overlay` | `ReactNode \| (screen) => ReactNode` | | Fixed content above the page, such as a back button. A function is given what `useZoomScreen` returns. |
| `onClose` | `() => void` | `router.back()` or `navigation.goBack()` (navigator entries) | Runs when the reverse morph ends. |
| `threshold` | `number` | `120` | The downward drag, in points, past which letting go closes the screen. |

| Part | Use |
| --- | --- |
| `<ZoomScreen.Hero>` | The element the card morphs into, which a swipe drags to close. Takes `style`, `borderRadius` and `ready`, as `SharedElement` does. One per screen. |
| `<ZoomScreen.DragArea>` | Instead of `Hero`, around a hero made of several `SharedElement`s, such as a carousel. Takes `style`. |
| `useZoomScreen()` | Inside a `ZoomScreen`: its `id`, and everything `useSharedElementDismiss` returns, such as `close` and `scrollEnabled`. |

### `useSharedElementDismiss(id, options?)`

What `ZoomScreen` is built on: swipe-to-dismiss and the reverse morph for a detail screen you lay
out yourself. Import it from your navigator's entry:
from `/expo-router` it calls `router.back()` when the reverse morph ends, from `/react-navigation`
`navigation.goBack()`, and both handle Android's back button while the screen is focused. The main
entry's version does neither, so pass `onClose` and register `handleBackPress` yourself.

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `onClose` | `() => void` | `router.back()` or `navigation.goBack()` (navigator entries) | Runs when the reverse morph ends. |
| `threshold` | `number` | `120` | The downward drag, in points, past which letting go closes the screen. A flick down closes it too. |

| Returns | Use |
| --- | --- |
| `gesture` | On a `GestureDetector` around the hero. |
| `contentStyle` | On the screen's content, a view that fills the screen: fades it in and out with the morph, and moves it with the image under a swipe. |
| `backgroundStyle` | On the screen's own background layer, a view that fills the screen. |
| `scrollGesture` | On a `GestureDetector` around the scroll view, when the screen scrolls. |
| `scrollEnabled` | The `scrollEnabled` of the screen's scroll views: `false` while the image is under the finger. |
| `scrollHandler` | The `onScroll` of a Reanimated `Animated.ScrollView`. |
| `onScroll` | The `onScroll` of a FlashList, FlatList or other list that calls it as a function. |
| `handleBackPress` | For a `BackHandler` listener: plays the reverse morph and returns `true` when it takes the press. |
| `close` | For a close button: plays the reverse morph, then `onClose`. |

### `useSharedTransition()`

| Returns | Description |
| --- | --- |
| `begin(id, config?)` | Starts the morph from the card with this `id`. Call it right before navigating. `config` takes `type` and `duration`. |
| `dismiss(id, onClose?)` | Plays the reverse morph, then calls `onClose`. |
| `isActive(id)` | Whether a transition with this `id` is open or opening. |

## Limitations

- `type="zoom"` looks the same as `containerTransform` for now.

## Contributing

Issues and pull requests are welcome. See
[CONTRIBUTING.md](https://github.com/Hashtagsmile/react-native-shared-transitions/blob/main/CONTRIBUTING.md)
for the development setup.

## License

MIT © Oliver Lindblad
