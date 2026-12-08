/**
 * Pictures of elements for the provider's `snapshot` mode, taken with
 * react-native-view-shot. It is an optional peer dependency: it is loaded the
 * first time a picture is wanted, and without it the clone re-renders the
 * elements' content instead.
 */

interface ViewShot {
  captureRef: (view: unknown, options?: Record<string, unknown>) => Promise<string>
  releaseCapture?: (uri: string) => void
}

// undefined: not loaded yet. null: not installed, or not usable.
let viewShot: ViewShot | null | undefined

function load(): ViewShot | null {
  if (viewShot !== undefined) return viewShot
  let mod: ViewShot | null = null
  try {
    // Metro bundles a `require` that is directly inside a `try` as optional:
    // an app without the package still builds, and the call throws here.
    mod = require('react-native-view-shot')
  } catch {
    // Not installed: the clone re-renders the content.
  }
  viewShot = typeof mod?.captureRef === 'function' ? mod : null
  return viewShot
}

/** Whether pictures can be taken: react-native-view-shot is installed. */
export function canSnapshot(): boolean {
  return load() !== null
}

/**
 * A picture of `view` (a mounted host component), as the URI of a temporary
 * file. PNG, so rounded corners and other see-through areas stay see-through:
 * a JPEG fills them with white on iOS and black on Android. Rejects when the
 * view can't be pictured (not laid out, zero size, unmounted).
 */
export function snapshotView(view: unknown): Promise<string> {
  const vs = load()
  if (!vs) return Promise.reject(new Error('react-native-view-shot is not installed'))
  if (!view) return Promise.reject(new Error('no view to picture'))
  try {
    return vs.captureRef(view, { format: 'png', result: 'tmpfile' })
  } catch (e) {
    return Promise.reject(e)
  }
}

/** Deletes a picture's temporary file. */
export function releaseSnapshot(uri: string) {
  try {
    load()?.releaseCapture?.(uri)
  } catch {
    // Already gone.
  }
}

/**
 * How far (pt) the card's picture spills past the clone on each side, so that
 * the card's rounded corners, which the picture shows, stay outside the
 * clone's. The picture's corners have the card's `radius`, scaled with the
 * picture by `scale`, while the clone's (`clipRadius`) shrink toward the
 * hero's: without it, the clone's corners would show the hero's layer through
 * the picture's see-through ones. Zero at the start of the morph, where the
 * two match. A spill of 0.29 × the difference in radius puts the corners level
 * along the diagonal; 0.35 leaves room for their anti-aliased edges.
 */
export function pictureBleed(radius: number, scale: number, clipRadius: number): number {
  'worklet'
  const excess = radius * scale - clipRadius
  return excess > 0 ? excess * 0.35 : 0
}

/** For tests: forget whether react-native-view-shot loaded. */
export function resetSnapshotModule() {
  viewShot = undefined
}
