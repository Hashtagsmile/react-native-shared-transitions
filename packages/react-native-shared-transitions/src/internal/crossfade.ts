/**
 * The point in the morph's progress where the clone's target layer has fully
 * faded in and its source layer starts fading out.
 */
export const CROSSFADE_SPLIT = 0.5

/**
 * Opacities of the clone's two layers at morph progress `p` (0 = the card,
 * 1 = the hero). The target layer, drawn on top, fades in over the first half;
 * the source layer fades out over the second half, only once the target covers
 * it. Together they always cover the box (coverage `target + source × (1 −
 * target)` stays 1), so the morph never dips to see-through, and by the end
 * only the target is left: a source framed differently from the target, or
 * showing through a target's transparent areas, is gone. Run backwards for the
 * reverse morph.
 */
export function crossfadeOpacities(p: number): { source: number; target: number } {
  'worklet'
  const target = Math.min(1, Math.max(0, p / CROSSFADE_SPLIT))
  const source = Math.min(1, Math.max(0, (1 - p) / (1 - CROSSFADE_SPLIT)))
  return { source, target }
}
