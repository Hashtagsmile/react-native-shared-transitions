import React from 'react'
import { Text } from 'react-native'
import { StyleSheet, type ViewStyle } from 'react-native'
import { act, fireEvent, render } from '@testing-library/react-native'
import * as Reanimated from 'react-native-reanimated'
import {
  SharedTransitionProvider,
  useSharedTransitionController,
  type SharedTransitionController,
} from '../context'
import { crossfadeOpacities } from '../internal/crossfade'
import type { SharedElementHandle } from '../types'

// The Reanimated mock jumps an animation to its end value without calling its
// completion callback. Collect those, to finish animations when a test says so.
let finishers: Array<() => void> = []
function collectCallback(to: number, _config?: unknown, done?: (finished: boolean) => void) {
  if (done) finishers.push(() => done(true))
  return to
}
function finishAnimations() {
  const pending = finishers
  finishers = []
  act(() => pending.forEach((finish) => finish()))
}

beforeEach(() => {
  jest.useFakeTimers()
  finishers = []
  jest.spyOn(Reanimated, 'withSpring').mockImplementation(collectCallback as never)
  jest.spyOn(Reanimated, 'withTiming').mockImplementation(collectCallback as never)
  jest.spyOn(console, 'log').mockImplementation(() => {})
})
afterEach(() => {
  jest.clearAllTimers()
  jest.useRealTimers()
  jest.restoreAllMocks()
})

// A stand-in for a mounted <SharedElement>, whose props a test can change.
function element(id: string, label: string, props: { enabled?: boolean; ready?: boolean } = {}) {
  const state = { enabled: props.enabled ?? true, ready: props.ready ?? true }
  const handle: SharedElementHandle = {
    id,
    measure: jest.fn(async () => ({ x: 0, y: 0, width: 100, height: 100 })),
    getNode: () => <Text>{label}</Text>,
    getBorderRadius: () => 0,
    getConfig: () => ({}),
    hidden: { value: 0 } as SharedElementHandle['hidden'],
    isEnabled: () => state.enabled,
    isReady: () => state.ready,
    onDismissStart: jest.fn(),
  }
  return { handle, state }
}

function renderProvider(props: { scrimColor?: string } = {}) {
  let controller: SharedTransitionController | null = null
  function Probe() {
    controller = useSharedTransitionController()
    return null
  }
  const tree = () => (
    <SharedTransitionProvider {...props}>
      <Probe />
    </SharedTransitionProvider>
  )
  const screen = render(tree())
  // Renders again, so the clone's styles are read from the shared values now
  // (the Reanimated mock computes an animated style as it renders).
  const redraw = () => screen.rerender(tree())
  return { ...screen, c: () => controller!, redraw }
}
type Screen = ReturnType<typeof renderProvider>

// Lets measurements (promises) resolve.
const flush = () =>
  act(async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve()
  })
const nextFrame = () => act(() => jest.advanceTimersByTime(16))

// The clone lays out, and draws the card's content three frames later.
function drawClone(screen: Screen) {
  const clones = screen.getAllByTestId('shared-transition-clone')
  fireEvent(clones[clones.length - 1], 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 100, height: 100 } },
  })
  nextFrame()
  nextFrame()
  nextFrame()
}

// Taps the card and mounts the destinations, as navigating to a detail does:
// destinations mount after `begin`, and claim the transition as they mount.
// The clone draws too, unless a test leaves that out.
async function openDetail(
  screen: Screen,
  card: SharedElementHandle,
  destinations: SharedElementHandle[],
  { cloneDraws = true } = {}
) {
  const { c } = screen
  act(() => c().register(card))
  act(() => c().begin(card.id))
  act(() =>
    destinations.forEach((d) => {
      c().claimTarget(d)
      c().register(d)
    })
  )
  await flush()
  if (cloneDraws) drawClone(screen)
}

