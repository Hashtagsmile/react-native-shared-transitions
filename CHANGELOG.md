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

### Known limitations
- Return-to-scrolled-source, distinct `zoom`/`containerTransform` quality tiers, and a
  `@react-navigation`-core adapter are planned for upcoming releases.
