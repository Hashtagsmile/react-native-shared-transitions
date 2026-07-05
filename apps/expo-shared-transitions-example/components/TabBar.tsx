import { View, Pressable, StyleSheet } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

const TABS = [
  { key: 'home', icon: 'home' },
  { key: 'search', icon: 'search' },
  { key: 'create', icon: 'add' },
  { key: 'updates', icon: 'chatbubble-ellipses-outline' },
  { key: 'profile', icon: 'person-outline' },
] as const

/** Static Pinterest-style bottom tab bar (Home is active). */
export function TabBar() {
  const insets = useSafeAreaInsets()
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {TABS.map((t) => (
        <Pressable key={t.key} style={styles.tab}>
          <Ionicons
            name={t.icon}
            size={26}
            color={t.key === 'home' ? '#111' : '#9a9a9a'}
          />
        </Pressable>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 10,
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#e6e6e6',
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
