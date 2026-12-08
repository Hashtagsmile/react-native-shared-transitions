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
  type SharedValue,
} from 'react-native-reanimated'
import type { Rect, SharedElementHandle, SharedTransitionConfig } from './types'
import { OverlayHost } from './internal/OverlayHost'
import { DebugHud } from './internal/DebugHud'
import { logEvent, fmtRect } from './internal/debug'

export type TransitionPhase = 'pending' | 'opening' | 'open' | 'dismissing'

/** One live transition. Rects/nodes are plain values; only `progress`/`cloneOpacity` animate. */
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
  phase: TransitionPhase
}

/** Internal controller shared through context. */
export interface SharedTransitionController {
  register: (handle: SharedElementHandle) => () => void
  hasPending: (id: string) => boolean
  begin: (id: string, config?: SharedTransitionConfig) => void
  claimTarget: (handle: SharedElementHandle) => void
  getProgress: (id: string) => SharedValue<number> | null
  beginDismiss: (id: string) => void
  cancelDismiss: (id: string) => void
  completeDismiss: (id: string) => void
  dismiss: (id: string, onClose?: () => void) => void
  isActive: (id: string) => boolean
  /** Phase of the latest transition for `id`, or null if there is none. */
  getPhase: (id: string) => TransitionPhase | null
  /** Logs an engine event, only when the provider's `debug` prop is on. */
  log: (message: string) => void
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
}: {
  children: React.ReactNode
  /** Log engine events to the console and show them on screen (development only). Off by default. */
  debug?: boolean
  /** Backdrop color that dims in behind the morph (e.g. `'rgba(0,0,0,0.6)'`). Off if unset. */
  dimColor?: string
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
        // Skip transitions that are mid-dismiss: the reverse morph finishes them
        // and reveals the card itself.
        const related = transitionsRef.current.filter(
          (t) =>
            (t.source === handle || t.target === handle) && t.phase !== 'dismissing'
        )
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
    if (t.target) t.target.hidden.value = 0
    // Fade the clone + backdrop out (rather than snapping) so the dim eases away.
    t.cloneOpacity.value = withTiming(0, { duration: 140 })
    log(`✅ "${t.id}" MORPH COMPLETE — the transition WORKED.`)
  }, [])

  // Start the morph once BOTH endpoints are measured. Called after each async measure.
  const maybeStart = React.useCallback(
    (t: Transition) => {
      if (t.phase !== 'pending' || !t.sourceRect || !t.targetRect) return
      t.phase = 'opening'
      log(
        `▶ morph "${t.id}" ANIMATING: ${fmtRect(t.sourceRect)} → ${fmtRect(t.targetRect)} ` +
          `(no animation after this = overlay occluded)`
      )
      sync([...transitionsRef.current])
      const progress = t.progress
      const key = t.key // capture primitives only — do NOT close over `t` in the worklet
      const source = t.source
      // wait one frame so the OverlayHost renders the clone with both rects
      requestAnimationFrame(() => {
        // Hide the real card only now, as the clone (drawn exactly over it) starts
        // to move. Hiding it on tap left its slot empty until the clone rendered,
        // 70–110 ms later behind the destination's mount: a visible blink.
        if (transitionsRef.current.some((x) => x.key === key)) source.hidden.value = 1
        progress.value = withSpring(1, MORPH_SPRING, (finished) => {
          'worklet'
          if (finished) runOnJS(onOpened)(key)
        })
      })
    },
    [sync, onOpened]
  )

  const beginFromHandle = React.useCallback(
    (source: SharedElementHandle, override?: SharedTransitionConfig) => {
      if (reduceMotionRef.current) {
        log(`⚠️ "${source.id}" reduce-motion ON → PLAIN NAVIGATION (no morph)`)
        return
      }
      // one transition per source at a time
      if (transitionsRef.current.some((t) => t.source === source)) {
        log(`⚠️ "${source.id}" already transitioning → skipped`)
        return
      }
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
        phase: 'pending',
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
    [sync, abort, maybeStart]
  )

  const begin = React.useCallback(
    (id: string, config?: SharedTransitionConfig) => {
      log(`begin("${id}") called`)
      const set = elementsRef.current.get(id)
      if (!set || set.size === 0) {
        log(`⚠️ begin("${id}") — NO source registered → PLAIN NAVIGATION`)
        return
      }
      log(`✓ source "${id}" found (${set.size} registered)`)
      // the source currently on screen is the most recently registered handle
      const source = Array.from(set)[set.size - 1]
      beginFromHandle(source, config)
    },
    [beginFromHandle]
  )

  const claimTarget = React.useCallback(
    (target: SharedElementHandle) => {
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

  const getProgress = React.useCallback((id: string) => {
    const t = [...transitionsRef.current].reverse().find((x) => x.id === id)
    return t ? t.progress : null
  }, [])

  const beginDismiss = React.useCallback((id: string) => {
    const t = [...transitionsRef.current]
      .reverse()
      .find((x) => x.id === id && (x.phase === 'open' || x.phase === 'opening'))
    if (!t) return
    t.phase = 'dismissing'
    if (t.target) t.target.hidden.value = 1
    t.cloneOpacity.value = 1
  }, [])

  const cancelDismiss = React.useCallback((id: string) => {
    const t = [...transitionsRef.current]
      .reverse()
      .find((x) => x.id === id && x.phase === 'dismissing')
    if (!t) return
    t.phase = 'open'
    if (t.target) t.target.hidden.value = 0
    t.cloneOpacity.value = 0
  }, [])

  const completeDismiss = React.useCallback(
    (id: string) => {
      const t = [...transitionsRef.current]
        .reverse()
        .find((x) => x.id === id && x.phase === 'dismissing')
      if (!t) return
      t.source.hidden.value = 0
      removeTransition(t.key)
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
        if (t.target) t.target.hidden.value = 1
        t.cloneOpacity.value = 1
        t.progress.value = withSpring(0, MORPH_SPRING, (finished) => {
          'worklet'
          if (finished) runOnJS(finish)()
        })
      }
      const target = t.target
      if (!wasOpen || !target) {
        run()
        return
      }
      // The hero may have moved since it was measured: a detail read further
      // down and then closed has scrolled it up, partly or wholly off-screen.
      // Start the clone from where the hero is now, or it pops back to the top.
      target.measure(originRef).then((rect) => {
        const old = t.targetRect
        const moved =
          rect &&
          (!old ||
            Math.abs(rect.x - old.x) > 0.5 ||
            Math.abs(rect.y - old.y) > 0.5 ||
            Math.abs(rect.width - old.width) > 0.5 ||
            Math.abs(rect.height - old.height) > 0.5)
        if (!moved) {
          run()
          return
        }
        t.targetRect = rect
        sync([...transitionsRef.current])
        // Two frames: the clone re-renders at the new rect before it shows.
        requestAnimationFrame(() => requestAnimationFrame(run))
      })
    },
    [completeDismiss, sync, originRef]
  )

  const controller = React.useMemo<SharedTransitionController>(
    () => ({
      register,
      hasPending,
      begin,
      claimTarget,
      getProgress,
      beginDismiss,
      cancelDismiss,
      completeDismiss,
      dismiss,
      isActive,
      getPhase,
      log,
    }),
    [
      register,
      hasPending,
      begin,
      claimTarget,
      getProgress,
      beginDismiss,
      cancelDismiss,
      completeDismiss,
      dismiss,
      isActive,
      getPhase,
      log,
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
              <OverlayHost transitions={transitions} dimColor={dimColor} />
            </FullWindowOverlay>
          ) : (
            <OverlayHost transitions={transitions} dimColor={dimColor} />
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
