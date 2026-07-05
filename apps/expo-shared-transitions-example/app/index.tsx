import { View, Text, ScrollView, Dimensions, StyleSheet } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Link } from 'react-native-shared-transitions/expo-router'
import { PINS, imageUri } from '../data/pins'
import { PinCard } from '../components/PinCard'
import { StaggeredGrid } from '../components/StaggeredGrid'

const GAP = 12
const { width } = Dimensions.get('window')
const COL = (width - GAP * 3) / 2

export default function Feed() {
  const insets = useSafeAreaInsets()

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.title}>Discover</Text>
        <Text style={styles.subtitle}>Tap a pin — it grows into the detail. Swipe down to close.</Text>

        <StaggeredGrid
          items={PINS}
          gap={GAP}
          renderItem={(pin) => {
            const height = Math.round(COL * pin.ratio)
            return (
              <Link.Zoom
                href={`/pin/${pin.id}`}
                id={`pin-${pin.id}`}
                borderRadius={18}
                duration={360}
                style={[styles.card, { height, backgroundColor: pin.color }]}
              >
                <PinCard uri={imageUri(pin.seed, COL, height)} />
              </Link.Zoom>
            )
          }}
        />
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#fff',
  },
  content: {
    paddingHorizontal: GAP,
  },
  title: {
    fontSize: 34,
    fontWeight: '800',
    color: '#161616',
    marginBottom: 2,
  },
  subtitle: {
    fontSize: 14,
    color: '#8a8a8a',
    marginBottom: 16,
  },
  card: {
    width: '100%',
    borderRadius: 18,
    overflow: 'hidden',
  },
})
