# Changelog

All notable changes to `react-native-shared-transitions` are documented here.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.6.0] - 2026-12-25

### Added
- **`ZoomScreen`**, a ready-made detail screen, from the `/expo-router` and `/react-navigation`
  entries and the main one. It draws the screen's background, fades the page in and out with the
  morph, scrolls it, and closes on a swipe down on the hero, so a detail screen no longer wires
  `useSharedElementDismiss` by hand:
  `<ZoomScreen id><ZoomScreen.Hero>…</ZoomScreen.Hero>…</ZoomScreen>`. `overlay` takes fixed content
  such as a back button, `ZoomScreen.DragArea` wraps a hero carousel, and `useZoomScreen()` gives the
  components inside it the screen's state. The hook is unchanged and still there for a layout of your
  own.
- **`close` from `useSharedElementDismiss`**, for a close button: it plays the reverse morph, then
  `onClose`.

### Fixed
- **Going back from a detail scrolled past its hero** no longer flies the hero in from above the
  screen. With less than a quarter of the hero on screen, the whole page shrinks into the card
  instead, rounding to the card's corners and fading out as it lands. `contentStyle` and
  `backgroundStyle` from `useSharedElementDismiss` carry it, so a hand-wired screen gets it too.

## [0.5.0] - 2026-12-09

### Added
- **`scrimColor` on `SharedTransitionProvider`**: the color of the backdrop behind a photo dragged to
  close. Default `'#000'`, as before; `'#fff'` gives a white one, `'transparent'` none.

### Fixed
- **The card's look no longer snaps to the hero's at the start of a morph.** The clone's cross-fade
  ran linearly over the first half of the morph's progress, which the spring covers in about 95 ms,
  so a card that looks different from its hero (a darkened product shot against a hero on white)
  changed within a frame or two of the tap. It is now eased: the hero's look is at 0.2 at 100 ms and
  0.9 at 200 ms, coming in as the clone grows. Closing mirrors it, so the card's look comes in as the
  clone lands, for the back button and a swipe alike. The clone still always covers its box.

## [0.4.0] - 2026-12-08

### Changed
- **Swipe-to-dismiss works like Pinterest's.** Measured against a 60 fps recording of Pinterest:
  - The photo follows the finger in any direction, scaling about the point grabbed. It shrinks only
    slowly (about 0.36 of its size per screen height dragged, to at most half) and rounds its corners
    to the card's. Before, the clone moved along the path from the hero to the card as the finger
    went down, and was card-sized after about 220 pt.
  - The rest of the page rides along under the photo, moving and shrinking with it, and fades into
    a dark scrim over the first 100 pt (from 20 pt); its background goes a little later, so the text
    never fades over the feed. Drag back up and the page fades in again. Before, the whole screen
    faded out within 60 pt and stayed where it was.
  - Let go past the threshold, or flick down, and the photo flies home into its card in about
    170 ms, from wherever it was let go, as the scrim lifts. Short of it, or dragged back up, it
    settles back.

### Added
- **`scrollEnabled` from `useSharedElementDismiss`**: pass it to the detail's scroll views. It is
  `false` while the photo is under the finger, so a drag that turns back up no longer scrolls the
  page under the photo, or leaves it scrolled when the photo settles back.
- **`onDismissStart` on `SharedElement`, `Link.Zoom` and `LinkZoom`**: runs on the card as a swipe or
  the back button starts closing its detail. Scroll the list there, without animating, to bring the
  card into view, or to put it at the top as Pinterest does. The card is measured a frame later, and
  the photo flies to where the card is then.

### Fixed
- **A card that goes while its detail is open** (a list recycling its cell, or scrolling it away)
  no longer ends the transition and the morph with it. Closing finds the card showing that id at the
  time, and flies to it.

### Deprecated
- `useSharedElementDismiss`'s `dismissDistance` option is no longer used.

## [0.3.1] - 2026-12-08

### Fixed
- **No blink when a morph starts.** The card was hidden as soon as both rects were measured, but the
  clone draws a fresh copy of the card's content, and an image in it takes a few frames to decode and
  paint: for about 50 ms neither the card nor the clone was on screen. The card now stays visible,
  under the clone, until the clone has drawn (three frames after its first layout, at most 100 ms),
  and then hides in the same UI frame as the morph starts. The wait for a `ready` destination runs
  alongside, so the longest a morph waits is still 250 ms.
- **Every swap between the clone and a real element happens in one UI frame**, at both ends of a
  morph: hiding the card, handing back to the hero, and handing back to the card on close, where it
  shows before the clone fades out. Before, these were separate writes from JS that could land a
  frame apart.

## [0.3.0] - 2026-12-08

