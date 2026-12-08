# Contributing

Thanks for your interest in improving `react-native-shared-transitions`! 🎉

## Getting started

```sh
git clone https://github.com/Hashtagsmile/react-native-shared-transitions.git
cd react-native-shared-transitions
npm install            # also builds the library
npm run example        # run the Expo example on a device/simulator
```

Requires Node 22.22.2+ or 24.15+ (react-native-builder-bob).

The example app (`apps/expo-shared-transitions-example`) is the primary manual test harness. It links
the library via `file:`. On iOS and Android it runs the library's source, so changes hot-reload; the
web build and the example's types read the built `lib`, so re-run `npm run build` (or
`npm run example-clean`) after changing the library when you work on those.

## Before opening a PR

Run the full local gate — CI runs the same:

```sh
npm run type-check
npm run lint
npm run test
npm run build
npm run check:package
```

Please verify behavioural changes on **both iOS and Android** — cross-platform parity is the whole
point of this library. A short screen recording in the PR is very welcome.

## Scope

Keep changes small and focused. If you're proposing something large (a new transition type, a new
navigator adapter), open an issue first so we can align on the approach.

## Commit style

Conventional Commits are appreciated (`feat:`, `fix:`, `docs:`, `chore:`) but not required.

## Code of conduct

By participating you agree to abide by our [Code of Conduct](CODE_OF_CONDUCT.md).
