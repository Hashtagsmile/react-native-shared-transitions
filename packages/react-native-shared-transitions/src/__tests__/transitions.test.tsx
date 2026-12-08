import React from 'react'
import { Text } from 'react-native'
import { act, render } from '@testing-library/react-native'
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

// Lets measurements (promises) resolve.
const flush = () =>
  act(async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve()
  })
const nextFrame = () => act(() => jest.advanceTimersByTime(16))

// Taps the card and mounts the destinations, as navigating to a detail does:
// destinations mount after `begin`, and claim the transition as they mount.
async function openDetail(
  c: () => SharedTransitionController,
  card: SharedElementHandle,
  destinations: SharedElementHandle[]
) {
  act(() => c().register(card))
  act(() => c().begin(card.id))
  act(() =>
    destinations.forEach((d) => {
      c().claimTarget(d)
      c().register(d)
    })
  )
  await flush()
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

describe('ready', () => {
  it('starts at once when the destination says nothing', async () => {
    const { c } = renderProvider()
    await openDetail(c, element('a', 'card').handle, [element('a', 'hero').handle])
    expect(c().getPhase('a')).toBe('opening')
  })

  it('waits for a destination that is not ready, and starts when it is', async () => {
    const { c } = renderProvider()
    const hero = element('a', 'hero', { ready: false })
    await openDetail(c, element('a', 'card').handle, [hero.handle])
    expect(c().getPhase('a')).toBe('pending')
    hero.state.ready = true
    act(() => c().elementChanged(hero.handle))
    expect(c().getPhase('a')).toBe('opening')
  })

  it('stops waiting after 250 ms', async () => {
    const { c } = renderProvider()
    await openDetail(c, element('a', 'card').handle, [element('a', 'hero', { ready: false }).handle])
    act(() => jest.advanceTimersByTime(249))
    expect(c().getPhase('a')).toBe('pending')
    act(() => jest.advanceTimersByTime(1))
    expect(c().getPhase('a')).toBe('opening')
  })
})

describe('enabled', () => {
  it('only lets an enabled element be the destination', async () => {
    const { c } = renderProvider()
    const off = element('a', 'slide 1', { enabled: false })
    const on = element('a', 'slide 2')
    await openDetail(c, element('a', 'card').handle, [off.handle, on.handle])
    expect(off.handle.hidden.value).toBe(0)
    expect(on.handle.hidden.value).toBe(1)
    expect(on.handle.measure).toHaveBeenCalled()
    expect(off.handle.measure).not.toHaveBeenCalled()
  })

  it('hands the destination over, and dismisses from the slide on screen', async () => {
    const { c, getByText, queryByText } = renderProvider()
    const card = element('a', 'card')
    const slide1 = element('a', 'slide 1')
    const slide2 = element('a', 'slide 2', { enabled: false })
    await openDetail(c, card.handle, [slide1.handle, slide2.handle])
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
