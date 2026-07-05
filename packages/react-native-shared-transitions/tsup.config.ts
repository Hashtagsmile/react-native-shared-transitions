import { defineConfig } from 'tsup'

const external = [
  // core
  'react',
  'react/jsx-runtime',
  'react-native',

  // RN deps used by the lib (do NOT bundle)
  'react-native-gesture-handler',
  'react-native-reanimated',
  'react-native-worklets',
  'react-native-safe-area-context',
  'react-native-portalize',

  // optional peer — only used by the /expo-router entry
  'expo-router',
]

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    'expo-router/index': 'src/expo-router/index.ts',
  },
  format: ['esm', 'cjs'],
  dts: true,
  sourcemap: true,
  clean: true,
  treeshake: true,
  minify: false,
  target: 'es2017',
  platform: 'neutral',

  external,
  skipNodeModulesBundle: true,

  esbuildOptions(opts) {
    opts.conditions = ['react-native', 'module', 'import', 'default']
  },
})
