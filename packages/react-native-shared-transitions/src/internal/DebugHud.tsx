import React from 'react'
import { View, Text, StyleSheet } from 'react-native'
import { useDebugLog } from './debug'

/**
 * Fixed on-screen overlay that prints the last engine events. Enabled via
 * `<SharedTransitionProvider debug>`. Meant for development/screen-recording so
 * transition failures are visible without reading Metro logs.
 */
export function DebugHud() {
  const lines = useDebugLog()
  return (
    <View pointerEvents="none" style={styles.wrap}>
      <Text style={styles.title}>shared-transitions</Text>
      {lines.length === 0 ? (
        <Text style={styles.line}>…tap a pin…</Text>
      ) : (
        lines.slice(-8).map((l, i) => (
          <Text key={i} style={styles.line} numberOfLines={1}>
            {l}
          </Text>
        ))
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    top: 58,
    left: 8,
    right: 8,
    padding: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(0,0,0,0.82)',
  },
  title: {
    color: '#ffd166',
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 2,
  },
  line: {
    color: '#8dff8d',
    fontSize: 11,
    fontFamily: 'Courier',
  },
})
