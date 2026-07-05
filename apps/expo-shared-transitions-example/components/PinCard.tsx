import { Image, StyleSheet } from 'react-native'

/**
 * A Pinterest-style pin: just the image, filling whatever box the shared element
 * gives it (`width`/`height` = `'100%'`) so it morphs cleanly.
 */
export function PinCard({ uri }: { uri: string }) {
  return <Image source={{ uri }} style={styles.image} resizeMode="cover" />
}

const styles = StyleSheet.create({
  image: {
    width: '100%',
    height: '100%',
  },
})
