import { useRef } from 'react'
import { View, Text, ScrollView, Dimensions, StyleSheet, Pressable } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Link } from 'react-native-shared-transitions/expo-router'
import { PINS, imageUri } from '../data/pins'
import { PinCard } from '../components/PinCard'
import { StaggeredGrid } from '../components/StaggeredGrid'
import { TabBar } from '../components/TabBar'

const GAP = 8
const { width } = Dimensions.get('window')
const COL = (width - GAP * 3) / 2

export default function Feed() {
  const insets = useSafeAreaInsets()
  // Like Pinterest, closing a pin brings its card to the top of the feed, so the
  // hero always flies to the same place. Each card's offset in the feed, and the
  // furthest the feed can scroll, let `onDismissStart` scroll there at once.
  const scrollRef = useRef<ScrollView>(null)
  const cardTops = useRef<Record<string, number>>({})
  const maxScroll = useRef({ content: 0, viewport: 0 })
  const bringToTop = (pinId: string) => {
    const top = cardTops.current[pinId]
    if (top === undefined) return
    const { content, viewport } = maxScroll.current
    const y = Math.max(0, Math.min(top, content - viewport))
    scrollRef.current?.scrollTo({ y, animated: false })
  }

  return (
    <View style={styles.screen}>
      {/* Search header */}
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <View style={styles.searchPill}>
          <Ionicons name="search" size={18} color="#767676" />
          <Text style={styles.searchText}>Search for ideas</Text>
        </View>
        <Pressable style={styles.iconBtn}>
          <Ionicons name="options-outline" size={22} color="#111" />
        </Pressable>
      </View>

      <ScrollView
        ref={scrollRef}
        onLayout={(e) => (maxScroll.current.viewport = e.nativeEvent.layout.height)}
        onContentSizeChange={(_w, h) => (maxScroll.current.content = h)}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 84 }]}
        showsVerticalScrollIndicator={false}
      >
        <StaggeredGrid
          items={PINS}
          gap={GAP}
          renderItem={(pin) => {
            const height = Math.round(COL * pin.ratio)
            return (
              <View
                style={styles.cell}
                onLayout={(e) => (cardTops.current[pin.id] = e.nativeEvent.layout.y)}
              >
                <Link.Zoom
                  href={`/pin/${pin.id}`}
                  id={`pin-${pin.id}`}
                  borderRadius={16}
                  duration={360}
                  onDismissStart={() => bringToTop(pin.id)}
                  style={[styles.card, { height, backgroundColor: pin.color }]}
                >
                  <PinCard uri={imageUri(pin.seed, COL, height)} />
                </Link.Zoom>
                <Text style={styles.cellTitle} numberOfLines={1}>
                  {pin.title}
                </Text>
                <Text style={styles.cellAuthor} numberOfLines={1}>
                  {pin.author}
                </Text>
              </View>
            )
          }}
        />
      </ScrollView>

      <TabBar />
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: GAP + 4,
    paddingBottom: 10,
  },
  searchPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    borderRadius: 22,
    paddingHorizontal: 16,
    backgroundColor: '#efefef',
  },
  searchText: { color: '#767676', fontSize: 15, fontWeight: '500' },
  iconBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: GAP },
  cell: { marginBottom: 14 },
  card: {
    width: '100%',
    borderRadius: 16,
    overflow: 'hidden',
  },
  cellTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#222',
    marginTop: 6,
    marginHorizontal: 4,
  },
  cellAuthor: {
    fontSize: 12,
    color: '#9a9a9a',
    marginTop: 1,
    marginHorizontal: 4,
  },
})
