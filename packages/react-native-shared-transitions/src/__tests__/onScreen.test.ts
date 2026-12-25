import { shareOnScreen } from '../internal/onScreen'

describe('shareOnScreen', () => {
  const rect = (y: number) => ({ x: 0, y, width: 300, height: 400 })

  it('is 1 for a hero wholly on screen', () => {
    expect(shareOnScreen(rect(0), 800)).toBe(1)
    expect(shareOnScreen(rect(400), 800)).toBe(1)
  })

  it('is the part left on screen for a hero scrolled partly off the top', () => {
    expect(shareOnScreen(rect(-100), 800)).toBe(0.75)
    expect(shareOnScreen(rect(-300), 800)).toBe(0.25)
  })

  it('is 0 for a hero scrolled off the top or below the bottom', () => {
    expect(shareOnScreen(rect(-400), 800)).toBe(0)
    expect(shareOnScreen(rect(-900), 800)).toBe(0)
    expect(shareOnScreen(rect(800), 800)).toBe(0)
  })
})
