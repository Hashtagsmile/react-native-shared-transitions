import React, { useEffect as mockUseEffect } from 'react'
import { Pressable, ScrollView, Text } from 'react-native'
import { act, fireEvent, render } from '@testing-library/react-native'
import {
  SharedElement,
  SharedTransitionProvider,
  ZoomScreen as CoreZoomScreen,
  useZoomScreen,
} from '../index'
import { useSharedTransitionController } from '../context'
import { ZoomScreen } from '../expo-router'
import { ZoomScreen as NavigationZoomScreen } from '../react-navigation'

const mockNavigation = { navigate: jest.fn(), dispatch: jest.fn(), goBack: jest.fn() }
const mockRouter = { push: jest.fn(), back: jest.fn() }

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNavigation,
  useFocusEffect: (effect: () => void) => mockUseEffect(effect, [effect]),
}))
jest.mock('expo-router', () => ({
  Link: () => null,
  useRouter: () => mockRouter,
  useFocusEffect: (effect: () => void) => mockUseEffect(effect, [effect]),
}))

beforeEach(() => jest.useFakeTimers())
afterEach(() => {
  jest.clearAllTimers()
  jest.useRealTimers()
  jest.restoreAllMocks()
  jest.clearAllMocks()
})

const closeButton = ({ close }: { close: () => void }) => (
  <Pressable onPress={close}>
    <Text>close</Text>
  </Pressable>
)

describe('ZoomScreen', () => {
  it('renders the hero, the page and the overlay, in a scroll view by default', () => {
    const { getByText, UNSAFE_queryAllByType } = render(
      <SharedTransitionProvider>
        <ZoomScreen id="pin-1" overlay={<Text>chrome</Text>}>
          <ZoomScreen.Hero>
            <Text>hero</Text>
          </ZoomScreen.Hero>
          <Text>body</Text>
        </ZoomScreen>
      </SharedTransitionProvider>
    )
    expect(getByText('hero')).toBeTruthy()
    expect(getByText('body')).toBeTruthy()
    expect(getByText('chrome')).toBeTruthy()
    const [scrollView] = UNSAFE_queryAllByType(ScrollView)
    // The dismiss gesture needs the page to stop dead at the top.
    expect(scrollView.props.bounces).toBe(false)
    expect(scrollView.props.scrollEnabled).toBe(true)
  })

  it('renders the children as they are with scroll={false}', () => {
    const { getByText, UNSAFE_queryAllByType } = render(
      <SharedTransitionProvider>
        <ZoomScreen id="pin-1" scroll={false}>
          <Text>body</Text>
        </ZoomScreen>
      </SharedTransitionProvider>
    )
    expect(getByText('body')).toBeTruthy()
    expect(UNSAFE_queryAllByType(ScrollView)).toHaveLength(0)
  })

  it('gives its hero the screen id, so the card morphs into it', () => {
    let controller: ReturnType<typeof useSharedTransitionController> = null
    function Card() {
      controller = useSharedTransitionController()
      return (
        <SharedElement id="pin-1">
          <Text>card</Text>
        </SharedElement>
      )
    }
    const tree = (hero: React.ReactNode) => (
      <SharedTransitionProvider>
        <Card />
        {hero}
      </SharedTransitionProvider>
    )
    const claim = () => jest.spyOn(controller!, 'claimTarget')
    const screen = render(tree(null))
    act(() => controller!.begin('pin-1'))
    const claimed = claim()
    screen.rerender(
      tree(
        <ZoomScreen id="pin-1">
          <ZoomScreen.Hero>
            <Text>hero</Text>
          </ZoomScreen.Hero>
        </ZoomScreen>
      )
    )
    expect(claimed).toHaveBeenCalledWith(expect.objectContaining({ id: 'pin-1' }))
  })

  it('goes back with the router when its close is called and no morph is open', () => {
    const { getByText } = render(
      <SharedTransitionProvider>
        <ZoomScreen id="pin-1" overlay={closeButton}>
          <Text>body</Text>
        </ZoomScreen>
      </SharedTransitionProvider>
    )
    fireEvent.press(getByText('close'))
    expect(mockRouter.back).toHaveBeenCalledTimes(1)
  })

  it('goes back with React Navigation from its entry', () => {
    const { getByText } = render(
      <SharedTransitionProvider>
        <NavigationZoomScreen id="pin-1" overlay={closeButton}>
          <Text>body</Text>
        </NavigationZoomScreen>
      </SharedTransitionProvider>
    )
    fireEvent.press(getByText('close'))
    expect(mockNavigation.goBack).toHaveBeenCalledTimes(1)
  })

  it('calls onClose from the main entry, and instead of going back from a navigator entry', () => {
    const onClose = jest.fn()
    const core = render(
      <SharedTransitionProvider>
        <CoreZoomScreen id="pin-1" onClose={onClose} overlay={closeButton}>
          <Text>body</Text>
        </CoreZoomScreen>
      </SharedTransitionProvider>
    )
    fireEvent.press(core.getByText('close'))
    expect(onClose).toHaveBeenCalledTimes(1)
    core.unmount()

    const expo = render(
      <SharedTransitionProvider>
        <ZoomScreen id="pin-1" onClose={onClose} overlay={closeButton}>
          <Text>body</Text>
        </ZoomScreen>
      </SharedTransitionProvider>
    )
    fireEvent.press(expo.getByText('close'))
    expect(onClose).toHaveBeenCalledTimes(2)
    expect(mockRouter.back).not.toHaveBeenCalled()
  })

  it('shares its state with the components inside it', () => {
    let state: ReturnType<typeof useZoomScreen> | null = null
    function Probe() {
      state = useZoomScreen()
      return null
    }
    render(
      <SharedTransitionProvider>
        <ZoomScreen id="pin-7">
          <ZoomScreen.DragArea>
            <Probe />
          </ZoomScreen.DragArea>
        </ZoomScreen>
      </SharedTransitionProvider>
    )
    expect(state!.id).toBe('pin-7')
    expect(state!.scrollEnabled).toBe(true)
    expect(typeof state!.close).toBe('function')
  })

  it('says so when a part is rendered outside a ZoomScreen', () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    expect(() =>
      render(
        <ZoomScreen.Hero>
          <Text>hero</Text>
        </ZoomScreen.Hero>
      )
    ).toThrow(/inside a <ZoomScreen>/)
  })
})
