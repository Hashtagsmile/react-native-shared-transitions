import React from 'react'
import { Text } from 'react-native'
import { act, fireEvent, render } from '@testing-library/react-native'
import * as Reanimated from 'react-native-reanimated'
import {
  SharedTransitionProvider,
  useSharedTransitionController,
  type SharedTransitionController,
} from '../context'
import { pictureBleed, resetSnapshotModule } from '../internal/snapshot'
import type { SharedElementHandle } from '../types'

// react-native-view-shot, as an app that has it installed would load it.
// `captureRef` resolves with a temporary file per picture, unless a test
// holds or fails it.
const mockViewShot: {
  captureRef?: jest.Mock
  releaseCapture: jest.Mock
} = { captureRef: undefined, releaseCapture: jest.fn() }
jest.mock('react-native-view-shot', () => mockViewShot, { virtual: true })

let pictures = 0
function takesPictures() {
  mockViewShot.captureRef = jest.fn(async () => `file:///tmp/picture-${++pictures}.png`)
}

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
  pictures = 0
  takesPictures()
  mockViewShot.releaseCapture = jest.fn()
  resetSnapshotModule()
  jest.spyOn(Reanimated, 'withSpring').mockImplementation(collectCallback as never)
  jest.spyOn(Reanimated, 'withTiming').mockImplementation(collectCallback as never)
  jest.spyOn(console, 'log').mockImplementation(() => {})
})
afterEach(() => {
  jest.clearAllTimers()
  jest.useRealTimers()
  jest.restoreAllMocks()
})

// A stand-in for a mounted <SharedElement>, with a view to picture.
function element(id: string, label: string) {
  const view = { label }
  const handle: SharedElementHandle = {
    id,
    measure: jest.fn(async () => ({ x: 0, y: 0, width: 100, height: 100 })),
    getNode: () => <Text>{label}</Text>,
    getBorderRadius: () => 0,
    getConfig: () => ({}),
    hidden: { value: 0 } as SharedElementHandle['hidden'],
    onDismissStart: jest.fn(),
    getView: () => view,
  }
  return { handle, view }
}

function renderProvider({ snapshot = true } = {}) {
  let controller: SharedTransitionController | null = null
  function Probe() {
    controller = useSharedTransitionController()
    return null
  }
  const screen = render(
    <SharedTransitionProvider snapshot={snapshot}>
      <Probe />
    </SharedTransitionProvider>
  )
  return { ...screen, c: () => controller! }
}
type Screen = ReturnType<typeof renderProvider>

const flush = () =>
  act(async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve()
  })
const nextFrame = () => act(() => jest.advanceTimersByTime(16))

function layOutClone(screen: Screen) {
  const clones = screen.getAllByTestId('shared-transition-clone')
  fireEvent(clones[clones.length - 1], 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 100, height: 100 } },
  })
}

// Taps the card and mounts the destination, as navigating to a detail does.
async function openDetail(screen: Screen, card: SharedElementHandle, hero: SharedElementHandle) {
  const { c } = screen
  act(() => c().register(card))
  act(() => c().begin(card.id))
  act(() => {
    c().claimTarget(hero)
    c().register(hero)
  })
  await flush()
  layOutClone(screen)
}

