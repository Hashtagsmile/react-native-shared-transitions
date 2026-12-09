import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { SharedTransitionProvider } from 'react-native-shared-transitions'

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        {/* `snapshot`: the morph draws pictures of the card and the hero, taken
            with react-native-view-shot, instead of a second render of their
            content. Optional; remove it and nothing else changes. */}
        <SharedTransitionProvider snapshot>
          <StatusBar style="dark" />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#fff' } }}>
            <Stack.Screen name="index" />
            <Stack.Screen
              name="pin/[id]"
              options={{
                // Present the detail see-through over the feed, with no animation of
                // its own: the morph is the only motion. The detail draws its own
                // background (useSharedElementDismiss's backgroundStyle), faded in by
                // the morph and out on dismiss, so the card grows out of the feed and
                // the feed emerges as it shrinks back. A modal also avoids the
                // one-frame blend a stack screen gets from animation 'none' on iOS.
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