### Added
- **`enabled` on `SharedElement`**, default `true`, for a destination that changes while the detail
  is open, such as a hero carousel. Several elements can share an id; only an enabled one is the
  card or the hero. Wrap each slide and set `enabled={index === activeIndex}`: switching hands the
  hero over (the new slide takes on the old one's hidden state, the old one shows again), and a
  dismiss shrinks the slide on screen back into the card.
- **`ready` on `SharedElement`**, opt-in: while a hero's `ready` is `false` (its image still loading,
  say), the morph waits for it, for at most 250 ms.
- README: GIFs of the transition, the carousel pattern, and how to get a clean morph.

### Changed
- **The library is quiet unless `debug` is on.** In development it used to print an `[RNST]` line to
  the console for every shared element that mounted and every step of every transition, in every
  app using it. Those events now log only with `<SharedTransitionProvider debug>`. A
  `SharedElement` with no provider above it is the one exception: it warns once.

### Fixed
- **The card no longer shows through the hero.** The clone drew the card's content at full opacity
  for the whole morph and faded the hero's in on top, so a hero with transparent areas or different
  framing showed the card through it to the end. The hero's content now fades in over the first half
  of the morph and the card's fades out under it over the second, so the clone stays opaque
  throughout and ends on the hero alone; the reverse morph runs the same curve backwards.
- **No pop when a morph lands at either end.** A close, and a swipe that springs back, swapped the
  clone for the real element in a single frame. Like the open already did, they now show the element
  under the clone and fade the clone out over 140 ms.
- **A dismiss starts from the hero as it is now.** The swipe and the back button measure the hero
  again and draw its current content, rather than reusing what was captured on open.

## [0.2.0] - 2026-12-08

### Added
- **A React Navigation adapter**, `react-native-shared-transitions/react-navigation`. Its `LinkZoom`
  opens a screen with `navigation.navigate(screen, params)`, or dispatches an `action` such as
  `StackActions.push(...)` to open a detail from a detail of the same screen. Its
  `useSharedElementDismiss` goes back with `navigation.goBack()` when the reverse morph ends, and
  plays the morph on Android's back button while the screen is focused.

### Changed
- `expo-router` and `@react-navigation/native` are listed as optional peer dependencies, so npm
  checks their versions when they're installed.

## [0.1.1] - 2026-12-08

### Added
- **`onScroll` from `useSharedElementDismiss`**, a plain function that records the scroll position,
  for FlashList, FlatList and other lists that call their `onScroll` themselves. `scrollHandler` is a
  Reanimated event handler: passed to such a list, it threw "undefined is not a function" on every
  scroll event, and the hero never learned the content was scrolled, so a downward drag dismissed
  even halfway down the list.

### Changed
- **The README is rewritten for the npm page:** requirements and tested versions, complete
  Expo Router and React Navigation examples, the FlashList and FlatList setup, and an API reference
  with every prop, option and return value. Its links are absolute, so they work on npm.

## [0.1.0] - 2026-12-08

First release.

### Added
- Initial v0.1 engine: `SharedTransitionProvider`, `SharedElement`, `useSharedTransition`,
  `useSharedElementDismiss`, and the `Link.Zoom` Expo Router adapter.
- Cross-platform container-transform morph (position, size, corner-radius, content crossfade) driven
  by a Reanimated overlay decoupled from the navigator.
- Interactive swipe-down-to-dismiss.
- Transition stack so chained "Pinterest rabbit hole" navigation composes.
- Expo Router example app (feed → detail → deeper).

### Changed
- **Built with react-native-builder-bob instead of tsup**, as `create-react-native-library` sets a
  library up: ES modules only, one file per source file, and per-file types.
  - **iOS and Android (Metro) run the TypeScript source.** The `react-native` entry of both `.` and
    `./expo-router` now points at `src/`, not at the esbuild CommonJS bundle in `dist/`, so the app's
    Reanimated/worklets Babel plugin transforms the library's worklets (the gesture callbacks and
    `measure`) as it would the app's own.
  - **One copy of each module.** tsup bundled `/expo-router` separately, with its own copy of the
    provider's context (hence the `globalThis` workaround in `context.tsx`). Both entries now
    import the same files.
  - **Web and other bundlers** get `lib/module`, Babel's output file by file with `.js` import paths.
    `require` loads it too (bundlers, Metro, babel-jest; Node's own `require()` on 20.19+ and
    22.12+); there is no CommonJS build.
  - **Types** come from `lib/typescript/src/`, one `.d.ts` per module. A `source` export condition
    points at `src/` as well.
- **Development:** `npm install` builds the library (its `prepare` script runs `bob build`); there's
  no watch mode, so `npm run dev` is gone. The build needs Node 22.22.2+ or 24.15+, so CI runs on
  Node 22 and 24 instead of 18, 20 and 22. CI runs `npm run check:package`, which fails if an entry
  point is missing from the tarball or a test or config file is in it.
