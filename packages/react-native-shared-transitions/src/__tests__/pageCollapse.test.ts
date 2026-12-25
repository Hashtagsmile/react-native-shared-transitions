import {
  COLLAPSE_FADE_UNTIL,
  collapseOpacity,
  collapseRadius,
  collapseScale,
  collapseTransform,
} from '../internal/pageCollapse'

const W = 400
const H = 800
const card = { x: 20, y: 500, width: 100, height: 150 }

// Where a full-screen layer's corners end up under the transform: scaled about
// its centre, then moved.
function place(p: number) {
  const [tx, ty, s] = collapseTransform(card, W, H, p) as [
    { translateX: number },
    { translateY: number },
    { scale: number },
  ]
  const width = W * s.scale
  const height = H * s.scale
  const cx = W / 2 + tx.translateX
  const cy = H / 2 + ty.translateY
  return { x: cx - width / 2, y: cy - height / 2, width, height, cx, cy }
}

describe('the page shrinking into the card', () => {
  it('is in place, whole and square, at the open page', () => {
    expect(place(1)).toMatchObject({ x: 0, y: 0, width: W, height: H })
    expect(collapseOpacity(1)).toBe(1)
    expect(collapseRadius(16, collapseScale(card.width, W, 1), 1)).toBe(0)
  })

  it("lands at the card's width, centred on the card, faded out", () => {
    const end = place(0)
    expect(end.width).toBeCloseTo(card.width)
    expect(end.x).toBeCloseTo(card.x)
    expect(end.cx).toBeCloseTo(card.x + card.width / 2)
    expect(end.cy).toBeCloseTo(card.y + card.height / 2)
    expect(collapseOpacity(0)).toBe(0)
  })

  it('is not distorted on the way', () => {
    for (const p of [0, 0.25, 0.5, 0.75, 1]) {
      const at = place(p)
      expect(at.width / at.height).toBeCloseTo(W / H)
    }
  })

  it('stays whole for the first part of the way, then fades', () => {
    expect(collapseOpacity(COLLAPSE_FADE_UNTIL)).toBe(1)
    expect(collapseOpacity(0.8)).toBe(1)
    expect(collapseOpacity(COLLAPSE_FADE_UNTIL / 2)).toBeCloseTo(0.5)
  })

  it("looks rounded like the card as it lands, whatever its scale", () => {
    const scale = collapseScale(card.width, W, 0)
    expect(collapseRadius(16, scale, 0) * scale).toBeCloseTo(16)
  })

  it('leaves the page alone without a card to shrink to', () => {
    expect(collapseScale(0, W, 0)).toBe(1)
    expect(collapseScale(100, 0, 0)).toBe(1)
  })
})
