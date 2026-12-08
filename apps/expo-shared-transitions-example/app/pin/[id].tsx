import { useState } from 'react'
import { View, Text, Image, Pressable, Dimensions, ScrollView, StyleSheet } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Animated from 'react-native-reanimated'
import { GestureDetector } from 'react-native-gesture-handler'
import { SharedElement, useSharedTransition } from 'react-native-shared-transitions'
import { Link, useSharedElementDismiss } from 'react-native-shared-transitions/expo-router'
import { getPin, relatedTo, imageUri, avatarUri, formatSaves } from '../../data/pins'

const GAP = 8
const { width, height: screenH } = Dimensions.get('window')
const HERO_MAX = Math.round(screenH * 0.72)
const COL = (width - GAP * 3) / 2

export default function PinDetail() {
  const params = useLocalSearchParams<{ id: string }>()
  const id = String(params.id)
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const pin = getPin(id)
  const sharedId = `pin-${id}`

  // From /expo-router: closes with router.back(), and Android's back button
  // plays the reverse morph too.
  const { gesture, scrollGesture, scrollHandler, scrollEnabled, contentStyle, backgroundStyle } =
    useSharedElementDismiss(sharedId)
  const { dismiss } = useSharedTransition()
  const related = relatedTo(id)
  const close = () => dismiss(sharedId, () => router.back())
  // A hero carousel: the pin's photo, then two more. Every slide is a shared
  // element with the pin's id, and only the one on screen is enabled, so a
  // dismiss shrinks the photo you're looking at back into the card.
  const [active, setActive] = useState(0)

  if (!pin) return null

  // Match the hero's aspect ratio to the source card (1 : pin.ratio) so the image
  // scales UNIFORMLY during the morph instead of re-cropping (which reads as a shift).
  const heroH = Math.min(Math.round(width * pin.ratio), HERO_MAX)
  // The extra photos use the same URLs as their "More like this" cards below,
  // so they come from the image cache.
  const photos = [
    imageUri(pin.seed, width, heroH),
    ...related.slice(0, 2).map((p) => imageUri(p.seed, COL, Math.round(COL * p.ratio))),
  ]

  return (
    <View style={styles.screen}>
      {/* The screen's own background: the route is presented see-through, and
          this fades in with the morph and out on dismiss, so the card grows out
          of the feed and the feed emerges as it shrinks back. */}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.bg, backgroundStyle]} />
      <Animated.View style={[styles.fill, contentStyle]}>
        {/* scrollGesture + scrollHandler: a downward drag on the hero dismisses
            at the top and scrolls otherwise, instead of racing the scroll view.
            scrollEnabled holds the page still while the hero is dragged. */}
        <GestureDetector gesture={scrollGesture}>
          <Animated.ScrollView
            onScroll={scrollHandler}
            scrollEventThrottle={16}
            scrollEnabled={scrollEnabled}
            showsVerticalScrollIndicator={false}
            bounces={false}
            contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
          >
            {/* Hero — the shared element + swipe-to-dismiss */}
            <GestureDetector gesture={gesture}>
              <View style={[styles.heroWrap, { height: heroH }]}>
                <ScrollView
                  horizontal
                  pagingEnabled
                  scrollEnabled={scrollEnabled}
                  showsHorizontalScrollIndicator={false}
                  onMomentumScrollEnd={(e) =>
                    setActive(Math.round(e.nativeEvent.contentOffset.x / width))
                  }
                >
                  {photos.map((uri, i) => (
                    <SharedElement
                      key={uri}
                      id={sharedId}
                      enabled={i === active}
                      borderRadius={0}
                      style={[styles.heroShared, { height: heroH }]}
                    >
                      <Image
                        source={{ uri }}
                        style={styles.fill}
                        resizeMode="cover"
                      />
                    </SharedElement>
                  ))}
                </ScrollView>
                <View pointerEvents="none" style={styles.dots}>
                  {photos.map((uri, i) => (
                    <View key={uri} style={[styles.dot, i === active && styles.dotActive]} />
                  ))}
                </View>
              </View>
            </GestureDetector>

            <View style={styles.body}>
              {/* Action bar */}
              <View style={styles.actions}>
                <View style={styles.actionsLeft}>
                  <Ionicons name="heart-outline" size={26} color="#111" />
                  <Ionicons name="chatbubble-outline" size={24} color="#111" />
                  <Ionicons name="share-social-outline" size={24} color="#111" />
                </View>
                <Pressable style={styles.saveBtn}>
                  <Text style={styles.saveTxt}>Save</Text>
                </Pressable>
              </View>

              <Text style={styles.title}>{pin.title}</Text>
              <Text style={styles.desc}>{pin.description}</Text>

              {/* Author */}
              <View style={styles.authorRow}>
                <Image source={{ uri: avatarUri(pin.avatar) }} style={styles.avatar} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.authorName}>{pin.author}</Text>
                  <Text style={styles.authorSub}>{formatSaves(pin.saves)} saves</Text>
                </View>
                <Pressable style={styles.follow}>
                  <Text style={styles.followTxt}>Follow</Text>
                </Pressable>
              </View>

              <Text style={styles.section}>More like this</Text>
              <StaggeredRelated related={related} />
            </View>
          </Animated.ScrollView>
        </GestureDetector>
      </Animated.View>

      {/* Fixed top chrome — stays put while the content scrolls; fades with the
          page so it doesn't float over the feed at the start or end. */}
      <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, contentStyle]}>
        <Pressable style={[styles.topBtn, { left: 12, top: insets.top + 8 }]} onPress={close} hitSlop={10}>
          <Ionicons name="chevron-back" size={24} color="#111" />
        </Pressable>
        <Pressable style={[styles.topBtn, { right: 12, top: insets.top + 8 }]} hitSlop={10}>
          <Ionicons name="ellipsis-horizontal" size={22} color="#111" />
        </Pressable>
      </Animated.View>
    </View>
  )
}

