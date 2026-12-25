import React from 'react'
import { AccessibilityInfo, Dimensions, Platform, StyleSheet } from 'react-native'
import { Host, Portal } from 'react-native-portalize'
import { FullWindowOverlay } from 'react-native-screens'
import Animated, {
  makeMutable,
  useAnimatedRef,
  withSpring,
  withTiming,
  runOnJS,
  runOnUI,
  type SharedValue,
} from 'react-native-reanimated'
import type { Rect, SharedElementHandle, SharedTransitionConfig } from './types'
import { OverlayHost } from './internal/OverlayHost'
import { DebugHud } from './internal/DebugHud'
import { logEvent, fmtRect } from './internal/debug'
import { MIN_SHARE_TO_FLY, shareOnScreen } from './internal/onScreen'
import { makeCollapse, type CollapseValues } from './internal/pageCollapse'

/**
 * `closed`: the reverse morph has landed and the clone is fading out over the
 * revealed card (see completeDismiss); the transition is removed when it ends.
 */
export type TransitionPhase = 'pending' | 'opening' | 'open' | 'dismissing' | 'closed'

/**
 * The hero under the finger during a swipe-to-dismiss (see internal/dragDismiss):
 * its offset and scale, the point grabbed, and how far the drag has got (0–1).
 */
export interface DragValues {
  x: SharedValue<number>
  y: SharedValue<number>
  scale: SharedValue<number>
  pivotX: SharedValue<number>
  pivotY: SharedValue<number>
  /** The point grabbed, in window coordinates: the rest of the page scales about it too. */
  grabX: SharedValue<number>
  grabY: SharedValue<number>
  amount: SharedValue<number>
  /**
   * Whether the rest of the page follows the drag (0–1). It is 0 from the
   * finger going down until the hero has been measured where it rests (see
   * prepareDismiss): a moved page would move the measurement with it.
   */
  follow: SharedValue<number>
}

const makeDrag = (): DragValues => ({
  x: makeMutable(0),
  y: makeMutable(0),
  scale: makeMutable(1),
  pivotX: makeMutable(0),
  pivotY: makeMutable(0),
  grabX: makeMutable(0),
  grabY: makeMutable(0),
  amount: makeMutable(0),
  follow: makeMutable(1),
})

/** One live transition. Rects/nodes are plain values; `progress`, `cloneOpacity` and `drag` animate. */
export interface Transition {
  key: number
  id: string
  config: SharedTransitionConfig
  source: SharedElementHandle
  target: SharedElementHandle | null
  sourceRect: Rect | null
  targetRect: Rect | null
  sourceNode: React.ReactNode
  targetNode: React.ReactNode | null
  radiusFrom: number
  radiusTo: number
  progress: SharedValue<number>
  cloneOpacity: SharedValue<number>
  drag: DragValues
  /**
   * 1 once a close has started from the open hero: the clone's cross-fade
   * then runs its closing curve (see crossfadeOpacities).
   */
  closing: SharedValue<number>
  /** The page shrinking into the card, for a close with the hero out of view. */
  collapse: CollapseValues
  phase: TransitionPhase
  /** The clone's own render of the card: just mounted, laid out, or drawn (see cloneLaidOut). */
  clone: 'new' | 'laidOut' | 'drawn'
  /** What the morph is held back for before it starts: the wait under way, or given up on. */
  waits: { ready?: 'waiting' | 'over'; clone?: 'waiting' | 'over' }
}

