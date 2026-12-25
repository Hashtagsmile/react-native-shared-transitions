# react-native-shared-transitions

[![npm](https://img.shields.io/npm/v/react-native-shared-transitions.svg)](https://www.npmjs.com/package/react-native-shared-transitions)
[![CI](https://github.com/Hashtagsmile/react-native-shared-transitions/actions/workflows/ci.yml/badge.svg)](https://github.com/Hashtagsmile/react-native-shared-transitions/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

Pinterest-style **shared-element transitions** for React Native & Expo Router — a card morphs into
the detail screen's hero and shrinks back on swipe-down, **identically on iOS and Android**, with no
native module and no experimental build flag.

| Open, then swipe to close | Close on any photo of a carousel | Go deeper, then back out | The same on Android |
| :---: | :---: | :---: | :---: |
| <img src="docs/media/open-close.gif" width="180" alt="A card grows into its detail screen, and shrinks back when swiped down" /> | <img src="docs/media/carousel.gif" width="180" alt="Closing a carousel on another photo: it shrinks back into the card" /> | <img src="docs/media/going-deeper.gif" width="180" alt="Opening a related card from the detail, then closing each back into its card" /> | <img src="docs/media/android.gif" width="180" alt="The carousel close on Android, with the back button" /> |

**Why it exists:** the "tap a pin, it grows into the detail" transition is well-served on iOS 18+
(Expo Router's `Link.AppleZoom`) but that's iOS-only; Reanimated's shared transitions are
experimental and behind a flag; and the classic `react-native-shared-element` is unmaintained with no
New-Architecture support. This library covers the gap none of them do — *a shared-element / container
transform that renders the same on **iOS and Android**, on the New Architecture, driven entirely in
JS/Reanimated and wired into the Expo Router `Link` you already use.*

This is the development monorepo. **If you just want to use the library, read the
[package README](packages/react-native-shared-transitions/README.md)** — the same document you see on
npm.

## Repository layout

```
├── packages/
│   └── react-native-shared-transitions/   # The published library
│       ├── src/
│       │   ├── index.ts                    # Public exports
│       │   ├── context.tsx                 # SharedTransitionProvider + transition stack
│       │   ├── SharedElement.tsx           # The source/target primitive
│       │   ├── useSharedTransition.ts      # Hooks (imperative API + swipe-to-dismiss)
│       │   ├── ZoomScreen.tsx              # The ready-made detail screen
│       │   ├── internal/                   # Overlay host, measuring, what the adapters share
│       │   ├── expo-router/                # Expo Router adapter (<Link.Zoom>, ZoomScreen)
│       │   └── react-navigation/           # React Navigation adapter (<LinkZoom>, ZoomScreen)
│       └── lib/                            # Built by react-native-builder-bob (ESM + types), not committed
├── apps/
│   └── expo-shared-transitions-example/    # Expo Router example (feed → detail → deeper)
└── .github/workflows/                      # CI, and the npm release
```

## Develop

```sh
npm install            # install the workspace; also builds the library (its `prepare` script)
npm run build          # build the library (react-native-builder-bob: ESM + types)
npm run type-check
npm run test
npm run check:package  # what `npm publish` would ship
npm run example        # run the Expo example
npm run example:ios
npm run example:android
```

Requires Node 22.22.2+ or 24.15+ (react-native-builder-bob).

The example links the library via `file:`. On iOS and Android it runs the library's TypeScript source
(the package's `react-native` entry), so changes in `src` hot-reload without a rebuild. The web build
and the example's TypeScript read the built `lib`, as an app installing the package would: run
`npm run build` (or `npm run example-clean`) after changing the library when you work on web or the
public types. builder-bob has no watch mode.

## License

MIT © Oliver Lindblad
