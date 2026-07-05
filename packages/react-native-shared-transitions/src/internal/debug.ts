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
