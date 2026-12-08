import {
  DRAG_MIN_SCALE,
  DRAG_SCRIM_OPACITY,
  dragAmount,
  dragBackgroundAmount,
  dragOffsetY,
  draggedRadius,
  draggedRect,
  dragScale,
  pageTransform,
  scrimOpacity,
} from '../internal/dragDismiss'

const SCREEN = 852
const hero = { x: 0, y: 0, width: 393, height: 590 }

describe('the swipe-to-dismiss drag', () => {
  it('shrinks the hero slowly, as Pinterest does: about 82% wide after half the screen', () => {
    expect(dragScale(0, SCREEN)).toBe(1)
    expect(dragScale(SCREEN / 2, SCREEN)).toBeCloseTo(0.82)
    expect(dragScale(SCREEN * 5, SCREEN)).toBe(DRAG_MIN_SCALE)
  })

  it("doesn't shrink it on an upward drag, and moves it only part of the way up", () => {
    expect(dragScale(-200, SCREEN)).toBe(1)
    expect(dragOffsetY(100)).toBe(100)
    expect(dragOffsetY(-100)).toBe(-25)
  })

  it('keeps the point grabbed under the finger', () => {
    const drag = { x: -40, y: 300, scale: 0.8, pivotX: 120, pivotY: 200 }
    const rect = draggedRect(hero, drag)
    // Where the grabbed point is now: it has moved exactly as far as the finger.
    expect(rect.x + drag.pivotX * drag.scale).toBeCloseTo(hero.x + drag.pivotX + drag.x)
    expect(rect.y + drag.pivotY * drag.scale).toBeCloseTo(hero.y + drag.pivotY + drag.y)
    expect(rect.width).toBeCloseTo(hero.width * 0.8)
  })

  it('leaves the hero where it is at rest', () => {
    expect(draggedRect(hero, { x: 0, y: 0, scale: 1, pivotX: 50, pivotY: 50 })).toEqual(hero)
  })

  it('moves the rest of the page with the hero, pinned to it', () => {
    // The hero sits 40 pt down a full-screen page; the page scales about its centre.
    const rested = { ...hero, y: 40 }
    const center = { x: 393 / 2, y: SCREEN / 2 }
    const drag = { x: -30, y: 250, scale: 0.85, pivotX: 150, pivotY: 220 }
    const grab = { x: rested.x + drag.pivotX, y: rested.y + drag.pivotY }
    const [tx, ty, s] = pageTransform(drag, grab.x, grab.y, center.x, center.y) as [
      { translateX: number },
      { translateY: number },
      { scale: number },
    ]
    // Where the page puts a point: scaled about its centre, then moved.
    const onPage = (px: number, py: number) => ({
      x: center.x + s.scale * (px - center.x) + tx.translateX,
      y: center.y + s.scale * (py - center.y) + ty.translateY,
    })
    const dragged = draggedRect(rested, drag)
    // The hero's corners on the page land on the dragged hero's: they move as one.
    const topLeft = onPage(rested.x, rested.y)
    const bottomRight = onPage(rested.x + rested.width, rested.y + rested.height)
    expect(topLeft.x).toBeCloseTo(dragged.x)
    expect(topLeft.y).toBeCloseTo(dragged.y)
    expect(bottomRight.x).toBeCloseTo(dragged.x + dragged.width)
    expect(bottomRight.y).toBeCloseTo(dragged.y + dragged.height)
  })

  it("leaves the page where it is until it may follow, and at rest", () => {
    const drag = { x: 20, y: 200, scale: 0.9 }
    expect(pageTransform(drag, 100, 300, 196, 426, 0)).toEqual([
      { translateX: 0 },
      { translateY: 0 },
      { scale: 1 },
    ])
    expect(pageTransform({ x: 0, y: 0, scale: 1 }, 100, 300, 196, 426)).toEqual([
      { translateX: 0 },
      { translateY: 0 },
      { scale: 1 },
    ])
  })

  it("rounds the hero's corners to the card's as it shrinks", () => {
    expect(draggedRadius(0, 16, 1)).toBe(0)
    expect(draggedRadius(0, 16, 0.85)).toBeCloseTo(16)
    expect(draggedRadius(0, 16, 0.6)).toBe(16)
  })

  it('fades the page into the scrim between 20 and 100 pt, and lifts the scrim early in the flight home', () => {
    expect(dragAmount(0)).toBe(0)
    expect(dragAmount(20)).toBe(0)
    expect(dragAmount(60)).toBeCloseTo(0.5)
    expect(dragAmount(100)).toBe(1)
    expect(dragAmount(200)).toBe(1)
    expect(dragAmount(-20)).toBe(0)
    // The page's background goes after its text: 60 to 140 pt.
    expect(dragBackgroundAmount(60)).toBe(0)
    expect(dragBackgroundAmount(100)).toBeCloseTo(0.5)
    expect(dragBackgroundAmount(140)).toBe(1)
    expect(scrimOpacity(1, 1)).toBeCloseTo(DRAG_SCRIM_OPACITY)
    expect(scrimOpacity(1, 0.8)).toBeCloseTo(DRAG_SCRIM_OPACITY / 2)
    expect(scrimOpacity(1, 0.6)).toBe(0)
    expect(scrimOpacity(0, 1)).toBe(0)
  })
})