/** Internal controller shared through context. */
export interface SharedTransitionController {
  register: (handle: SharedElementHandle) => () => void
  hasPending: (id: string) => boolean
  begin: (id: string, config?: SharedTransitionConfig) => void
  claimTarget: (handle: SharedElementHandle) => void
  getProgress: (id: string) => SharedValue<number> | null
  /** The drag values of the latest transition for `id`, for its swipe-to-dismiss. */
  getDrag: (id: string) => DragValues | null
  /** The page-collapse values of the latest transition for `id` (see internal/pageCollapse). */
  getCollapse: (id: string) => CollapseValues | null
  /** A finger went down on the hero: measure it where it rests, before a drag moves it. */
  prepareDismiss: (id: string) => void
  beginDismiss: (id: string) => void
  cancelDismiss: (id: string) => void
  completeDismiss: (id: string) => void
  dismiss: (id: string, onClose?: () => void) => void
  isActive: (id: string) => boolean
  /** Phase of the latest transition for `id`, or null if there is none. */
  getPhase: (id: string) => TransitionPhase | null
  /** Logs an engine event, only when the provider's `debug` prop is on. */
  log: (message: string) => void
  /** An element's `enabled` or `ready` prop changed. */
  elementChanged: (handle: SharedElementHandle) => void
}

// The /expo-router entry is a separate bundle that includes its own copy of this
// module. To guarantee Link.Zoom's SharedElement and the app's Provider share ONE
// React context (not two), stash the context on globalThis so every bundled copy
// reuses the same object.
const CTX_GLOBAL = globalThis as unknown as {
  __rnstSharedTransitionContext__?: React.Context<SharedTransitionController | null>
}
export const SharedTransitionContext: React.Context<SharedTransitionController | null> =
  CTX_GLOBAL.__rnstSharedTransitionContext__ ??
  (CTX_GLOBAL.__rnstSharedTransitionContext__ =
    React.createContext<SharedTransitionController | null>(null))

const PENDING_TIMEOUT_MS = 800
// How long the clone cross-fades into the real element once a morph lands, at
// either end: any difference between the clone and the element blends instead
// of popping.
const HANDOFF_MS = 140
// The longest a morph waits for a destination that isn't `ready`.
const READY_TIMEOUT_MS = 250
// The clone draws a fresh copy of the card's content, and an image in it takes
// a few frames to decode and paint. The card stays visible until then: the
// morph waits CLONE_DRAW_FRAMES after the clone's first layout, but no longer
// than CLONE_DRAW_TIMEOUT_MS. The clone usually mounts as soon as the card is
// measured, well before the destination is, so the wait is normally over by
// the time the morph could start.
const CLONE_DRAW_FRAMES = 3
const CLONE_DRAW_TIMEOUT_MS = 100
// The rest of the page eases onto a dragged hero over this long, when the
// hero's measurement comes in after a quick flick has already moved it.
const FOLLOW_MS = 90

// Every swap between the clone and a real element happens on the UI thread, in
// one frame, so there is never a frame with neither on screen: separate writes
// from JS can land a frame or more apart.

/**
 * From the clone to an element, at the end of a morph: the element shows under
 * the clone, which still covers it, and the clone fades out over it, so any
 * difference between the two blends instead of popping. `then` runs (on JS)
 * when the fade ends.
 */
function handOff(
  elementHidden: SharedValue<number> | null,
  cloneOpacity: SharedValue<number>,
  then?: () => void
) {
  runOnUI(() => {
    'worklet'
    if (elementHidden) elementHidden.value = 0
    cloneOpacity.value = withTiming(0, { duration: HANDOFF_MS }, () => {
      'worklet'
      if (then) runOnJS(then)()
    })
  })()
}

/** From an element to the clone, at the start of a dismiss: the clone shows over it, and it hides. */
function takeOver(elementHidden: SharedValue<number> | null, cloneOpacity: SharedValue<number>) {
  runOnUI(() => {
    'worklet'
    cloneOpacity.value = 1
    if (elementHidden) elementHidden.value = 1
  })()
}

/**
 * Has the page shrink into the transition's card, which shows at once: there
 * is no clone to hand over from. The card's rect is measured from the
 * overlay's corner, the screen's corner for a provider at the root. Without a
 * rect there is nowhere to shrink to, and the page just fades out.
 */
function collapseInto(t: Transition) {
  const { collapse, sourceRect: card, radiusFrom } = t
  const cardHidden = t.source.hidden
  runOnUI(() => {
    'worklet'
    cardHidden.value = 0
    if (!card) return
    collapse.x.value = card.x
    collapse.y.value = card.y
    collapse.width.value = card.width
    collapse.height.value = card.height
    collapse.radius.value = radiusFrom
    collapse.on.value = 1
  })()
}

