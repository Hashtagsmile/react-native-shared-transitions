import type { Rect } from '../types'

interface Measurable {
  measureInWindow?: (
    callback: (x: number, y: number, width: number, height: number) => void
  ) => void
}

/**
 * Promise wrapper around `measureInWindow`. Resolves `null` if the node is gone
 * or returns nonsense (e.g. a collapsed/unmounted view) so callers degrade gracefully.
 */
export function measureInWindowAsync(node: Measurable | null): Promise<Rect | null> {
  return new Promise((resolve) => {
    if (!node || typeof node.measureInWindow !== 'function') {
      resolve(null)
      return
    }
    try {
      node.measureInWindow((x, y, width, height) => {
        const valid = [x, y, width, height].every(
          (v) => typeof v === 'number' && !Number.isNaN(v)
        )
        if (!valid || width <= 0 || height <= 0) {
          resolve(null)
        } else {
          resolve({ x, y, width, height })
        }
      })
    } catch {
      resolve(null)
    }
  })
}
