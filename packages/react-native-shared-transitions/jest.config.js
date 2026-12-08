module.exports = {
  preset: 'react-native',
  setupFiles: ['./jest-setup.js'],
  testMatch: ['**/__tests__/**/*.test.(ts|tsx)'],
  // The build output mirrors src/; keep Jest's module map to the source.
  modulePathIgnorePatterns: ['<rootDir>/lib/'],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|react-native-gesture-handler|react-native-reanimated|react-native-worklets|react-native-portalize|react-native-safe-area-context)/)',
  ],
}
