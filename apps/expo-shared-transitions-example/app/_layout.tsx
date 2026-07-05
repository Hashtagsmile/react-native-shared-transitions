import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { SharedTransitionProvider } from 'react-native-shared-transitions'

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <SharedTransitionProvider dimColor="rgba(0,0,0,0.6)">
          <StatusBar style="dark" />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#fff' } }}>
            <Stack.Screen name="index" />
            <Stack.Screen
              name="pin/[id]"
              options={{
                // 'fade' keeps the FEED visible and cross-fades the detail in over
                // it — so the card expands out of the feed (dimming via the backdrop)
                // instead of over an opaque flash. Works in light OR dark. We use our
                // own swipe-to-dismiss instead of the native back gesture.
                animation: 'fade',
                gestureEnabled: false,
              }}
            />
          </Stack>
        </SharedTransitionProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  )
}
