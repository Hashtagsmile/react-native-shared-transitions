import { useEffect, useReducer } from 'react'

/** In-memory ring buffer of recent engine events, for the on-screen debug HUD. */
export const debugBuffer: string[] = []
const listeners = new Set<() => void>()
let seq = 0

export function pushDebug(message: string) {
  seq += 1
  debugBuffer.push(`${seq}. ${message}`)
  if (debugBuffer.length > 14) debugBuffer.shift()
  listeners.forEach((l) => l())
}

/** Development only: prints to the console and the on-screen HUD. The provider calls it, through
 * the controller's `log`, only when its `debug` prop is on. */
export function logEvent(message: string) {
  const g = globalThis as { __DEV__?: boolean }
  if (g.__DEV__ === undefined || g.__DEV__) {
    pushDebug(message)
    // eslint-disable-next-line no-console
    console.log(`[RNST] ${message}`)
  }
}

/** Format a rect compactly for logs. */
export function fmtRect(r: {
  x: number
  y: number
  width: number
  height: number
}): string {
  return `${Math.round(r.width)}×${Math.round(r.height)}@${Math.round(r.x)},${Math.round(r.y)}`
}

/** Subscribe a React component to buffer updates. */
export function useDebugLog(): string[] {
  const [, force] = useReducer((x: number) => x + 1, 0)
  useEffect(() => {
    listeners.add(force)
    return () => {
      listeners.delete(force)
    }
  }, [])
  return debugBuffer
}
