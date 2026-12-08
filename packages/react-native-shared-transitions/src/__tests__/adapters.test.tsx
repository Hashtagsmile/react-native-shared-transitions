import React, { useEffect as mockUseEffect } from 'react'
import { BackHandler, Platform, Text } from 'react-native'
import { fireEvent, render } from '@testing-library/react-native'
import { SharedTransitionProvider, useSharedTransition } from '../index'
import { Link as ExpoRouterLink } from '../expo-router'
import { LinkZoom, useSharedElementDismiss } from '../react-navigation'

const mockNavigation = { navigate: jest.fn(), dispatch: jest.fn(), goBack: jest.fn() }
const mockRouter = { push: jest.fn(), back: jest.fn() }

// useFocusEffect runs its effect while the screen is focused; a rendered test
// screen is always focused.
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNavigation,
  useFocusEffect: (effect: () => void) => mockUseEffect(effect, [effect]),
}))
jest.mock('expo-router', () => ({
  Link: () => null,
  useRouter: () => mockRouter,
  useFocusEffect: (effect: () => void) => mockUseEffect(effect, [effect]),
}))

// A started transition waits up to 800 ms for its destination; fake timers keep
// that timeout from outliving the test. The engine's dev log is muted.
beforeEach(() => {
  jest.useFakeTimers()
  jest.spyOn(console, 'log').mockImplementation(() => {})
})
afterEach(() => {
  jest.clearAllTimers()
  jest.useRealTimers()
  jest.restoreAllMocks()
  jest.clearAllMocks()
})

// Renders `card` and returns the transition API, to check what had started by
// the time the card navigated.
function renderCard(card: React.ReactElement) {
  let api: ReturnType<typeof useSharedTransition> | null = null
  function Probe() {
    api = useSharedTransition()
    return null
  }
  const screen = render(
    <SharedTransitionProvider>
      <Probe />
      {card}
    </SharedTransitionProvider>
  )
  return { ...screen, isActive: (id: string) => api!.isActive(id) }
}

describe('react-navigation LinkZoom', () => {
  it('starts the transition, then navigates to the screen with its params', () => {
    const { getByText, isActive } = renderCard(
      <LinkZoom id="pin-2" screen="Pin" params={{ id: '2' }}>
        <Text>card</Text>
      </LinkZoom>
    )
    let activeWhenNavigating = false
    mockNavigation.navigate.mockImplementation(() => {
      activeWhenNavigating = isActive('pin-2')
    })
    fireEvent.press(getByText('card'))
    expect(mockNavigation.navigate).toHaveBeenCalledWith('Pin', { id: '2' })
    expect(activeWhenNavigating).toBe(true)
  })

  it('dispatches an action instead when given one', () => {
    const action = { type: 'PUSH', payload: { name: 'Pin', params: { id: '3' } } }
    const { getByText } = renderCard(
      <LinkZoom id="pin-3" action={action}>
        <Text>card</Text>
      </LinkZoom>
    )
    fireEvent.press(getByText('card'))
    expect(mockNavigation.dispatch).toHaveBeenCalledWith(action)
    expect(mockNavigation.navigate).not.toHaveBeenCalled()
  })
})

describe('expo-router Link.Zoom', () => {
  it('starts the transition, then pushes the href', () => {
    const { getByText, isActive } = renderCard(
      <ExpoRouterLink.Zoom id="pin-4" href="/pin/4">
        <Text>card</Text>
      </ExpoRouterLink.Zoom>
    )
    let activeWhenNavigating = false
    mockRouter.push.mockImplementation(() => {
      activeWhenNavigating = isActive('pin-4')
    })
    fireEvent.press(getByText('card'))
    expect(mockRouter.push).toHaveBeenCalledWith('/pin/4')
    expect(activeWhenNavigating).toBe(true)
  })
})

describe('react-navigation useSharedElementDismiss', () => {
  function Detail() {
    useSharedElementDismiss('pin-1')
    return null
  }

  it('takes the back press on Android while the screen is focused', () => {
    jest.replaceProperty(Platform, 'OS', 'android')
    const remove = jest.fn()
    const listen = jest.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove })
    const { unmount } = render(
      <SharedTransitionProvider>
        <Detail />
      </SharedTransitionProvider>
    )
    expect(listen).toHaveBeenCalledWith('hardwareBackPress', expect.any(Function))
    unmount()
    expect(remove).toHaveBeenCalled()
  })

  it('leaves the back button alone on iOS', () => {
    jest.replaceProperty(Platform, 'OS', 'ios')
    const listen = jest.spyOn(BackHandler, 'addEventListener')
    render(
      <SharedTransitionProvider>
        <Detail />
      </SharedTransitionProvider>
    )
    expect(listen).not.toHaveBeenCalled()
  })
})
