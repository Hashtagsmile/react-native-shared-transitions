import React from 'react'
import { AccessibilityInfo, Platform, StyleSheet } from 'react-native'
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
import { canSnapshot, releaseSnapshot, snapshotView } from './internal/snapshot'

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

/**
 * A picture of an element, in the provider's `snapshot` mode, which the clone
 * draws instead of re-rendering the element's content.
 */
export interface Snapshot {
  /** The element pictured. */
  of: SharedElementHandle
  /** When the picture was asked for (ms). */
  askedAt: number
  /** The picture's temporary file, once it is taken. */
  uri: string | null
  /** Resolves with `uri`, or rejects if the element couldn't be pictured. */
  taken: Promise<string>
  /** The clone has drawn it. */
  drawn: boolean
  /** Resolves once the clone has drawn it, or it is given up on. */
  settled: Promise<void>
  settle: () => void
}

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
  phase: TransitionPhase
  /** The clone's own render of the card: just mounted, laid out, or drawn (see cloneLaidOut). */
  clone: 'new' | 'laidOut' | 'drawn'
  /** What the morph is held back for before it starts: the wait under way, or given up on. */
  waits: { ready?: 'waiting' | 'over'; clone?: 'waiting' | 'over' }
  /** The timers of the waits under way. */
  waitTimers: { ready?: ReturnType<typeof setTimeout>; clone?: ReturnType<typeof setTimeout> }
  /**
   * In snapshot mode, the card's picture, which the clone draws instead of the card's content,
   * there and back. Null without snapshot mode, or when the picture couldn't be taken in time.
   */
  sourceShot: Snapshot | null
  /**
   * In snapshot mode, pictures of the hero, oldest first, which the clone draws over the hero's
   * content on the way back. A newer one replaces the older ones once the clone has drawn it.
   */
  targetShots: Snapshot[]
  /** Pictures the clone no longer draws, whose files are deleted. */
  spentShots: string[]
  /** When `begin` was called (ms), for the debug log. */
  startedAt: number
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
  /**
   * A finger went down on an element. In snapshot mode a card is pictured now, ahead of the
   * `begin` the touch may lead to: by then, the JS thread is busy mounting the destination.
   */
  elementTouched: (handle: SharedElementHandle) => void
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
// In snapshot mode the clone draws a picture of the card instead, and knows
// when it has loaded: the morph waits SNAPSHOT_DRAW_FRAMES after that, for it
// to be on screen. The picture is taken when a finger goes down on the card,
// and used by a `begin` within PRESSED_SHOT_MS: taken at `begin`, it reaches
// the clone only once the JS thread has rendered the destination screen. If it
// isn't drawn SNAPSHOT_TIMEOUT_MS after the morph could start, the clone
// re-renders the card's content instead.
const SNAPSHOT_DRAW_FRAMES = 1
const SNAPSHOT_TIMEOUT_MS = 150
const PRESSED_SHOT_MS = 1000
// The back button waits at most this long for the hero's picture before the
// dismiss starts. A full-screen picture takes 30 to 75 ms on iOS; on Android,
// encoding it takes longer (about 330 ms on an emulator), and the dismiss
// starts from the hero's content, with the picture covering it once drawn.
const BACK_PICTURE_TIMEOUT_MS = 100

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

const isEnabled = (h: SharedElementHandle) => h.isEnabled?.() ?? true
const isReady = (h: SharedElementHandle) => h.isReady?.() ?? true

/** Runs `then` `frames` frames from now. */
function afterFrames(frames: number, then: () => void) {
  let left = frames
  const tick = () => {
    if (--left > 0) requestAnimationFrame(tick)
    else then()
  }
  requestAnimationFrame(tick)
}

/** Pictures `of`, now. */
function takePicture(of: SharedElementHandle): Snapshot {
  let settle = () => {}
  const settled = new Promise<void>((resolve) => {
    settle = resolve
  })
  const shot: Snapshot = {
    of,
    askedAt: Date.now(),
    uri: null,
    taken: snapshotView(of.getView?.()).then((uri) => (shot.uri = uri)),
    drawn: false,
    settled,
    settle,
  }
  // Whoever uses the picture handles a failure; one nobody uses is fine.
  shot.taken.catch(() => {})
  return shot
}

