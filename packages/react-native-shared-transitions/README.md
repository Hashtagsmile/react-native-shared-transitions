# react-native-shared-transitions

[![npm](https://img.shields.io/npm/v/react-native-shared-transitions.svg)](https://www.npmjs.com/package/react-native-shared-transitions)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](../../CONTRIBUTING.md)

Pinterest-style **shared-element transitions** for React Native & Expo Router. Wrap a card, it
morphs into the detail screen's hero — and shrinks back when you swipe down. **The same, on iOS and
Android.** No native module, no build flag, no experimental feature to enable.

```tsx
<Link.Zoom href={`/pin/${id}`} id={`pin-${id}`} style={{ width: '100%', height, borderRadius: 18 }}>
  <Image source={{ uri }} style={{ width: '100%', height: '100%' }} />
</Link.Zoom>
```

## Why use this

The "tap a pin, it grows into the detail" transition is one of the most-wanted, least-solved things
in React Native. Here's the honest landscape in 2026 — and where this library fits:

| Option | iOS | Android | Production-ready | Notes |
|---|---|---|---|---|
| Expo Router `Link.AppleZoom` | ✅ (iOS 18+) | ❌ | Alpha | Wraps the native iOS 18 zoom API. On Android and iOS 17 it silently falls back to a plain push, and it can't coexist with header bars. |
| Reanimated `sharedTransitionTag` | ⚠️ | ⚠️ | ❌ Experimental | Behind the `ENABLE_SHARED_ELEMENT_TRANSITIONS` flag; not recommended for production by the maintainers. Tied to `native-stack`, not the `Link` surface. |
| `react-native-shared-element` | ✅ | ✅ | ❌ Unmaintained | No New-Architecture / Fabric support; last release 2023. |
| **`react-native-shared-transitions`** | ✅ | ✅ | ✅ | JS/Reanimated-driven overlay, decoupled from the navigator → **identical on both platforms**, New-Arch-clean, works with the Expo Router `Link` you already use. |

**Reach for a native library instead** if you only target iOS 18+ and want the exact system zoom
(`Link.AppleZoom` is great there). This library exists for everyone who needs the same feel on
**Android too**, today.

## Install

```sh
npm install react-native-shared-transitions
```

Peer dependencies (you almost certainly already have these in an Expo/Reanimated app):

```sh
npx expo install react-native-reanimated react-native-gesture-handler react-native-portalize react-native-screens
```

(`react-native-screens` is already in every Expo Router and React Navigation native-stack app.)

Requires the New Architecture (default in Expo SDK 52+ / React Native 0.76+) and the Reanimated
worklets Babel plugin in your `babel.config.js`.

## Quick start (2 minutes)

**1. Mount the provider once**, inside your gesture root:

```tsx
// app/_layout.tsx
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

> The detail route is presented **see-through, with no animation of its own**: the morph is the
> only motion. The detail draws its own background (step 3), which fades in as the card grows out of
> the feed and out as it shrinks back, so the feed stays visible behind the card both ways. A modal
> also avoids a blended frame that a stack screen with `animation: 'none'` gets on iOS.
> `gestureEnabled: false` keeps the native back gesture from fighting the swipe-to-dismiss. On iOS
> the morph is drawn in react-native-screens' `FullWindowOverlay`, above the modal.

**2. Wrap the source card** with `Link.Zoom` (from the `/expo-router` entry):

```tsx
import { Link } from 'react-native-shared-transitions/expo-router'

<Link.Zoom
  href={`/pin/${pin.id}`}
  id={`pin-${pin.id}`}
  borderRadius={18}
  style={{ width: '100%', height, borderRadius: 18, overflow: 'hidden' }}
>
  <Image source={{ uri: pin.uri }} style={{ width: '100%', height: '100%' }} />
</Link.Zoom>
```

**3. Mark the destination hero** with the same `id`, give the screen its own background, and add
swipe-to-dismiss:

```tsx
import { StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { GestureDetector } from 'react-native-gesture-handler'
import { SharedElement } from 'react-native-shared-transitions'
import { useSharedElementDismiss } from 'react-native-shared-transitions/expo-router'

export default function PinDetail() {
  const id = usePinId()
  const { gesture, contentStyle, backgroundStyle } = useSharedElementDismiss(`pin-${id}`)

  return (
    <View style={{ flex: 1 }}>
      {/* the screen's background, faded by the transition */}
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: '#fff' }, backgroundStyle]}
      />
      <Animated.View style={[{ flex: 1 }, contentStyle]}>
        <GestureDetector gesture={gesture}>
          <SharedElement id={`pin-${id}`} style={{ width, height: HERO_H }}>
            <Image source={{ uri }} style={{ width: '100%', height: '100%' }} />
          </SharedElement>
        </GestureDetector>
        {/* ...rest of the detail... */}
      </Animated.View>
    </View>
  )
}
```

`contentStyle` fades the rest of the page in as the card lands and clears it as soon as a swipe
starts, so only the image floats over the emerging feed. Put anything fixed on top (a back button)
under `contentStyle` too.

The hook from `/expo-router` goes back with `router.back()` once the reverse morph ends (pass
`onClose` to do something else), and makes Android's back button play the reverse morph as well,
while the detail is the focused screen.

**Detail screen scrolls?** (It usually does.) Hand the hook your scroll view as well: wrap it in a
`GestureDetector` with `scrollGesture`, make it an `Animated.ScrollView` with `onScroll={scrollHandler}`,
and turn off bouncing. A downward drag on the hero then dismisses when the content is at the top and
scrolls it otherwise, and an upward drag that starts on the hero scrolls as usual. Without this, the
scroll view claims a slow downward drag before the hero does, and the swipe does nothing.

```tsx
const { gesture, scrollGesture, scrollHandler, contentStyle, backgroundStyle } =
  useSharedElementDismiss(`pin-${id}`)

