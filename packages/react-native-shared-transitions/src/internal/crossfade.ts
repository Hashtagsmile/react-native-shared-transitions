/**
 * The morph's progress from which the target layer covers the clone alone,
 * and the source layer under it fades out.
 */
export const CROSSFADE_END = 0.95

/**
 * Opacities of the clone's two layers at morph progress `p` (0 = the card,
 * 1 = the hero). The target layer, drawn on top, fades in over the source,
 * which stays whole until the target covers it (from CROSSFADE_END) and only
 * then fades out. Together they always cover the box (coverage `target +
 * source × (1 − target)` is 1), so the morph never dips to see-through, and at
 * the ends only one layer is left: the card at 0, the hero at 1, so a source
 * framed differently from the target, or showing through a target's
 * transparent areas, is gone.
 *
 * The change of look is eased, so it is spread over the visible part of the
 * morph instead of snapping at its start. The springs move `progress` fast at
 * first and slowly as they settle, so the change goes in the slow end of the
 * move, which differs by direction:
 *
 * - Opening (0 → 1, MORPH_SPRING): target = (p / 0.95)³. p reaches 0.23 at
 *   50 ms, 0.56 at 100 ms, 0.80 at 150 ms, 0.92 at 200 ms, 0.98 at 250 ms, so
 *   the target is 0.01, 0.21, 0.59, 0.92 and 1 then: the hero's look comes in
 *   as the clone grows into place.
 * - Closing (`closing`, 1 → 0): target = 1 − (1 − p / 0.95)³, the mirror
 *   image. A back press (MORPH_SPRING) takes p to 0.44 at 100 ms, 0.20 at
 *   150 ms, 0.08 at 200 ms, 0.02 at 250 ms: target 0.84, 0.52, 0.22, 0.06. A
 *   swipe let go (FLY_SPRING) takes it to 0.27 at 100 ms, 0.10 at 133 ms and
 *   0.05 at 150 ms: target 0.64, 0.29, 0.14. The card's look comes in as the
 *   clone lands. The opening curve run backwards would change it all between
 *   about 20 and 80 ms into a swipe let go, while the clone is still large.
 *
 * At p = 1 both curves are at the hero alone, so a close that starts there
 * switches curves without a jump; one that starts while the open is still
 * under way keeps the opening curve.
 */
export function crossfadeOpacities(
  p: number,
  closing = false
): { source: number; target: number } {
  'worklet'
  const q = Math.min(1, Math.max(0, p / CROSSFADE_END))
  const target = closing ? 1 - (1 - q) ** 3 : q ** 3
  const source = Math.min(1, Math.max(0, (1 - p) / (1 - CROSSFADE_END)))
  return { source, target }
}
