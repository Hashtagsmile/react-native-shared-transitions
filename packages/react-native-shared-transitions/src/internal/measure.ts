import {
  measure as reaMeasure,
  runOnJS,
  runOnUI,
  type AnimatedRef,
} from 'react-native-reanimated'
import type { Rect } from '../types'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyAnimatedRef = AnimatedRef<any>

/**
 * Measure an element's window rect. Tries Reanimated's `measure()` on the UI
 * thread (Fabric-correct), and if that yields nothing — e.g. the worklet didn't
 * run, or the view isn't laid out yet — falls back to a JS-thread
 * `measureInWindow`. Retries a few frames for a just-mounted destination.
 * Resolves `null` only if every path fails (callers degrade to a plain nav).
 */
export function measureAsync(aref: AnyAnimatedRef, tries = 3): Promise<Rect | null> {
  return uiMeasure(aref)
    .then((rect) => rect ?? jsMeasure(aref))
    .then((rect) => {
      if (rect || tries <= 1) return rect
      return new Promise<Rect | null>((resolve) =>
        requestAnimationFrame(() => resolve(measureAsync(aref, tries - 1)))
      )
    })
}

/** Reanimated measure() on the UI thread. Self-resolves null if the worklet never runs. */
function uiMeasure(aref: AnyAnimatedRef): Promise<Rect | null> {
  return new Promise<Rect | null>((resolve) => {
    let settled = false
    const done = (rect: Rect | null) => {
      if (settled) return
      settled = true
      resolve(rect)
    }
    const run = () => {
      'worklet'
      const m = reaMeasure(aref)
      if (m && m.width > 0 && m.height > 0) {
        runOnJS(done)({ x: m.pageX, y: m.pageY, width: m.width, height: m.height })
      } else {
        runOnJS(done)(null)
      }
    }
    try {
      runOnUI(run)()
    } catch {
      done(null)
    }
    // If the worklet was never transformed / never fires, fall through to jsMeasure.
    setTimeout(() => done(null), 64)
  })
}

/** JS-thread fallback: measureInWindow on the underlying host component. */
function jsMeasure(aref: AnyAnimatedRef): Promise<Rect | null> {
  return new Promise<Rect | null>((resolve) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const anyRef = aref as any
    const node =
      anyRef?.current ?? (typeof anyRef === 'function' ? anyRef() : null)
    if (!node || typeof node.measureInWindow !== 'function') {
      resolve(null)
      return
    }
    try {
      node.measureInWindow((x: number, y: number, width: number, height: number) => {
        const ok =
          [x, y, width, height].every(
            (v) => typeof v === 'number' && !Number.isNaN(v)
          ) &&
          width > 0 &&
          height > 0
        resolve(ok ? { x, y, width, height } : null)
      })
    } catch {
      resolve(null)
    }
  })
}
