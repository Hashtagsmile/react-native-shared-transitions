import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { SharedTransitionProvider } from 'react-native-shared-transitions'

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <SharedTransitionProvider debug>
          <StatusBar style="dark" />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#fff' } }}>
            <Stack.Screen name="index" />
            <Stack.Screen
              name="pin/[id]"
              options={{
                // Let the shared-element morph be the ONLY motion, and use our own
                // swipe-to-dismiss instead of the native back gesture.
                animation: 'none',
                gestureEnabled: false,
              }}
            />
          </Stack>
        </SharedTransitionProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  )
}