- **The detail route is presented see-through, and the card grows out of the visible feed.** The
  route now takes `presentation: 'transparentModal'`, `animation: 'none'` and a transparent
  `contentStyle`, and the detail screen draws its own background layer with the new `backgroundStyle`
  from `useSharedElementDismiss`, which fades in with the morph and out on dismiss. On the way back
  the feed emerges behind the shrinking image, and the route is popped only when the reverse morph
  ends (it used to be popped first). `contentStyle` now fades the rest of the page over the top 35%
  of the transition, so a swipe clears the text almost at once and leaves only the image over the
  feed. On iOS the morph is drawn in react-native-screens' `FullWindowOverlay`, a window above the
  modal; on Android it stays in the portal. **New peer dependency:** `react-native-screens`
  (≥ 3.29), already in every Expo Router and React Navigation native-stack app. The README's quick
  start shows the new route options and background layer.

### Fixed
- **Swipe-to-dismiss works with a slow drag when the hero is inside a scroll view.** The scroll
  view's own pan started at about 10 pt, before the hero's (12 pt), and with nowhere to scroll it
  swallowed the drag: a deliberate swipe did nothing, only a quick flick dismissed. The hero's pan
  now decides itself whether a touch is a swipe-to-dismiss (downward, with the content at the top)
  and runs alongside the scroll view, which keeps upward and sideways drags, and downward ones while
  scrolled down. `useSharedElementDismiss` also returns `scrollGesture` (wrap the scroll view in a
  `GestureDetector` with it) and `scrollHandler` (the `onScroll` of an `Animated.ScrollView`); the
  example's detail screen uses both. Checked on the iOS simulator with slow, stepped, short, sideways
  and upward drags, scrolled and not; not yet on Android.
- **The tapped card no longer blinks out before the morph.** It was hidden on tap, while the clone
  only appeared once both ends were measured, 70–110 ms later behind the detail screen's mount, so
  its slot sat empty. It now stays until the clone, drawn exactly over it, starts to move. Checked
  frame by frame in an iOS simulator recording.
- **Android's back button plays the reverse morph.** It used to close the detail at once. The
  `/expo-router` entry has its own `useSharedElementDismiss`, which takes the back press (or back
  gesture) while the detail is the focused screen, plays the reverse morph and then goes back with
  `router.back()`, now the default `onClose`. A screen pushed on top of the detail goes back as usual.
  Without Expo Router, the main entry's hook returns `handleBackPress` to call from your own
  `BackHandler` listener. A second press while the detail is closing is ignored rather than popping
  it halfway through.
- **Closing a detail you've scrolled down no longer pops the hero back to the top first.** The
  reverse morph started from where the hero was when the detail opened. It now measures the hero
  again as the close starts, so the image shrinks from where it is, or comes in from the top edge
  when it's scrolled out of view. Checked on the Android emulator and the iOS simulator.
- **On Android the morph no longer jumps by the status bar's height.** With edge-to-edge,
  `measure` put every point about 24 dp too high, while the overlay draws from the top of the
  screen: the image started above its card, landed above the hero and then dropped into place, and
  on the way back it landed over the search bar before snapping onto the card. Positions are now
  measured relative to a marker at the overlay's top-left corner, together with it and by the same
  method (Reanimated's `measure`, or `measureInWindow` when that fails), so whatever offset a method
  has cancels out. Checked frame by frame on an Android 11 emulator (open, back button, short and
  slow swipes, a chain from a detail's grid and back) and again on the iOS simulator.
- **No blended frame as the detail opens or closes on iOS.** With the detail on a stack route with
  `animation: 'none'`, react-native-screens ran a zero-length fade that showed one frame of the feed
  and the detail mixed (8–25 ms in simulator recordings). The see-through modal above has no such
  frame. Checked frame by frame on the iOS simulator: open, back button, slow swipe, cancelled swipe
  and a chain from a detail's "More like this" grid and back; not yet on Android.

### Known limitations
- Distinct `zoom`/`containerTransform` quality tiers and a `@react-navigation`-core adapter are
  planned for upcoming releases.

[Unreleased]: https://github.com/Hashtagsmile/react-native-shared-transitions/compare/v0.6.0...HEAD
[0.6.0]: https://github.com/Hashtagsmile/react-native-shared-transitions/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/Hashtagsmile/react-native-shared-transitions/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/Hashtagsmile/react-native-shared-transitions/compare/v0.3.1...v0.4.0
[0.3.1]: https://github.com/Hashtagsmile/react-native-shared-transitions/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/Hashtagsmile/react-native-shared-transitions/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/Hashtagsmile/react-native-shared-transitions/compare/v0.1.1...v0.2.0
[0.1.1]: https://github.com/Hashtagsmile/react-native-shared-transitions/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/Hashtagsmile/react-native-shared-transitions/releases/tag/v0.1.0
