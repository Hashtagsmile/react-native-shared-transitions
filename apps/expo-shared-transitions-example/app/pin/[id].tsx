import { View, Text, Image, Pressable, Dimensions, StyleSheet } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Animated from 'react-native-reanimated'
import { GestureDetector } from 'react-native-gesture-handler'
import {
  SharedElement,
  useSharedElementDismiss,
  useSharedTransition,
} from 'react-native-shared-transitions'
import { Link } from 'react-native-shared-transitions/expo-router'
import { getPin, relatedTo, imageUri } from '../../data/pins'

const GAP = 12
const { width, height } = Dimensions.get('window')
const HERO_H = Math.round(height * 0.42)
const COL = (width - GAP * 3) / 2
const REL_H = Math.round(COL * 1.15)

export default function PinDetail() {
  const params = useLocalSearchParams<{ id: string }>()
  const id = String(params.id)
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const pin = getPin(id)
  const sharedId = `pin-${id}`

  const { gesture, contentStyle } = useSharedElementDismiss(sharedId, {
    onClose: () => router.back(),
  })
  const { dismiss } = useSharedTransition()
  const related = relatedTo(id)

  if (!pin) return null

  return (
    <Animated.View style={[styles.screen, contentStyle]}>
      <GestureDetector gesture={gesture}>
        <View style={styles.heroWrap}>
          <SharedElement id={sharedId} borderRadius={0} style={styles.hero}>
            <Image
              source={{ uri: imageUri(pin.seed, width, HERO_H) }}
              style={styles.fill}
              resizeMode="cover"
            />
          </SharedElement>

          <Pressable
            style={[styles.close, { top: insets.top + 10 }]}
            hitSlop={12}
            onPress={() => dismiss(sharedId, () => router.back())}
          >
            <Text style={styles.closeText}>✕</Text>
          </Pressable>

          <View style={styles.heroMeta}>
            <Text style={styles.title}>{pin.title}</Text>
            <Text style={styles.author}>{pin.author}</Text>
          </View>
        </View>
      </GestureDetector>

      <View style={styles.body}>
        <Text style={styles.section}>More like this</Text>
        <View style={styles.grid}>
          {related.map((rp) => (
            <Link.Zoom
              key={rp.id}
              href={`/pin/${rp.id}`}
              id={`pin-${rp.id}`}
              borderRadius={14}
              duration={340}
              style={[styles.relCard, { backgroundColor: rp.color }]}
            >
              <Image
                source={{ uri: imageUri(rp.seed, COL, REL_H) }}
                style={styles.fill}
                resizeMode="cover"
              />
            </Link.Zoom>
          ))}
        </View>
      </View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#fff',
  },
  heroWrap: {
    width,
    height: HERO_H,
  },
  hero: {
    width,
    height: HERO_H,
    overflow: 'hidden',
  },
  fill: {
    width: '100%',
    height: '100%',
  },
  close: {
    position: 'absolute',
    left: 16,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 18,
  },
  heroMeta: {
    position: 'absolute',
    left: 16,
    bottom: 16,
    right: 16,
  },
  title: {
    color: '#fff',
    fontSize: 24,
    fontWeight: '800',
    textShadowColor: 'rgba(0,0,0,0.4)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  author: {
    color: '#f0f0f0',
    fontSize: 14,
    marginTop: 2,
    textShadowColor: 'rgba(0,0,0,0.4)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  body: {
    flex: 1,
    paddingHorizontal: GAP,
    paddingTop: 18,
  },
  section: {
    fontSize: 18,
    fontWeight: '700',
    color: '#161616',
    marginBottom: 12,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  relCard: {
    width: COL,
    height: REL_H,
    borderRadius: 14,
    overflow: 'hidden',
    marginBottom: GAP,
  },
})
