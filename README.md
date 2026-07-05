# react-native-shared-transitions

[![npm](https://img.shields.io/npm/v/react-native-shared-transitions.svg)](https://www.npmjs.com/package/react-native-shared-transitions)
[![CI](https://github.com/Hashtagsmile/react-native-shared-transitions/actions/workflows/ci.yml/badge.svg)](https://github.com/Hashtagsmile/react-native-shared-transitions/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

Pinterest-style **shared-element transitions** for React Native & Expo Router — a card morphs into
the detail screen's hero and shrinks back on swipe-down, **identically on iOS and Android**, with no
native module and no experimental build flag.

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
│       │   ├── internal/                   # Overlay host, measuring
│       │   └── expo-router/                # <Link.Zoom> adapter
│       └── tsup.config.ts                  # ESM + CJS + d.ts build
├── apps/
│   └── expo-shared-transitions-example/    # Expo Router example (feed → detail → deeper)
└── .github/workflows/                      # CI
```

## Develop

```sh
npm install            # install the workspace
npm run build          # build the library (tsup)
npm run type-check
npm run test
npm run example        # run the Expo example (build the library first, or use example-clean)
npm run example:ios
npm run example:android
```

The example links the library via `file:` and imports the built `dist`, so run `npm run build`
(or `npm run example-clean`) after changing library source.

## License

MIT © Oliver Lindblad