/** Deletes a picture no transition uses, once it is taken. */
const discardPicture = (shot: Snapshot) => shot.taken.then(releaseSnapshot, () => {})

/** For the debug log: how long since `begin` (negative: before it). */
const sinceBegin = (t: Transition, at = Date.now()) =>
  `(${at < t.startedAt ? '' : '+'}${at - t.startedAt} ms)`

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))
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
  snapshot = false,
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
  /**
   * Morph pictures of the card and the hero, taken with `react-native-view-shot`, instead of
   * re-rendering their content in the clone. Needs `react-native-view-shot` installed; without
   * it, the clone re-renders the content, as it does when this is off. Off by default.
   */
  snapshot?: boolean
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
  const snapshotRef = React.useRef(snapshot)
  snapshotRef.current = snapshot
  // Whether to picture elements now: `snapshot` is on and view-shot is there.
  const snapshotOn = React.useCallback(() => snapshotRef.current && canSnapshot(), [])
  React.useEffect(() => {
    if (snapshot && !canSnapshot()) warnNoViewShot()
  }, [snapshot])
  // Cards pictured as a finger went down on them (see elementTouched), for a
  // `begin` that follows to use.
  const pressedShots = React.useRef<Map<SharedElementHandle, Snapshot>>(new Map())
  // The card's picture from a touch on it, if any; it is the caller's now.
  const takePressedShot = React.useCallback((handle: SharedElementHandle) => {
    const shot = pressedShots.current.get(handle) ?? null
    pressedShots.current.delete(handle)
    return shot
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
      const t = transitionsRef.current.find((x) => x.key === key)
      if (t) {
        clearTimeout(t.waitTimers.ready)
        clearTimeout(t.waitTimers.clone)
        // The clone goes with it: delete every picture it drew.
        const uris = [t.sourceShot?.uri, ...t.targetShots.map((x) => x.uri), ...t.spentShots]
        uris.forEach((uri) => uri && releaseSnapshot(uri))
        t.spentShots = []
        t.sourceShot?.settle()
        t.targetShots.forEach((x) => x.settle())
      }
      sync(transitionsRef.current.filter((x) => x.key !== key))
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
          const waitingFor =
            what === 'ready'
              ? 'destination to be ready'
              : t.sourceShot
                ? 'card picture to draw'
                : 'clone to draw'
          log(`… "${t.id}" waiting for the ${waitingFor}`)
          t.waitTimers[what] = setTimeout(() => {
            t.waitTimers[what] = undefined
            if (!transitionsRef.current.includes(t)) return
            if (what === 'clone' && t.sourceShot && t.clone !== 'drawn') {
              // The picture is late: the clone re-renders the card's content
              // instead, and the morph waits for that.
              log(`⚠️ "${t.id}" card picture not drawn in ${ms} ms → re-rendering its content`)
              dropSourceShot(t)
            } else {
              t.waits[what] = 'over'
            }
            maybeStart(t)
          }, ms)
        }
        return false
      }
      // Held back for a destination marked not `ready` (its image still
      // loading, say), and until the clone has drawn the card (its picture, in
      // snapshot mode). Both clocks start together, so the longest wait is the
      // longer cap, not both.
      const ready = isReady(t.target) || waitedOut('ready', READY_TIMEOUT_MS)
      const drawn =
        t.clone === 'drawn' ||
        waitedOut('clone', t.sourceShot ? SNAPSHOT_TIMEOUT_MS : CLONE_DRAW_TIMEOUT_MS)
      if (!ready || !drawn) return
      clearTimeout(t.waitTimers.ready)
      clearTimeout(t.waitTimers.clone)
      t.phase = 'opening'
      // The destination's children as they are now, which may have changed
      // since it was measured.
      t.targetNode = t.target.getNode()
      log(
        `▶ morph "${t.id}" ANIMATING: ${fmtRect(t.sourceRect)} → ${fmtRect(t.targetRect)} ` +
          `${sinceBegin(t)} (no animation after this = overlay occluded)`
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

  // The clone has drawn the card's content CLONE_DRAW_FRAMES from now, and a
  // waiting morph can start.
  const countContentDrawn = React.useCallback(
    (t: Transition) => {
      afterFrames(CLONE_DRAW_FRAMES, () => {
        if (t.clone === 'drawn' || t.sourceShot) return
        t.clone = 'drawn'
        if (transitionsRef.current.includes(t)) maybeStart(t)
      })
    },
    [maybeStart]
  )

  // The clone has laid out. It draws the card's content from now, unless it
  // draws the card's picture, which reports drawing itself (pictureLoaded).
  const cloneLaidOut = React.useCallback(
    (key: number) => {
      const t = transitionsRef.current.find((x) => x.key === key)
      if (!t || t.clone !== 'new') return
      t.clone = 'laidOut'
      if (!t.sourceShot) countContentDrawn(t)
    },
    [countContentDrawn]
  )

  // Gives up on the card's picture: the clone re-renders the card's content,
  // there and back, and the morph waits for that to draw.
  const dropSourceShot = React.useCallback(
    (t: Transition) => {
      const shot = t.sourceShot
      if (!shot) return
      if (shot.uri) t.spentShots.push(shot.uri)
      shot.settle()
      t.sourceShot = null
      if (t.phase === 'pending' && t.clone !== 'new') {
        t.clone = 'laidOut'
        // A fresh wait for the content to draw.
        clearTimeout(t.waitTimers.clone)
        t.waitTimers.clone = undefined
        t.waits.clone = undefined
        countContentDrawn(t)
      }
      if (transitionsRef.current.includes(t)) sync([...transitionsRef.current])
    },
    [sync, countContentDrawn]
  )

  // The clone draws the card's picture once it is taken (see pictureLoaded);
  // if it can't be, the clone re-renders the card's content.
  const watchSourcePicture = React.useCallback(
    (t: Transition) => {
      const shot = t.sourceShot
      if (!shot) return
      shot.taken.then(
        (uri) => {
          if (t.sourceShot !== shot || !transitionsRef.current.includes(t)) {
            releaseSnapshot(uri)
            return
          }
          log(
            `📸 "${t.id}" card pictured in ${Date.now() - shot.askedAt} ms, ` +
              `asked for ${sinceBegin(t, shot.askedAt)}, ready ${sinceBegin(t)}`
          )
          sync([...transitionsRef.current])
        },
        (e: unknown) => {
          if (t.sourceShot !== shot) return
          log(`⚠️ "${t.id}" card couldn't be pictured (${errorText(e)}) → re-rendering its content`)
          dropSourceShot(t)
        }
      )
    },
    [sync, dropSourceShot]
  )

  // Takes `shot` out of the hero's pictures, and deletes it.
  const dropTargetShot = React.useCallback(
    (t: Transition, shot: Snapshot) => {
      if (!t.targetShots.includes(shot)) return
      t.targetShots = t.targetShots.filter((x) => x !== shot)
      if (shot.uri) t.spentShots.push(shot.uri)
      shot.settle()
      if (transitionsRef.current.includes(t)) sync([...transitionsRef.current])
    },
    [sync]
  )

  // Pictures the hero as it is now (it must be on screen), for the clone to
  // draw on the way back. Resolves once the clone has drawn the picture, or it
  // couldn't be taken, or after SNAPSHOT_TIMEOUT_MS. Until it is drawn, the
  // clone draws the hero's last picture, or its content.
  const takeTargetPicture = React.useCallback(
    (t: Transition, timeout = SNAPSHOT_TIMEOUT_MS): Promise<void> => {
      const target = t.target
      if (!target || !target.getView || !snapshotOn()) return Promise.resolve()
      const newest = t.targetShots[t.targetShots.length - 1]
      // Already being taken.
      if (newest && newest.of === target && !newest.uri) return newest.settled
      const shot = takePicture(target)
      t.targetShots = [...t.targetShots, shot]
      shot.taken.then(
        (uri) => {
          if (!t.targetShots.includes(shot) || !transitionsRef.current.includes(t)) {
            releaseSnapshot(uri)
            shot.settle()
            return
          }
          log(`📸 "${t.id}" hero pictured in ${Date.now() - shot.askedAt} ms`)
          sync([...transitionsRef.current])
        },
        (e: unknown) => {
          if (t.targetShots.includes(shot)) {
            log(`⚠️ "${t.id}" hero couldn't be pictured (${errorText(e)})`)
          }
          dropTargetShot(t, shot)
        }
      )
      setTimeout(shot.settle, timeout)
      return shot.settled
    },
    [sync, snapshotOn, dropTargetShot]
  )

  // The clone's picture `uri`, of the card (`source`) or the hero, if it is still one.
  const findShot = (t: Transition | undefined, which: 'source' | 'target', uri: string) => {
    if (!t) return null
    const shots = which === 'source' ? [t.sourceShot] : t.targetShots
    return shots.find((x) => x?.uri === uri) ?? null
  }

  // The clone's picture of the card (`source`) or the hero has loaded: it is
  // on screen SNAPSHOT_DRAW_FRAMES later.
  const pictureLoaded = React.useCallback(
    (key: number, which: 'source' | 'target', uri: string) => {
      const t = transitionsRef.current.find((x) => x.key === key)
      const shot = findShot(t, which, uri)
      if (!t || !shot || shot.drawn) return
      afterFrames(SNAPSHOT_DRAW_FRAMES, () => {
        if (findShot(t, which, uri) !== shot || shot.drawn) return
        shot.drawn = true
        shot.settle()
        log(`🖼 "${t.id}" ${which === 'source' ? 'card' : 'hero'} picture drawn ${sinceBegin(t)}`)
        if (which === 'source') {
          t.clone = 'drawn'
          if (transitionsRef.current.includes(t)) maybeStart(t)
          return
        }
        // It covers the hero's older pictures: they go.
        const older = t.targetShots.slice(0, t.targetShots.indexOf(shot))
        older.forEach((x) => {
          x.settle()
          if (x.uri) t.spentShots.push(x.uri)
        })
        t.targetShots = t.targetShots.filter((x) => !older.includes(x))
        t.spentShots.forEach(releaseSnapshot)
        t.spentShots = []
        if (older.length) sync([...transitionsRef.current])
      })
    },
    [maybeStart, sync]
  )

  // The clone's picture couldn't be shown: it re-renders the content instead.
  const pictureFailed = React.useCallback(
    (key: number, which: 'source' | 'target', uri: string) => {
      const t = transitionsRef.current.find((x) => x.key === key)
      const shot = findShot(t, which, uri)
      if (!t || !shot) return
      log(`⚠️ "${t.id}" ${which === 'source' ? 'card' : 'hero'} picture failed to load`)
      if (which === 'source') dropSourceShot(t)
      else dropTargetShot(t, shot)
    },
    [dropSourceShot, dropTargetShot]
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
      const pressed = takePressedShot(source)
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
        phase: 'pending',
        clone: 'new',
        waits: {},
        waitTimers: {},
        // In snapshot mode the clone draws a picture of the card: the one taken
        // as the finger went down on it, or one taken now.
        sourceShot: snapshotOn() && source.getView ? (pressed ?? takePicture(source)) : null,
        targetShots: [],
        spentShots: [],
        startedAt: Date.now(),
      }
      if (pressed && t.sourceShot !== pressed) void discardPicture(pressed)
      // The card stays visible until the morph starts (see maybeStart).
      sync([...transitionsRef.current, t])
      log(`… "${source.id}" pending created, measuring source…`)
      watchSourcePicture(t)

      source.measure(originRef).then((rect) => {
        if (!rect) {
          log(`⚠️ "${source.id}" source measure = NULL → will fall back`)
          return // will be reaped by the pending timeout
        }
        t.sourceRect = rect
        log(`✓ source "${source.id}" measured ${fmtRect(rect)} ${sinceBegin(t)}`)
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
    [sync, abort, maybeStart, removeTransition, snapshotOn, watchSourcePicture, takePressedShot]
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
        log(`✓ destination "${target.id}" measured ${fmtRect(rect)} ${sinceBegin(t)}`)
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
              log(`✓ card "${t.id}" measured for the way back ${fmtRect(rect)}`)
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
      // In snapshot mode, a picture of the hero for the clone to draw under
      // the finger and on the way home.
      if (t.phase === 'open') void takeTargetPicture(t)
      target.measure(originRef).then((rect) => {
        if (rect && t.target === target && transitionsRef.current.includes(t)) {
          t.targetRect = rect
          sync([...transitionsRef.current])
        }
        release()
      })
    },
    [sync, originRef, takeTargetPicture]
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
        takeOver(t.target?.hidden ?? null, t.cloneOpacity)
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
      // In snapshot mode, the hero is pictured before any of that: on iOS the
      // picture is drawn on the main thread, and taken while the card's list
      // scrolls (onDismissStart) it held the scroll up past the card's
      // measurement, and the clone flew to where the card had been.
      const refreshed = snapshotOn()
        ? takeTargetPicture(t, BACK_PICTURE_TIMEOUT_MS).then(() => refreshForDismiss(t))
        : refreshForDismiss(t)
      void refreshed.then(() => requestAnimationFrame(() => requestAnimationFrame(run)))
    },
    [completeDismiss, refreshForDismiss, takeTargetPicture, snapshotOn]
  )

  // A finger went down on a card: in snapshot mode, picture it now, for a
  // `begin` that follows. (A hero is pictured by prepareDismiss and dismiss.)
  const elementTouched = React.useCallback(
    (handle: SharedElementHandle) => {
      if (!snapshotOn() || !handle.getView) return
      const busy = transitionsRef.current.some(
        (t) => t.target === handle || (t.source === handle && t.phase !== 'closed')
      )
      if (busy) return
      const pressed = pressedShots.current
      const previous = pressed.get(handle)
      if (previous) void discardPicture(previous)
      const shot = takePicture(handle)
      pressed.set(handle, shot)
      setTimeout(() => {
        if (pressed.get(handle) !== shot) return
        pressed.delete(handle)
        void discardPicture(shot)
      }, PRESSED_SHOT_MS)
    },
    [snapshotOn]
  )

  const controller = React.useMemo<SharedTransitionController>(
    () => ({
      register,
      hasPending,
      begin,
      claimTarget,
      getProgress,
      getDrag,
      prepareDismiss,
      beginDismiss,
      cancelDismiss,
      completeDismiss,
      dismiss,
      isActive,
      getPhase,
      log,
      elementChanged,
      elementTouched,
    }),
    [
      register,
      hasPending,
      begin,
      claimTarget,
      getProgress,
      getDrag,
      prepareDismiss,
      beginDismiss,
      cancelDismiss,
      completeDismiss,
      dismiss,
      isActive,
      getPhase,
      log,
      elementChanged,
      elementTouched,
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
                onPictureLoad={pictureLoaded}
                onPictureError={pictureFailed}
              />
            </FullWindowOverlay>
          ) : (
            <OverlayHost
              transitions={transitions}
              dimColor={dimColor}
              scrimColor={scrimColor}
              onCloneLayout={cloneLaidOut}
              onPictureLoad={pictureLoaded}
              onPictureError={pictureFailed}
            />
          )}
          {debug ? <DebugHud /> : null}
        </Portal>
      </Host>
    </SharedTransitionContext.Provider>
  )
}

// `snapshot` is on but react-native-view-shot isn't installed. Warned once, in development.
let warnedNoViewShot = false
function warnNoViewShot() {
  if (!__DEV__ || warnedNoViewShot) return
  warnedNoViewShot = true
  // eslint-disable-next-line no-console
  console.warn(
    'react-native-shared-transitions: <SharedTransitionProvider snapshot> needs react-native-view-shot, which is not installed, so the clone re-renders the content instead.'
  )
}

export function useSharedTransitionController(): SharedTransitionController | null {
  return React.useContext(SharedTransitionContext)
}
