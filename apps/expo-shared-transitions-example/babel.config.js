module.exports = function (api) {
  api.cache(true)
  return {
    presets: ['babel-preset-expo'], // includes Expo Router
    plugins: [
      'react-native-worklets/plugin', // Reanimated v4 worklets plugin — must be last
    ],
  }
}