describe('snapshot mode', () => {
  it('is off by default: nothing is pictured, and the clone re-renders the card', async () => {
    const screen = renderProvider({ snapshot: false })
    await openDetail(screen, element('a', 'card').handle, element('a', 'hero').handle)
    expect(mockViewShot.captureRef).not.toHaveBeenCalled()
    expect(screen.getByText('card')).toBeTruthy()
    expect(screen.queryByTestId('shared-transition-source-picture')).toBeNull()
  })

  it('pictures the card at begin, as a PNG file, and draws the picture instead of the card', async () => {
    const screen = renderProvider()
    const card = element('a', 'card')
    await openDetail(screen, card.handle, element('a', 'hero').handle)
    expect(mockViewShot.captureRef).toHaveBeenCalledWith(card.view, {
      format: 'png',
      result: 'tmpfile',
    })
    const picture = screen.getByTestId('shared-transition-source-picture')
    expect(picture.props.source).toEqual({ uri: 'file:///tmp/picture-1.png' })
    expect(picture.props.fadeDuration).toBe(0)
    // The card's content isn't rendered a second time.
    expect(screen.queryByText('card')).toBeNull()
  })

  it('keeps the card on screen until the picture has loaded, then hides it as the morph starts', async () => {
    const screen = renderProvider()
    const { c } = screen
    const card = element('a', 'card')
    await openDetail(screen, card.handle, element('a', 'hero').handle)
    // Without snapshot mode the morph would start three frames after the
    // clone's layout; here it waits for the picture.
    for (let i = 0; i < 5; i++) nextFrame()
    expect(c().getPhase('a')).toBe('pending')
    expect(card.handle.hidden.value).toBe(0)
    fireEvent(screen.getByTestId('shared-transition-source-picture'), 'load')
    nextFrame() // on screen
    expect(c().getPhase('a')).toBe('opening')
    nextFrame()
    expect(card.handle.hidden.value).toBe(1)
  })

  it('uses the picture taken as the finger went down on the card', async () => {
    const screen = renderProvider()
    const { c } = screen
    const card = element('a', 'card')
    act(() => c().register(card.handle))
    act(() => c().elementTouched(card.handle))
    await flush()
    await openDetail(screen, card.handle, element('a', 'hero').handle)
    expect(mockViewShot.captureRef).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('shared-transition-source-picture').props.source).toEqual({
      uri: 'file:///tmp/picture-1.png',
    })
  })

  it('deletes a picture taken as the finger went down, when no begin follows', async () => {
    const screen = renderProvider()
    const card = element('a', 'card')
    act(() => screen.c().elementTouched(card.handle))
    await flush()
    act(() => jest.advanceTimersByTime(1000))
    await flush()
    expect(mockViewShot.releaseCapture).toHaveBeenCalledWith('file:///tmp/picture-1.png')
  })

  it('re-renders the card when it cannot be pictured', async () => {
    mockViewShot.captureRef = jest.fn(async () => {
      throw new Error('The content size must not be zero')
    })
    const screen = renderProvider()
    const { c } = screen
    await openDetail(screen, element('a', 'card').handle, element('a', 'hero').handle)
    await flush()
    expect(screen.getByText('card')).toBeTruthy()
    // The clone's own draw wait applies, as without snapshot mode.
    nextFrame()
    nextFrame()
    nextFrame()
    expect(c().getPhase('a')).toBe('opening')
  })

  it('re-renders the card when its picture is not drawn in 150 ms', async () => {
    mockViewShot.captureRef = jest.fn(() => new Promise<string>(() => {}))
    const screen = renderProvider()
    const { c } = screen
    await openDetail(screen, element('a', 'card').handle, element('a', 'hero').handle)
    act(() => jest.advanceTimersByTime(149))
    expect(c().getPhase('a')).toBe('pending')
    expect(screen.queryByText('card')).toBeNull()
    act(() => jest.advanceTimersByTime(1))
    expect(screen.getByText('card')).toBeTruthy()
    nextFrame()
    nextFrame()
    nextFrame()
    expect(c().getPhase('a')).toBe('opening')
  })

  it('re-renders the content, and warns once, when react-native-view-shot is not installed', async () => {
    mockViewShot.captureRef = undefined
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    const screen = renderProvider()
    await openDetail(screen, element('a', 'card').handle, element('a', 'hero').handle)
    expect(screen.getByText('card')).toBeTruthy()
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0][0]).toMatch(/react-native-view-shot/)
  })

  describe('the way back', () => {
    async function openAndLand(screen: Screen, card: SharedElementHandle, hero: SharedElementHandle) {
      await openDetail(screen, card, hero)
      fireEvent(screen.getByTestId('shared-transition-source-picture'), 'load')
      nextFrame()
      nextFrame()
      finishAnimations() // the morph lands
      finishAnimations() // the clone fades out over the hero
      expect(screen.c().getPhase(card.id)).toBe('open')
    }

    it('pictures the hero before the card is scrolled to, and draws it over the hero', async () => {
      const screen = renderProvider()
      const { c } = screen
      const card = element('a', 'card')
      const hero = element('a', 'hero')
      await openAndLand(screen, card.handle, hero.handle)

      act(() => c().dismiss('a'))
      expect(mockViewShot.captureRef).toHaveBeenLastCalledWith(hero.view, {
        format: 'png',
        result: 'tmpfile',
      })
      // The card's list scrolls only once the hero is pictured.
      expect(card.handle.onDismissStart).not.toHaveBeenCalled()
      await flush()
      const picture = screen.getByTestId('shared-transition-target-picture')
      expect(picture.props.source).toEqual({ uri: 'file:///tmp/picture-2.png' })
      // Drawn over the hero's content, which stays under it.
      expect(screen.getByText('hero')).toBeTruthy()
      fireEvent(picture, 'load')
      nextFrame()
      await flush()
      expect(card.handle.onDismissStart).toHaveBeenCalledTimes(1)
      // The card picture from the open is what the clone lands on.
      expect(screen.getByTestId('shared-transition-source-picture').props.source).toEqual({
        uri: 'file:///tmp/picture-1.png',
      })
    })

    it('pictures the hero as a finger goes down on it, for a swipe', async () => {
      const screen = renderProvider()
      const { c } = screen
      const hero = element('a', 'hero')
      await openAndLand(screen, element('a', 'card').handle, hero.handle)
      act(() => c().prepareDismiss('a'))
      await flush()
      expect(mockViewShot.captureRef).toHaveBeenLastCalledWith(hero.view, expect.anything())
      act(() => c().beginDismiss('a'))
      expect(screen.getByTestId('shared-transition-target-picture').props.source).toEqual({
        uri: 'file:///tmp/picture-2.png',
      })
    })

    it('keeps drawing the last picture of the hero until a newer one has loaded', async () => {
      const screen = renderProvider()
      const { c } = screen
      await openAndLand(screen, element('a', 'card').handle, element('a', 'hero').handle)
      act(() => c().prepareDismiss('a'))
      await flush()
      fireEvent(screen.getByTestId('shared-transition-target-picture'), 'load')
      nextFrame()
      act(() => c().prepareDismiss('a'))
      await flush()
      const uris = () =>
        screen
          .getAllByTestId('shared-transition-target-picture')
          .map((p) => (p.props.source as { uri: string }).uri)
      expect(uris()).toEqual(['file:///tmp/picture-2.png', 'file:///tmp/picture-3.png'])
      fireEvent(screen.getAllByTestId('shared-transition-target-picture')[1], 'load')
      nextFrame()
      expect(uris()).toEqual(['file:///tmp/picture-3.png'])
      expect(mockViewShot.releaseCapture).toHaveBeenCalledWith('file:///tmp/picture-2.png')
    })

    it('deletes every picture once the transition ends', async () => {
      const screen = renderProvider()
      const { c } = screen
      await openAndLand(screen, element('a', 'card').handle, element('a', 'hero').handle)
      const onClose = jest.fn()
      act(() => c().dismiss('a', onClose))
      await flush()
      fireEvent(screen.getByTestId('shared-transition-target-picture'), 'load')
      nextFrame() // the hero's picture is drawn
      await flush()
      nextFrame() // the card is measured where its list has put it
      await flush()
      nextFrame()
      nextFrame()
      finishAnimations() // the flight home lands
      expect(onClose).toHaveBeenCalled()
      finishAnimations() // the clone fades out over the card
      expect(c().isActive('a')).toBe(false)
      const released = mockViewShot.releaseCapture.mock.calls.map(([uri]) => uri)
      expect(released).toEqual(
        expect.arrayContaining(['file:///tmp/picture-1.png', 'file:///tmp/picture-2.png'])
      )
    })
  })
})

describe("the card picture's rounded corners", () => {
  it('match the clone at the start of the morph: no spill', () => {
    expect(pictureBleed(16, 1, 16)).toBe(0)
  })

  it('spill past the clone as the picture grows and the clone squares up', () => {
    // Halfway: the picture 1.5× the card (corners 24 pt), the clone's 8 pt.
    const b = pictureBleed(16, 1.5, 8)
    expect(b).toBeGreaterThan((24 - 8) * (1 - Math.SQRT1_2))
    // Along the diagonal, the picture's corner now ends before the clone's.
    const c = 24 - b
    expect(c - 24 / Math.SQRT2).toBeLessThan(8 - 8 / Math.SQRT2)
  })

  it('never spill for a square card', () => {
    expect(pictureBleed(0, 2, 0)).toBe(0)
  })
})
