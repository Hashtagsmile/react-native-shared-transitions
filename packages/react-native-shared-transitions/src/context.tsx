import React from 'react'
import { AccessibilityInfo } from 'react-native'
import { Host, Portal } from 'react-native-portalize'
import {
  makeMutable,
  withTiming,
  Easing,
  runOnJS,
  type SharedValue,
} from 'react-native-reanimated'
import type { Rect, SharedElementHandle, SharedTransitionConfig } from './types'
import { OverlayHost } from './internal/OverlayHost'
import { DebugHud } from './internal/DebugHud'
import { pushDebug } from './internal/debug'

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
}

export const SharedTransitionContext =
  React.createContext<SharedTransitionController | null>(null)

const DEFAULT_DURATION = 320
const PENDING_TIMEOUT_MS = 800
const EASE = Easing.bezier(0.2, 0, 0, 1)

function devWarn(message: string) {
  const g = globalThis as { __DEV__?: boolean }
  if (g.__DEV__ === undefined || g.__DEV__) {
    pushDebug(message)
    // eslint-disable-next-line no-console
    console.warn(`[shared-transitions] ${message}`)
  }
}

export function SharedTransitionProvider({
  children,
  debug = false,
}: {
  children: React.ReactNode
  /** Show an on-screen overlay of engine events (dev only). */
  debug?: boolean
}) {
  const [transitions, setTransitions] = React.useState<Transition[]>([])
  const transitionsRef = React.useRef<Transition[]>([])
  const elementsRef = React.useRef<Map<string, Set<SharedElementHandle>>>(new Map())
  const keyRef = React.useRef(0)
  const reduceMotionRef = React.useRef(false)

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
    },
    [removeTransition]
  )

  const register = React.useCallback((handle: SharedElementHandle) => {
    const set = elementsRef.current.get(handle.id) ?? new Set()
    set.add(handle)
    elementsRef.current.set(handle.id, set)
    return () => {
      const s = elementsRef.current.get(handle.id)
      if (!s) return
      s.delete(handle)
      if (s.size === 0) elementsRef.current.delete(handle.id)
    }
  }, [])

  const hasPending = React.useCallback(
    (id: string) =>
      transitionsRef.current.some((t) => t.id === id && t.phase === 'pending'),
    []
  )

  const isActive = React.useCallback(
    (id: string) => transitionsRef.current.some((t) => t.id === id),
    []
  )

  const onOpened = React.useCallback((key: number) => {
    const t = transitionsRef.current.find((x) => x.key === key)
    if (!t) return
    t.phase = 'open'
    if (t.target) t.target.hidden.value = 0
    t.cloneOpacity.value = 0
  }, [])

  // Start the morph once BOTH endpoints are measured. Called after each async measure.
  const maybeStart = React.useCallback(
    (t: Transition) => {
      if (t.phase !== 'pending' || !t.sourceRect || !t.targetRect) return
      t.phase = 'opening'
      const s = t.sourceRect
      const d = t.targetRect
      devWarn(
        `morph "${t.id}" started: ${Math.round(s.width)}×${Math.round(s.height)}@${Math.round(s.x)},${Math.round(s.y)} → ` +
          `${Math.round(d.width)}×${Math.round(d.height)}@${Math.round(d.x)},${Math.round(d.y)}. ` +
          `If you see this but no animation, the overlay is being occluded by the pushed screen.`
      )
      sync([...transitionsRef.current])
      const duration = t.config.duration ?? DEFAULT_DURATION
      // wait one frame so the OverlayHost renders the clone with both rects
      requestAnimationFrame(() => {
        t.progress.value = withTiming(1, { duration, easing: EASE }, (finished) => {
          'worklet'
          if (finished) runOnJS(onOpened)(t.key)
        })
      })
    },
    [sync, onOpened]
  )

  const beginFromHandle = React.useCallback(
    (source: SharedElementHandle, override?: SharedTransitionConfig) => {
      if (reduceMotionRef.current) {
        devWarn(`reduce-motion is ON — skipping morph for "${source.id}".`)
        return
      }
      // one transition per source at a time
      if (transitionsRef.current.some((t) => t.source === source)) return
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
      source.hidden.value = 1
      sync([...transitionsRef.current, t])

      source.measure().then((rect) => {
        if (!rect) {
          devWarn(
            `could not measure source "${source.id}" — falling back to a plain navigation.`
          )
          return // will be reaped by the pending timeout
        }
        t.sourceRect = rect
        sync([...transitionsRef.current])
        maybeStart(t)
      })

      setTimeout(() => {
        const cur = transitionsRef.current.find((x) => x.key === t.key)
        if (cur && cur.phase === 'pending') {
          if (!cur.target) {
            devWarn(
              `no destination <SharedElement id="${t.id}"> was mounted within ${PENDING_TIMEOUT_MS}ms. ` +
                `Check the id matches on the detail screen, and that the route uses animation:"none".`
            )
          }
          abort(t.key)
        }
      }, PENDING_TIMEOUT_MS)
    },
    [sync, abort, maybeStart]
  )

  const begin = React.useCallback(
    (id: string, config?: SharedTransitionConfig) => {
      devWarn(`begin("${id}") called`)
      const set = elementsRef.current.get(id)
      if (!set || set.size === 0) {
        devWarn(
          `begin("${id}") ignored — no <SharedElement id="${id}"> is currently mounted to morph from.`
        )
        return
      }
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
      if (!t) return
      target.hidden.value = 1
      t.target = target
      target.measure().then((rect) => {
        if (!rect) {
          devWarn(`could not measure destination "${target.id}" — no morph.`)
          abort(t.key)
          return
        }
        t.targetRect = rect
        t.targetNode = target.getNode()
        t.radiusTo = target.getBorderRadius()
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
      beginDismiss(id)
      const duration = t.config.duration ?? DEFAULT_DURATION
      t.progress.value = withTiming(0, { duration, easing: EASE }, (finished) => {
        'worklet'
        if (finished) {
          runOnJS(completeDismiss)(id)
          if (onClose) runOnJS(onClose)()
        }
      })
    },
    [beginDismiss, completeDismiss]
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
    ]
  )

  return (
    <SharedTransitionContext.Provider value={controller}>
      <Host>
        {children}
        <Portal>
          <OverlayHost transitions={transitions} />
          {debug ? <DebugHud /> : null}
        </Portal>
      </Host>
    </SharedTransitionContext.Provider>
  )
}

export function useSharedTransitionController(): SharedTransitionController | null {
  return React.useContext(SharedTransitionContext)
}
