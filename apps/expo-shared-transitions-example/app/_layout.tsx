import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { SharedTransitionProvider } from 'react-native-shared-transitions'

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <SharedTransitionProvider>
          <StatusBar style="dark" />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#fff' } }}>
            <Stack.Screen name="index" />
            <Stack.Screen
              name="pin/[id]"
              options={{
                // Present the detail TRANSPARENTLY over the feed so the feed stays
                // visible behind it. The detail draws its own background (faded in by
                // the morph, out on dismiss), so the card expands out of the feed and
                // the feed emerges smoothly as you swipe back — theme-agnostic, no flash.
                presentation: 'transparentModal',
                animation: 'none',
                gestureEnabled: false,
                contentStyle: { backgroundColor: 'transparent' },
              }}
            />
          </Stack>
        </SharedTransitionProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  )
}
