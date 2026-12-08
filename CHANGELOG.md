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

### Known limitations
- Return-to-scrolled-source, distinct `zoom`/`containerTransform` quality tiers, and a
  `@react-navigation`-core adapter are planned for upcoming releases.
