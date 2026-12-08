import {
  measure as reaMeasure,
  runOnJS,
  runOnUI,
  type AnimatedRef,
} from 'react-native-reanimated'
import type { Rect } from '../types'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyAnimatedRef = AnimatedRef<any>

/**
 * Measure an element's rect relative to `origin`'s top-left corner (in window
 * coordinates without one). Tries Reanimated's `measure()` on the UI thread
 * (Fabric-correct), and if that yields nothing — e.g. the worklet didn't run,
 * or the view isn't laid out yet — falls back to a JS-thread `measureInWindow`.
 * Retries a few frames for a just-mounted destination. Resolves `null` only if
 * every path fails (callers degrade to a plain nav).
 *
 * The element and `origin` are always measured together, with the same method:
 * the methods disagree on where zero is. On Android with edge-to-edge,
 * `measure()` puts it a status bar's height below the top of the screen, and
 * `measureInWindow` elsewhere again, while the overlay the clones are drawn in
 * starts at the top. Taking both from one method cancels whatever offset it has.
 */
export function measureAsync(
  aref: AnyAnimatedRef,
  origin: AnyAnimatedRef | null = null,
  tries = 3
): Promise<Rect | null> {
  return uiMeasure(aref, origin)
    .then((rect) => rect ?? jsMeasure(aref, origin))
    .then((rect) => {
      if (rect || tries <= 1) return rect
      return new Promise<Rect | null>((resolve) =>
        requestAnimationFrame(() => resolve(measureAsync(aref, origin, tries - 1)))
      )
    })
}

/** Reanimated measure() on the UI thread. Self-resolves null if the worklet never runs. */
function uiMeasure(aref: AnyAnimatedRef, origin: AnyAnimatedRef | null): Promise<Rect | null> {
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
      if (!m || m.width <= 0 || m.height <= 0) {
        runOnJS(done)(null)
        return
      }
      let ox = 0
      let oy = 0
      if (origin) {
        const o = reaMeasure(origin)
        if (!o) {
          runOnJS(done)(null)
          return
        }
        ox = o.pageX
        oy = o.pageY
      }
      runOnJS(done)({ x: m.pageX - ox, y: m.pageY - oy, width: m.width, height: m.height })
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

/** JS-thread fallback: measureInWindow on the underlying host components. */
function jsMeasure(aref: AnyAnimatedRef, origin: AnyAnimatedRef | null): Promise<Rect | null> {
  return Promise.all([windowRect(aref), origin ? windowRect(origin) : null]).then(
    ([rect, o]) => {
      if (!rect || (origin && !o)) return null
      return o ? { ...rect, x: rect.x - o.x, y: rect.y - o.y } : rect
    }
  )
}

function windowRect(aref: AnyAnimatedRef): Promise<Rect | null> {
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