<View style={{ flex: 1 }}>
  <Animated.View
    pointerEvents="none"
    style={[StyleSheet.absoluteFill, { backgroundColor: '#fff' }, backgroundStyle]}
  />
  <Animated.View style={[{ flex: 1 }, contentStyle]}>
    <GestureDetector gesture={scrollGesture}>
      <Animated.ScrollView onScroll={scrollHandler} scrollEventThrottle={16} bounces={false}>
        <GestureDetector gesture={gesture}>
          <SharedElement id={`pin-${id}`} style={{ width, height: HERO_H }}>
            <Image source={{ uri }} style={{ width: '100%', height: '100%' }} />
          </SharedElement>
        </GestureDetector>
        {/* ...rest of the detail... */}
      </Animated.ScrollView>
    </GestureDetector>
  </Animated.View>
</View>
```

**A FlashList or FlatList instead?** Pass `onScroll` from the hook, not `scrollHandler`.
`scrollHandler` is a Reanimated event handler, which works only as the `onScroll` prop of a
Reanimated animated component; these lists call `onScroll` as a function (FlashList also needs it to
recycle cells), so it throws "undefined is not a function" on every scroll. `onScroll` is a plain
function that records the scroll position. Keep the `scrollGesture` detector around the list's scroll
view:

```tsx
const { gesture, scrollGesture, onScroll } = useSharedElementDismiss(`pin-${id}`)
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
  onScroll={onScroll}
  renderScrollComponent={renderScrollComponent}
  ListHeaderComponent={/* the hero, in <GestureDetector gesture={gesture}> */}
/>
```

That's it. Put more `Link.Zoom` cards in a "more like this" grid on the detail screen and you get the
**Pinterest rabbit hole** for free — tap deeper, swipe back through the chain.

## Not using Expo Router / navigating imperatively?

`Link.Zoom` is just sugar. The primitive is navigation-agnostic — pair two `<SharedElement id>`s with
any `router.push` / `navigation.navigate` and call `begin` yourself:

```tsx
const { begin } = useSharedTransition()

<Pressable
  onPress={() => {
    begin(`pin-${id}`)
    router.push(`/pin/${id}`)
  }}
>
  <SharedElement id={`pin-${id}`} borderRadius={18} style={{ width, height }}>
    <Image source={{ uri }} style={{ width: '100%', height: '100%' }} />
  </SharedElement>
</Pressable>
```

On the detail screen, use `useSharedElementDismiss` from the main entry and pass `onClose` (your own
back). For Android's back button, call the `handleBackPress` it returns from a `BackHandler`
listener that is registered only while the screen is focused (with React Navigation,
`useFocusEffect`). It plays the reverse morph and returns `true` when it takes the press.

## API

| Export | Type | Purpose |
|---|---|---|
| `SharedTransitionProvider` | component | Mount once at the root. Hosts the morph overlay. |
| `SharedElement` | component | Marks a source card or destination hero. Match by `id`. |
| `useSharedTransition()` | hook | `{ begin(id, config?), dismiss(id, onClose?), isActive(id) }`. |
| `useSharedElementDismiss(id, opts)` | hook | `{ gesture, scrollGesture, scrollHandler, onScroll, contentStyle, backgroundStyle, handleBackPress }` for interactive swipe-down dismiss; `backgroundStyle` goes on the screen's own background layer, `scrollGesture` on a scroll view around the hero, `scrollHandler` on that scroll view when it is a Reanimated `Animated.ScrollView` or `onScroll` when a list calls `onScroll` itself (FlashList, FlatList), `handleBackPress` in an Android back handler. |
| `Link.Zoom` / `LinkZoom` | component | (`/expo-router` entry) An Expo Router `Link` that registers the source and navigates. |
| `useSharedElementDismiss(id, opts?)` | hook | (`/expo-router` entry) The same, with `onClose` defaulting to `router.back()` and Android's back button wired up while the screen is focused. |

**`SharedElement` props:** `id` (required), `borderRadius`, `type` (`'containerTransform' | 'zoom'`),
`duration`, `style`. The child should fill the box (`width`/`height` = `'100%'`) so it morphs cleanly.

**Graceful by default:** if no matching hero mounts, or the OS "reduce motion" setting is on, it's a
normal navigation — never a broken frame.

## Known limitations (v0.1)

Honest about where it's at — these land in upcoming releases:

- **`zoom` vs `containerTransform`** are the same in v0.1 (distinct quality tiers are coming).
- **`@react-navigation`-core adapter** (non-Expo-Router) isn't shipped yet — use the imperative
  primitive in the meantime.

## License

MIT © Oliver Lindblad
