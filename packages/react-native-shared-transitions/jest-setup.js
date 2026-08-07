/* eslint-env jest */

// Reanimated v4's official mock boots the worklets runtime, which throws under
// Node. We only need a handful of APIs for unit tests, so mock them directly.
jest.mock('react-native-reanimated', () => {
  const React = require('react')
  const { View } = require('react-native')

  const makeSV = (v) => ({ value: v })
  const AnimatedView = React.forwardRef((props, ref) =>
    React.createElement(View, { ...props, ref })
  )

  return {
    __esModule: true,
    default: {
      View: AnimatedView,
      createAnimatedComponent: (C) => C,
    },
    useSharedValue: (v) => {
      const ref = React.useRef(makeSV(v))
      return ref.current
    },
    useAnimatedStyle: (fn) => {
      try {
        return fn()
      } catch {
        return {}
      }
    },
    useAnimatedRef: () => React.useRef(null),
    // On the UI thread this reads a live layout; off it there is nothing to
    // measure, so hand back a fixed frame that keeps the interpolation maths
    // exercised rather than short-circuited.
    measure: () => ({
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      pageX: 0,
      pageY: 0,
    }),
    runOnUI:
      (fn) =>
      (...args) =>
        fn(...args),
    makeMutable: (v) => makeSV(v),
    withTiming: (to) => to,
    withSpring: (to) => to,
    runOnJS:
      (fn) =>
      (...args) =>
        fn(...args),
    interpolate: (_x, _inR, outR) => outR[0],
    Extrapolation: { CLAMP: 'clamp', EXTEND: 'extend' },
    Easing: {
      bezier: () => (t) => t,
      linear: (t) => t,
      inOut: () => (t) => t,
      out: () => (t) => t,
    },
  }
})

require('react-native-gesture-handler/jestSetup')

// Portalize renders through a host context; in tests a plain passthrough is enough.
jest.mock('react-native-portalize', () => {
  const React = require('react')
  return {
    Host: ({ children }) => React.createElement(React.Fragment, null, children),
    Portal: ({ children }) => React.createElement(React.Fragment, null, children),
  }
})
