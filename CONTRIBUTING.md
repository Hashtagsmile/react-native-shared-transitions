# Contributing

Thanks for your interest in improving `react-native-shared-transitions`! 🎉

## Getting started

```sh
git clone https://github.com/Hashtagsmile/react-native-shared-transitions.git
cd react-native-shared-transitions
npm install
npm run build          # build the library
npm run example        # run the Expo example on a device/simulator
```

The example app (`apps/expo-shared-transitions-example`) is the primary manual test harness. It links
the library via `file:` and imports the built `dist`, so re-run `npm run build` (or
`npm run example-clean`) after changing library source.

## Before opening a PR

Run the full local gate — CI runs the same:

```sh
npm run type-check
npm run lint
npm run test
npm run build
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