// Morph progress on MORPH_SPRING (stiffness 300, damping 30, mass 1) `ms` into
// an open: the closed-form solution of the underdamped spring from 0 to 1. A
// close runs it backwards: progress is 1 minus this.
function morphProgress(ms: number, stiffness = 300, damping = 30) {
  const w0 = Math.sqrt(stiffness)
  const zeta = damping / (2 * w0)
  const wd = w0 * Math.sqrt(1 - zeta * zeta)
  const t = ms / 1000
  return 1 - Math.exp(-zeta * w0 * t) * (Math.cos(wd * t) + ((zeta * w0) / wd) * Math.sin(wd * t))
}
const grid = Array.from({ length: 1001 }, (_, i) => i / 1000)

describe('the clone cross-fade', () => {
  it.each([false, true])('always covers the box, opening or closing (closing: %p)', (closing) => {
    for (const p of grid) {
      const { source, target } = crossfadeOpacities(p, closing)
      expect(source).toBeGreaterThanOrEqual(0)
      expect(source).toBeLessThanOrEqual(1)
      expect(target).toBeGreaterThanOrEqual(0)
      expect(target).toBeLessThanOrEqual(1)
      expect(Math.abs(target + source * (1 - target) - 1)).toBeLessThan(1e-9)
    }
  })

  it.each([false, true])('is the card alone at 0 and the hero alone at 1 (closing: %p)', (closing) => {
    expect(crossfadeOpacities(0, closing)).toEqual({ source: 1, target: 0 })
    expect(crossfadeOpacities(1, closing)).toEqual({ source: 0, target: 1 })
  })

  it("keeps the hero's look low early in the open, and has it in by the time the morph settles", () => {
    // Fast at first: at 100 ms the spring is past half way, the target still low.
    expect(morphProgress(100)).toBeGreaterThan(0.5)
    expect(crossfadeOpacities(morphProgress(100)).target).toBeLessThanOrEqual(0.3)
    expect(crossfadeOpacities(morphProgress(50)).target).toBeLessThan(0.05)
    expect(crossfadeOpacities(morphProgress(200)).target).toBeGreaterThanOrEqual(0.9)
    expect(crossfadeOpacities(morphProgress(250)).target).toBeGreaterThanOrEqual(0.95)
    // And it never goes back.
    for (let i = 1; i < grid.length; i++) {
      expect(crossfadeOpacities(grid[i]).target).toBeGreaterThanOrEqual(
        crossfadeOpacities(grid[i - 1]).target
      )
    }
  })

  it("keeps the hero's look early in a close, and brings the card's in as the clone lands", () => {
    const backPress = (ms: number) => crossfadeOpacities(1 - morphProgress(ms), true).target
    const swipeLetGo = (ms: number) => crossfadeOpacities(1 - morphProgress(ms, 420), true).target
    expect(backPress(50)).toBeGreaterThan(0.95)
    expect(backPress(100)).toBeGreaterThan(0.75)
    expect(backPress(200)).toBeLessThan(0.3)
    expect(swipeLetGo(50)).toBeGreaterThan(0.85)
    expect(swipeLetGo(150)).toBeLessThan(0.2)
    // Run backwards, the opening curve would have changed most of it by 50 ms.
    expect(crossfadeOpacities(1 - morphProgress(50, 420)).target).toBeLessThan(0.5)
  })

  it('switches curves without a jump at the open hero', () => {
    for (const p of [0.95, 0.97, 1]) {
      expect(crossfadeOpacities(p, true)).toEqual(crossfadeOpacities(p, false))
    }
  })
})

