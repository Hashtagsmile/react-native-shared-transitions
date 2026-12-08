# Changelog

All notable changes to `react-native-shared-transitions` are documented here.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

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

### Known limitations
- On iOS, with the detail route on `animation: 'none'`, one blended frame of the feed and the detail
  can show as the detail is pushed or popped (8–25 ms in simulator recordings): react-native-screens
  runs `none` as a zero-length fade.
- Return-to-scrolled-source, distinct `zoom`/`containerTransform` quality tiers, and a
  `@react-navigation`-core adapter are planned for upcoming releases.