function StaggeredRelated({ related }: { related: ReturnType<typeof relatedTo> }) {
  const columns: (typeof related)[] = [[], []]
  related.forEach((p, i) => columns[i % 2].push(p))
  return (
    <View style={styles.grid}>
      {columns.map((col, ci) => (
        <View key={ci} style={styles.gridCol}>
          {col.map((rp) => {
            const h = Math.round(COL * rp.ratio)
            return (
              <Link.Zoom
                key={rp.id}
                href={`/pin/${rp.id}`}
                id={`pin-${rp.id}`}
                borderRadius={16}
                duration={340}
                style={[styles.relCard, { height: h, backgroundColor: rp.color }]}
              >
                <Image
                  source={{ uri: imageUri(rp.seed, COL, h) }}
                  style={styles.fill}
                  resizeMode="cover"
                />
              </Link.Zoom>
            )
          })}
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  // Transparent: the route is presented see-through and `bg` is the background.
  screen: { flex: 1, backgroundColor: 'transparent' },
  bg: { backgroundColor: '#fff' },
  fill: { flex: 1, width: '100%', height: '100%' },
  // No placeholder color: it would fade in as a grey box around the growing card.
  heroWrap: { width },
  heroShared: { width, overflow: 'hidden' },
  dots: {
    position: 'absolute',
    bottom: 12,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.5)' },
  dotActive: { backgroundColor: '#fff' },
  body: { paddingHorizontal: 16, paddingTop: 14 },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  actionsLeft: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  saveBtn: {
    backgroundColor: '#e60023',
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 22,
  },
  saveTxt: { color: '#fff', fontWeight: '700', fontSize: 15 },
  title: { fontSize: 26, fontWeight: '800', color: '#111', marginBottom: 6 },
  desc: { fontSize: 15, lineHeight: 21, color: '#555', marginBottom: 18 },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 26 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#eee' },
  authorName: { fontSize: 15, fontWeight: '700', color: '#111' },
  authorSub: { fontSize: 13, color: '#9a9a9a', marginTop: 1 },
  follow: {
    backgroundColor: '#efefef',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 20,
  },
  followTxt: { fontWeight: '700', fontSize: 14, color: '#111' },
  section: { fontSize: 17, fontWeight: '800', color: '#111', marginBottom: 12, textAlign: 'center' },
  grid: { flexDirection: 'row', gap: GAP },
  gridCol: { flex: 1, gap: GAP },
  relCard: { width: '100%', borderRadius: 16, overflow: 'hidden', marginBottom: GAP },
  topBtn: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
})