describe('the open', () => {
  it('keeps the card on screen until the clone has drawn it, then hides it as the morph starts', async () => {
    const screen = renderProvider()
    const { c } = screen
    const card = element('a', 'card')
    await openDetail(screen, card.handle, [element('a', 'hero').handle], { cloneDraws: false })
    expect(c().getPhase('a')).toBe('pending')
    expect(card.handle.hidden.value).toBe(0)
    // Both rects are measured, but the clone hasn't drawn the card yet: the
    // card stays, and the morph waits.
    act(() => jest.advanceTimersByTime(80))
    const progress = c().getProgress('a')!
    expect(c().getPhase('a')).toBe('pending')
    expect(card.handle.hidden.value).toBe(0)
    expect(progress.value).toBe(0)
    // Drawn: the card hides as the morph starts, in the same step.
    drawClone(screen)
    expect(card.handle.hidden.value).toBe(1)
    expect(progress.value).toBe(1)
  })

  it('stops waiting for the clone after 100 ms', async () => {
    const screen = renderProvider()
    const { c } = screen
    const card = element('a', 'card')
    await openDetail(screen, card.handle, [element('a', 'hero').handle], { cloneDraws: false })
    act(() => jest.advanceTimersByTime(99))
    expect(c().getPhase('a')).toBe('pending')
    expect(card.handle.hidden.value).toBe(0)
    act(() => jest.advanceTimersByTime(1))
    expect(c().getPhase('a')).toBe('opening')
    nextFrame()
    expect(card.handle.hidden.value).toBe(1)
  })
})

describe('ready', () => {
  it('starts at once when the destination says nothing', async () => {
    const screen = renderProvider()
    const { c } = screen
    await openDetail(screen, element('a', 'card').handle, [element('a', 'hero').handle])
    expect(c().getPhase('a')).toBe('opening')
  })

  it('waits for a destination that is not ready, and starts when it is', async () => {
    const screen = renderProvider()
    const { c } = screen
    const hero = element('a', 'hero', { ready: false })
    await openDetail(screen, element('a', 'card').handle, [hero.handle])
    expect(c().getPhase('a')).toBe('pending')
    hero.state.ready = true
    act(() => c().elementChanged(hero.handle))
    expect(c().getPhase('a')).toBe('opening')
  })

  it('stops waiting after 250 ms', async () => {
    const screen = renderProvider()
    const { c } = screen
    // The clone never reports drawing, so its 100 ms wait runs out first.
    await openDetail(screen, element('a', 'card').handle, [element('a', 'hero', { ready: false }).handle], {
      cloneDraws: false,
    })
    act(() => jest.advanceTimersByTime(249))
    expect(c().getPhase('a')).toBe('pending')
    act(() => jest.advanceTimersByTime(1))
    expect(c().getPhase('a')).toBe('opening')
  })
})

describe('enabled', () => {
  it('only lets an enabled element be the destination', async () => {
    const screen = renderProvider()
    const off = element('a', 'slide 1', { enabled: false })
    const on = element('a', 'slide 2')
    await openDetail(screen, element('a', 'card').handle, [off.handle, on.handle])
    expect(off.handle.hidden.value).toBe(0)
    expect(on.handle.hidden.value).toBe(1)
    expect(on.handle.measure).toHaveBeenCalled()
    expect(off.handle.measure).not.toHaveBeenCalled()
  })

  it('hands the destination over, and dismisses from the slide on screen', async () => {
    const screen = renderProvider()
    const { c, getByText, queryByText } = screen
    const card = element('a', 'card')
    const slide1 = element('a', 'slide 1')
    const slide2 = element('a', 'slide 2', { enabled: false })
    await openDetail(screen, card.handle, [slide1.handle, slide2.handle])
    nextFrame()
    finishAnimations() // the morph lands; the clone fades out over slide 1
    finishAnimations()
    expect(c().getPhase('a')).toBe('open')
    expect(slide1.handle.hidden.value).toBe(0)

    // The carousel moves on to slide 2.
    slide1.state.enabled = false
    slide2.state.enabled = true
    act(() => {
      c().elementChanged(slide1.handle)
      c().elementChanged(slide2.handle)
    })
    expect(getByText('slide 2')).toBeTruthy()
    expect(queryByText('slide 1')).toBeNull()

    // Back press: slide 2 is measured again and stands in for the hero.
    const measuresBefore = (slide2.handle.measure as jest.Mock).mock.calls.length
    const onClose = jest.fn()
    act(() => c().dismiss('a', onClose))
    // The card is measured a frame later, after its onDismissStart.
    nextFrame()
    await flush()
    expect((slide2.handle.measure as jest.Mock).mock.calls.length).toBe(measuresBefore + 1)
    nextFrame()
    nextFrame()
    expect(slide2.handle.hidden.value).toBe(1)
    expect(slide1.handle.hidden.value).toBe(0)

    // The reverse morph lands on the card: it shows under the clone, which
    // fades out over it before the transition goes.
    finishAnimations()
    expect(onClose).toHaveBeenCalled()
    expect(card.handle.hidden.value).toBe(0)
    expect(c().getPhase('a')).toBe('closed')
    expect(c().isActive('a')).toBe(true)
    finishAnimations()
    expect(c().isActive('a')).toBe(false)
  })
})