const isEnabled = (h: SharedElementHandle) => h.isEnabled?.() ?? true
const isReady = (h: SharedElementHandle) => h.isReady?.() ?? true
// Snappy, organic decel with no overshoot — reads like the native Pinterest zoom.
const MORPH_SPRING = {
  damping: 30,
  stiffness: 300,
  mass: 1,
  overshootClamping: true,
  restDisplacementThreshold: 0.01,
  restSpeedThreshold: 2,
} as const

export function SharedTransitionProvider({
  children,
  debug = false,
  dimColor,
  scrimColor = '#000',
}: {
  children: React.ReactNode
  /** Log engine events to the console and show them on screen (development only). Off by default. */
  debug?: boolean
  /** Backdrop color that dims in behind the morph (e.g. `'rgba(0,0,0,0.6)'`). Off if unset. */
  dimColor?: string
  /**
   * The backdrop behind the photo while a swipe holds it: the rest of the page
   * fades into it, and it lifts as the photo flies home. It reaches 85%
   * opacity; a color with its own alpha is lighter still. Default `'#000'`:
   * dark, as Pinterest's. `'#fff'` for a white one, `'transparent'` for none.
   */
  scrimColor?: string
}) {
  const [transitions, setTransitions] = React.useState<Transition[]>([])
  const transitionsRef = React.useRef<Transition[]>([])
  const elementsRef = React.useRef<Map<string, Set<SharedElementHandle>>>(new Map())
  const keyRef = React.useRef(0)
  const reduceMotionRef = React.useRef(false)
  // Engine events go to the console and the HUD only with `debug` on, so an
  // app using the library stays quiet. Read through a ref, so `log` stays
  // stable and every callback below can use it.
  const debugRef = React.useRef(debug)
  debugRef.current = debug
  const log = React.useCallback((message: string) => {
    if (debugRef.current) logEvent(message)
  }, [])
  // A marker at the overlay's top-left corner. Rects are measured relative to
  // it, so they're in the overlay's coordinates whatever `measure` takes as zero.
  const originRef = useAnimatedRef<Animated.View>()

  React.useEffect(() => {
    let mounted = true
    AccessibilityInfo.isReduceMotionEnabled?.().then((v) => {
      if (mounted) reduceMotionRef.current = v
    })
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (v) => {
      reduceMotionRef.current = v
    })
    return () => {
      mounted = false
      sub?.remove?.()
    }
  }, [])

  const sync = React.useCallback((next: Transition[]) => {
    transitionsRef.current = next
    setTransitions(next)
  }, [])

  const removeTransition = React.useCallback(
    (key: number) => {
      sync(transitionsRef.current.filter((t) => t.key !== key))
    },
    [sync]
  )

  const abort = React.useCallback(
    (key: number) => {
      const t = transitionsRef.current.find((x) => x.key === key)
      if (!t) return
      t.source.hidden.value = 0
      t.target && (t.target.hidden.value = 0)
      removeTransition(key)
      log(`↩ "${t.id}" reset — ended as PLAIN NAVIGATION`)
    },
    [removeTransition]
  )

  const register = React.useCallback(
    (handle: SharedElementHandle) => {
      const set = elementsRef.current.get(handle.id) ?? new Set()
      set.add(handle)
      elementsRef.current.set(handle.id, set)
      return () => {
        const s = elementsRef.current.get(handle.id)
        if (s) {
          s.delete(handle)
          if (s.size === 0) elementsRef.current.delete(handle.id)
        }
        // Self-heal: if this element was part of a live transition, don't leave
        // the source card stuck hidden. Reveal it and drop the entry. This covers
        // the destination unmounting on back-navigation without an explicit dismiss.
        // Skip transitions that are mid-dismiss or closing: the reverse morph and
        // the handoff after it finish them and reveal the card themselves. And the
        // card going while the detail is open (a list recycling its cell, or the
        // app scrolling it away) isn't the end: the dismiss finds it again.
        const related = transitionsRef.current.filter((t) => {
          if (t.phase === 'dismissing' || t.phase === 'closed') return false
          if (t.target === handle) return true
          return t.source === handle && t.phase !== 'open'
        })
        related.forEach((t) => {
          t.source.hidden.value = 0
          if (t.target) t.target.hidden.value = 0
          removeTransition(t.key)
        })
      }
    },
    [removeTransition]
  )

  const hasPending = React.useCallback(
    (id: string) =>
      transitionsRef.current.some((t) => t.id === id && t.phase === 'pending'),
    []
  )

  const isActive = React.useCallback(
    (id: string) => transitionsRef.current.some((t) => t.id === id),
    []
  )

  const getPhase = React.useCallback((id: string) => {
    const t = [...transitionsRef.current].reverse().find((x) => x.id === id)
    return t ? t.phase : null
  }, [])

  const onOpened = React.useCallback((key: number) => {
    const t = transitionsRef.current.find((x) => x.key === key)
    if (!t) return
    t.phase = 'open'
    // The backdrop fades out with the clone.
    handOff(t.target?.hidden ?? null, t.cloneOpacity)
    log(`✅ "${t.id}" MORPH COMPLETE — the transition WORKED.`)
  }, [])

  // Start the morph once BOTH endpoints are measured. Called after each async measure.
  const maybeStart = React.useCallback(
    (t: Transition) => {
      if (t.phase !== 'pending' || !t.sourceRect || !t.targetRect || !t.target) return
      // Whether the morph has waited `ms` for `what`; the first call starts the
      // clock, and the morph tries again when it runs out.
      const waitedOut = (what: 'ready' | 'clone', ms: number) => {
        if (t.waits[what] === 'over') return true
        if (!t.waits[what]) {
          t.waits[what] = 'waiting'
          log(`… "${t.id}" waiting for the ${what === 'ready' ? 'destination to be ready' : 'clone to draw'}`)
          setTimeout(() => {
            t.waits[what] = 'over'
            if (transitionsRef.current.includes(t)) maybeStart(t)
          }, ms)
        }
        return false
      }
      // Held back for a destination marked not `ready` (its image still
      // loading, say), and until the clone has drawn the card's content. Both
      // clocks start together, so the longest wait is the longer cap, not both.
      const ready = isReady(t.target) || waitedOut('ready', READY_TIMEOUT_MS)
      const drawn = t.clone === 'drawn' || waitedOut('clone', CLONE_DRAW_TIMEOUT_MS)
      if (!ready || !drawn) return
      t.phase = 'opening'
      // The destination's children as they are now, which may have changed
      // since it was measured.
      t.targetNode = t.target.getNode()
      log(
        `▶ morph "${t.id}" ANIMATING: ${fmtRect(t.sourceRect)} → ${fmtRect(t.targetRect)} ` +
          `(no animation after this = overlay occluded)`
      )
      sync([...transitionsRef.current])
      const progress = t.progress
      const cardHidden = t.source.hidden
      const key = t.key // capture primitives only — do NOT close over `t` in the worklet
      // One frame for the clone to re-render with both rects. Then, in a single
      // UI frame, the card hides under the clone (drawn exactly over it by now)
      // and the morph starts. Hiding it any earlier left its slot empty until
      // the clone's copy of its image had painted: a visible blink.
      requestAnimationFrame(() => {
        if (!transitionsRef.current.some((x) => x.key === key)) return
        runOnUI(() => {
          'worklet'
          cardHidden.value = 1
          progress.value = withSpring(1, MORPH_SPRING, (finished) => {
            'worklet'
            if (finished) runOnJS(onOpened)(key)
          })
        })()
      })
    },
    [sync, onOpened]
  )

  // The clone has laid out: it has drawn the card's content CLONE_DRAW_FRAMES
  // later, and a waiting morph can start.
  const cloneLaidOut = React.useCallback(
    (key: number) => {
      const t = transitionsRef.current.find((x) => x.key === key)
      if (!t || t.clone !== 'new') return
      t.clone = 'laidOut'
      let frames = CLONE_DRAW_FRAMES
      const tick = () => {
        if (--frames > 0) {
          requestAnimationFrame(tick)
          return
        }
        t.clone = 'drawn'
        if (transitionsRef.current.includes(t)) maybeStart(t)
      }
      requestAnimationFrame(tick)
    },
    [maybeStart]
  )

  const beginFromHandle = React.useCallback(
    (source: SharedElementHandle, override?: SharedTransitionConfig) => {
      if (reduceMotionRef.current) {
        log(`⚠️ "${source.id}" reduce-motion ON → PLAIN NAVIGATION (no morph)`)
        return
      }
      // One transition per source at a time. One that only has its closing
      // fade left (the card was tapped again within it) gives way.
      const existing = transitionsRef.current.find((t) => t.source === source)
      if (existing && existing.phase !== 'closed') {
        log(`⚠️ "${source.id}" already transitioning → skipped`)
        return
      }
      if (existing) removeTransition(existing.key)
      const config = { ...source.getConfig(), ...override }
      // Create the pending entry SYNCHRONOUSLY so the destination (which mounts
      // right after navigation) can always find it. Rects are filled in async.
      const t: Transition = {
        key: ++keyRef.current,
        id: source.id,
        config,
        source,
        target: null,
        sourceRect: null,
        targetRect: null,
        sourceNode: source.getNode(),
        targetNode: null,
        radiusFrom: source.getBorderRadius(),
        radiusTo: source.getBorderRadius(),
        progress: makeMutable(0),
        cloneOpacity: makeMutable(1),
        drag: makeDrag(),
        closing: makeMutable(0),
        collapse: makeCollapse(),
        phase: 'pending',
        clone: 'new',
        waits: {},
      }
      // The card stays visible until the morph starts (see maybeStart).
      sync([...transitionsRef.current, t])
      log(`… "${source.id}" pending created, measuring source…`)

      source.measure(originRef).then((rect) => {
        if (!rect) {
          log(`⚠️ "${source.id}" source measure = NULL → will fall back`)
          return // will be reaped by the pending timeout
        }
        t.sourceRect = rect
        log(`✓ source "${source.id}" measured ${fmtRect(rect)}`)
        sync([...transitionsRef.current])
        maybeStart(t)
      })

      setTimeout(() => {
        const cur = transitionsRef.current.find((x) => x.key === t.key)
        if (cur && cur.phase === 'pending') {
          if (!cur.target) {
            log(
              `⚠️ "${t.id}" NO destination mounted in ${PENDING_TIMEOUT_MS}ms → PLAIN NAVIGATION ` +
                `(check id match + route animation:"none")`
            )
          } else {
            log(`⚠️ "${t.id}" timed out before both rects ready → PLAIN NAVIGATION`)
          }
          abort(t.key)
        }
      }, PENDING_TIMEOUT_MS)
    },
    [sync, abort, maybeStart, removeTransition]
  )

  // The most recently registered enabled element with this id, but none of
  // `exclude`: the one on screen now.
  const latestEnabled = React.useCallback(
    (id: string, exclude: SharedElementHandle[] = []) => {
      const candidates = Array.from(elementsRef.current.get(id) ?? []).filter(
        (h) => isEnabled(h) && !exclude.includes(h)
      )
      return candidates[candidates.length - 1] ?? null
    },
    []
  )

  const begin = React.useCallback(
    (id: string, config?: SharedTransitionConfig) => {
      log(`begin("${id}") called`)
      const source = latestEnabled(id)
      if (!source) {
        log(`⚠️ begin("${id}") — NO enabled source registered → PLAIN NAVIGATION`)
        return
      }
      log(`✓ source "${id}" found`)
      beginFromHandle(source, config)
    },
    [beginFromHandle, latestEnabled]
  )

  const claimTarget = React.useCallback(
    (target: SharedElementHandle) => {
      // Of several elements sharing an id (a carousel's slides), only an enabled
      // one is the destination.
      if (!isEnabled(target)) return
      const t = transitionsRef.current.find(
        (x) => x.id === target.id && x.phase === 'pending' && x.source !== target
      )
      if (!t) {
        log(`⚠️ destination "${target.id}" mounted but NO pending transition to claim`)
        return
      }
      log(`✓ destination "${target.id}" claimed, measuring…`)
      target.hidden.value = 1
      t.target = target
      target.measure(originRef).then((rect) => {
        // Another element took over as the destination meanwhile.
        if (t.target !== target || !transitionsRef.current.includes(t)) return
        if (!rect) {
          log(`⚠️ destination "${target.id}" measure = NULL → PLAIN NAVIGATION`)
          abort(t.key)
          return
        }
        t.targetRect = rect
        t.targetNode = target.getNode()
        t.radiusTo = target.getBorderRadius()
        log(`✓ destination "${target.id}" measured ${fmtRect(rect)}`)
        sync([...transitionsRef.current])
        maybeStart(t)
      })
    },
    [sync, abort, maybeStart]
  )

  // Hands the destination over to `next`: a destination that changes while the
  // detail is open, such as a hero carousel's current slide. `next` takes on
  // the current one's hidden state (hidden while the clone stands in for it,
  // visible otherwise) and the old one shows again, so the swap never flickers.
  const switchTarget = React.useCallback(
    (t: Transition, next: SharedElementHandle) => {
      const prev = t.target
      next.hidden.value = prev ? prev.hidden.value : 0
      if (prev) prev.hidden.value = 0
      log(`↔ "${t.id}" destination handed over (${t.phase}, hidden=${next.hidden.value})`)
      t.target = next
      t.targetNode = next.getNode()
      t.radiusTo = next.getBorderRadius()
      // Not started yet: wait for the new destination's own rect.
      if (t.phase === 'pending') t.targetRect = null
      sync([...transitionsRef.current])
      next.measure(originRef).then((rect) => {
        if (!rect || t.target !== next || !transitionsRef.current.includes(t)) return
        t.targetRect = rect
        sync([...transitionsRef.current])
        maybeStart(t)
      })
    },
    [sync, maybeStart, originRef]
  )

  const elementChanged = React.useCallback(
    (handle: SharedElementHandle) => {
      transitionsRef.current
        .filter((t) => t.id === handle.id && t.source !== handle && t.phase !== 'closed')
        .forEach((t) => {
          if (isEnabled(handle)) {
            if (!t.target) claimTarget(handle)
            else if (t.target !== handle) switchTarget(t, handle)
            // Its `ready` may have turned true.
            else maybeStart(t)
          } else if (t.target === handle) {
            const next = latestEnabled(handle.id, [t.source, handle])
            if (next) switchTarget(t, next)
          }
        })
    },
    [claimTarget, switchTarget, maybeStart, latestEnabled]
  )

  const getProgress = React.useCallback((id: string) => {
    const t = [...transitionsRef.current].reverse().find((x) => x.id === id)
    return t ? t.progress : null
  }, [])

  const getDrag = React.useCallback((id: string) => {
    const t = [...transitionsRef.current].reverse().find((x) => x.id === id)
    return t ? t.drag : null
  }, [])

  const getCollapse = React.useCallback((id: string) => {
    const t = [...transitionsRef.current].reverse().find((x) => x.id === id)
    return t ? t.collapse : null
  }, [])

  // At the start of a dismiss, the clone must show the destination as it is
  // now, not as it was on open: the element enabled now (a carousel may have
  // moved on), with its current children, where it is now (a scrolled detail
  // has moved it). The card's own content may have changed too. Resolves once
  // the rects are fresh. A swipe has measured the destination already, when
  // the finger went down (`measureTarget` false): by now the page has moved.
  const refreshForDismiss = React.useCallback(
    (t: Transition, { measureTarget = true } = {}) => {
      // The card: the one the transition began from or, if that has gone (a
      // list recycled its cell), the one showing this id now. It stays hidden
      // until the clone lands on it.
      if (!elementsRef.current.get(t.id)?.has(t.source)) {
        const card = latestEnabled(t.id, t.target ? [t.target] : [])
        if (card) {
          card.hidden.value = 1
          t.source = card
        }
      }
      // The app may now bring the card into view (Pinterest scrolls its feed so
      // the card sits at the top); it is measured a frame later.
      const source = t.source
      source.onDismissStart?.()
      const target = t.target
      t.sourceNode = source.getNode()
      if (target) {
        t.targetNode = target.getNode()
        t.radiusTo = target.getBorderRadius()
      }
      sync([...transitionsRef.current])
      const card = new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          source.measure(originRef).then((rect) => {
            if (rect && t.source === source && transitionsRef.current.includes(t)) {
              t.sourceRect = rect
              sync([...transitionsRef.current])
            }
            resolve()
          })
        })
      })
      const hero = target && measureTarget
        ? target.measure(originRef).then((rect) => {
            if (!rect || t.target !== target || !transitionsRef.current.includes(t)) return
            t.targetRect = rect
            sync([...transitionsRef.current])
          })
        : Promise.resolve()
      return Promise.all([card, hero]).then(() => undefined)
    },
    [sync, originRef, latestEnabled]
  )

  // A finger is down on the hero, and may start a swipe. The rest of the page
  // moves with a dragged hero, and a moved page would move the hero's
  // measurement with it, so measure the hero now, where it rests, and let the
  // page follow only once that's done (the drag's `follow`, which the swipe
  // set to 0 as the finger went down). The measurement is normally in well
  // before the finger has moved far enough to start a swipe; after a quick
  // flick, the page eases onto the hero.
  const prepareDismiss = React.useCallback(
    (id: string) => {
      const t = [...transitionsRef.current].reverse().find((x) => x.id === id)
      if (!t) return
      const follow = t.drag.follow
      const release = () =>
        runOnUI(() => {
          'worklet'
          follow.value = withTiming(1, { duration: FOLLOW_MS })
        })()
      const target = t.target
      if (!target || (t.phase !== 'open' && t.phase !== 'opening')) {
        release()
        return
      }
      target.measure(originRef).then((rect) => {
        if (rect && t.target === target && transitionsRef.current.includes(t)) {
          t.targetRect = rect
          sync([...transitionsRef.current])
        }
        release()
      })
    },
    [sync, originRef]
  )

  const beginDismiss = React.useCallback(
    (id: string) => {
      const t = [...transitionsRef.current]
        .reverse()
        .find((x) => x.id === id && (x.phase === 'open' || x.phase === 'opening'))
      if (!t) return
      if (t.phase === 'open') t.closing.value = 1
      t.phase = 'dismissing'
      takeOver(t.target?.hidden ?? null, t.cloneOpacity)
      // The finger is already moving, so the clone shows at once. The hero was
      // measured as the finger went down (prepareDismiss); the card is
      // measured now.
      void refreshForDismiss(t, { measureTarget: false })
    },
    [refreshForDismiss]
  )

  const cancelDismiss = React.useCallback((id: string) => {
    const t = [...transitionsRef.current]
      .reverse()
      .find((x) => x.id === id && x.phase === 'dismissing')
    if (!t) return
    t.phase = 'open'
    // Back on the hero.
    handOff(t.target?.hidden ?? null, t.cloneOpacity)
  }, [])

  const completeDismiss = React.useCallback(
    (id: string) => {
      const t = [...transitionsRef.current]
        .reverse()
        .find((x) => x.id === id && x.phase === 'dismissing')
      if (!t) return
      // Hand off to the card, which the clone draws by now; the transition goes
      // when the clone has faded out over it.
      t.phase = 'closed'
      const key = t.key
      handOff(t.source.hidden, t.cloneOpacity, () => removeTransition(key))
    },
    [removeTransition]
  )

  const dismiss = React.useCallback(
    (id: string, onClose?: () => void) => {
      const t = [...transitionsRef.current]
        .reverse()
        .find((x) => x.id === id && (x.phase === 'open' || x.phase === 'opening'))
      if (!t) {
        onClose?.()
        return
      }
      // Claimed at once, so a second back press while the hero is re-measured
      // is swallowed (see useSharedElementDismiss) instead of starting another.
      const wasOpen = t.phase === 'open'
      // From the open hero, the cross-fade runs its closing curve; a close
      // that cuts the open short keeps the opening one, so it doesn't jump.
      if (wasOpen) t.closing.value = 1
      t.phase = 'dismissing'
      // The destination is presented see-through over the previous screen and its
      // background fades out with `progress` (useSharedElementDismiss's
      // backgroundStyle), so the previous screen emerges as the hero shrinks. Pop
      // only at the end, when the destination is invisible: popping first made
      // the navigator's own (zero-length) transition flash a blended frame.
      const finish = () => {
        completeDismiss(id)
        onClose?.()
      }
      const run = () => {
        if (!transitionsRef.current.includes(t)) return
        // A hero scrolled out of view has nowhere on screen to fly home from:
        // the clone would come in from beyond the screen's edge. The whole
        // page shrinks into the card instead (see internal/pageCollapse), and
        // the card shows at once, under it.
        const heroInView =
          !wasOpen ||
          !t.targetRect ||
          shareOnScreen(t.targetRect, Dimensions.get('window').height) >= MIN_SHARE_TO_FLY
        if (heroInView) takeOver(t.target?.hidden ?? null, t.cloneOpacity)
        else collapseInto(t)
        t.progress.value = withSpring(0, MORPH_SPRING, (finished) => {
          'worklet'
          if (finished) runOnJS(finish)()
        })
      }
      if (!wasOpen || !t.target) {
        run()
        return
      }
      // Start the clone from the destination as it is now (a scrolled detail
      // has moved the hero; a carousel may show another slide), two frames
      // later, so it has re-rendered with the fresh rect and content first.
      void refreshForDismiss(t).then(() =>
        requestAnimationFrame(() => requestAnimationFrame(run))
      )
    },
    [completeDismiss, refreshForDismiss]
  )

  const controller = React.useMemo<SharedTransitionController>(
    () => ({
      register,
      hasPending,
      begin,
      claimTarget,
      getProgress,
      getDrag,
      getCollapse,
      prepareDismiss,
      beginDismiss,
      cancelDismiss,
      completeDismiss,
      dismiss,
      isActive,
      getPhase,
      log,
      elementChanged,
    }),
    [
      register,
      hasPending,
      begin,
      claimTarget,
      getProgress,
      getDrag,
      getCollapse,
      prepareDismiss,
      beginDismiss,
      cancelDismiss,
      completeDismiss,
      dismiss,
      isActive,
      getPhase,
      log,
      elementChanged,
    ]
  )

  return (
    <SharedTransitionContext.Provider value={controller}>
      <Host>
        {children}
        <Portal>
          {/* The overlay's top-left corner, in the portal with the clones. */}
          <Animated.View
            ref={originRef}
            collapsable={false}
            pointerEvents="none"
            style={StyleSheet.absoluteFill}
          />
          {transitions.length === 0 ? null : Platform.OS === 'ios' ? (
            // On iOS the destination is a modal, which UIKit draws above the app's
            // root view (and this portal with it). FullWindowOverlay is a window
            // above everything, so the clone stays visible over the modal. Mounted
            // only while a transition is live.
            <FullWindowOverlay>
              <OverlayHost
                transitions={transitions}
                dimColor={dimColor}
                scrimColor={scrimColor}
                onCloneLayout={cloneLaidOut}
              />
            </FullWindowOverlay>
          ) : (
            <OverlayHost
                transitions={transitions}
                dimColor={dimColor}
                scrimColor={scrimColor}
                onCloneLayout={cloneLaidOut}
              />
          )}
          {debug ? <DebugHud /> : null}
        </Portal>
      </Host>
    </SharedTransitionContext.Provider>
  )
}

export function useSharedTransitionController(): SharedTransitionController | null {
  return React.useContext(SharedTransitionContext)
}
