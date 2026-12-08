import React from 'react'
import { Text } from 'react-native'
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

function renderProvider() {
  let controller: SharedTransitionController | null = null
  function Probe() {
    controller = useSharedTransitionController()
    return null
  }
  const screen = render(
    <SharedTransitionProvider>
      <Probe />
    </SharedTransitionProvider>
  )
  return { ...screen, c: () => controller! }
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

describe('the clone cross-fade', () => {
  it.each([0, 0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9, 1])('always covers the box (p = %p)', (p) => {
    const { source, target } = crossfadeOpacities(p)
    expect(target + source * (1 - target)).toBeCloseTo(1)
  })

  it('starts on the card and ends on the hero alone', () => {
    expect(crossfadeOpacities(0)).toEqual({ source: 1, target: 0 })
    expect(crossfadeOpacities(1)).toEqual({ source: 0, target: 1 })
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