describe('the flight home', () => {
  // Opens a detail from `card` and lets the morph land.
  async function openAndLand(screen: Screen, card: SharedElementHandle, hero: SharedElementHandle) {
    await openDetail(screen, card, [hero])
    nextFrame()
    finishAnimations() // the morph lands
    finishAnimations() // the clone fades out over the hero
  }

  it("calls the card's onDismissStart, then measures the card again", async () => {
    const screen = renderProvider()
    const card = element('a', 'card')
    await openAndLand(screen, card.handle, element('a', 'hero').handle)
    const measures = (card.handle.measure as jest.Mock).mock.calls.length
    act(() => screen.c().dismiss('a'))
    expect(card.handle.onDismissStart).toHaveBeenCalledTimes(1)
    // A frame later, once the app has scrolled its list.
    expect((card.handle.measure as jest.Mock).mock.calls.length).toBe(measures)
    nextFrame()
    await flush()
    expect((card.handle.measure as jest.Mock).mock.calls.length).toBe(measures + 1)
  })

  it('measures the hero when a finger goes down, and lets the page follow a drag only after', async () => {
    const screen = renderProvider()
    const { c } = screen
    const hero = element('a', 'hero')
    await openAndLand(screen, element('a', 'card').handle, hero.handle)
    const drag = c().getDrag('a')!
    const measures = (hero.handle.measure as jest.Mock).mock.calls.length

    // The finger goes down: the page holds still until the hero is measured.
    drag.follow.value = 0
    act(() => c().prepareDismiss('a'))
    expect((hero.handle.measure as jest.Mock).mock.calls.length).toBe(measures + 1)
    expect(drag.follow.value).toBe(0)
    await flush()
    expect(drag.follow.value).toBe(1)

    // The swipe starts, the page moves with it: the hero isn't measured again.
    act(() => c().beginDismiss('a'))
    nextFrame()
    await flush()
    expect((hero.handle.measure as jest.Mock).mock.calls.length).toBe(measures + 1)
    expect(c().getPhase('a')).toBe('dismissing')
  })

  it('shrinks the page into the card, with no flight, when the hero is scrolled out of view', async () => {
    const screen = renderProvider()
    const card = element('a', 'card')
    const hero = element('a', 'hero')
    await openAndLand(screen, card.handle, hero.handle)
    expect(card.handle.hidden.value).toBe(1)
    // The detail is scrolled down: its hero is above the top of the screen.
    ;(hero.handle.measure as jest.Mock).mockResolvedValue({ x: 0, y: -400, width: 100, height: 100 })
    const onClose = jest.fn()
    act(() => screen.c().dismiss('a', onClose))
    nextFrame()
    await flush()
    nextFrame()
    nextFrame()
    // No clone takes the hero's place; the card is back at once.
    expect(hero.handle.hidden.value).toBe(0)
    expect(card.handle.hidden.value).toBe(0)
    // The page is told to shrink into the card, where it was just measured.
    const collapse = screen.c().getCollapse('a')!
    const cardRect = await (card.handle.measure as jest.Mock).mock.results.at(-1)!.value
    expect(collapse.on.value).toBe(1)
    expect({
      x: collapse.x.value,
      y: collapse.y.value,
      width: collapse.width.value,
      height: collapse.height.value,
    }).toEqual(cardRect)
    finishAnimations()
    expect(onClose).toHaveBeenCalled()
  })

  it('leaves the page in place for a close with the hero in view', async () => {
    const screen = renderProvider()
    await openAndLand(screen, element('a', 'card').handle, element('a', 'hero').handle)
    act(() => screen.c().dismiss('a'))
    nextFrame()
    await flush()
    nextFrame()
    nextFrame()
    expect(screen.c().getCollapse('a')!.on.value).toBe(0)
  })

  // The opacity the clone draws its hero layer with now.
  function heroLayerOpacity(screen: Screen) {
    const layers = screen.getAllByTestId('shared-transition-clone-target')
    return (StyleSheet.flatten(layers[layers.length - 1].props.style) as ViewStyle).opacity
  }

  it('cross-fades back to the card on the closing curve, from the open hero', async () => {
    const screen = renderProvider()
    await openAndLand(screen, element('a', 'card').handle, element('a', 'hero').handle)
    act(() => screen.c().dismiss('a'))
    // The card and hero are measured again, and the flight home starts.
    nextFrame()
    await flush()
    nextFrame()
    nextFrame()
    // Part way home (a back press, 100 ms in): the hero's look is mostly still there.
    screen.c().getProgress('a')!.value = 0.44
    act(() => screen.redraw())
    expect(heroLayerOpacity(screen)).toBeCloseTo(crossfadeOpacities(0.44, true).target)
    expect(heroLayerOpacity(screen)).toBeGreaterThan(0.8)
  })

  it('keeps the opening curve for a close that cuts the open short', async () => {
    const screen = renderProvider()
    await openDetail(screen, element('a', 'card').handle, [element('a', 'hero').handle])
    expect(screen.c().getPhase('a')).toBe('opening')
    act(() => screen.c().dismiss('a'))
    screen.c().getProgress('a')!.value = 0.44
    act(() => screen.redraw())
    expect(heroLayerOpacity(screen)).toBeCloseTo(crossfadeOpacities(0.44, false).target)
  })

  it('finds the card again if it was replaced while the detail was open', async () => {
    const screen = renderProvider()
    const { c } = screen
    const oldCard = element('a', 'card')
    let unregisterOldCard = () => {}
    act(() => {
      unregisterOldCard = c().register(oldCard.handle)
    })
    act(() => c().begin('a'))
    act(() => {
      c().claimTarget(element('a', 'hero').handle)
    })
    await flush()
    drawClone(screen)
    nextFrame()
    finishAnimations()
    finishAnimations()
    expect(c().getPhase('a')).toBe('open')

    // A list recycles the card's cell while the detail is open: the
    // transition stays, and a new card with the same id takes its place.
    act(() => unregisterOldCard())
    expect(c().isActive('a')).toBe(true)
    const newCard = element('a', 'card again')
    act(() => c().register(newCard.handle))

    act(() => c().dismiss('a'))
    expect(newCard.handle.onDismissStart).toHaveBeenCalled()
    expect(newCard.handle.hidden.value).toBe(1)
    nextFrame()
    await flush()
    nextFrame()
    nextFrame()
    finishAnimations() // the flight home lands on the new card
    expect(newCard.handle.hidden.value).toBe(0)
    finishAnimations()
    expect(c().isActive('a')).toBe(false)
  })
})

describe('scrimColor', () => {
  async function scrimColorOf(screen: Screen) {
    await openDetail(screen, element('a', 'card').handle, [element('a', 'hero').handle])
    const scrims = screen.getAllByTestId('shared-transition-scrim')
    return (StyleSheet.flatten(scrims[scrims.length - 1].props.style) as ViewStyle).backgroundColor
  }

  it('is dark by default', async () => {
    expect(await scrimColorOf(renderProvider())).toBe('#000')
  })

  it("takes the provider's color", async () => {
    expect(await scrimColorOf(renderProvider({ scrimColor: '#fff' }))).toBe('#fff')
  })
})
