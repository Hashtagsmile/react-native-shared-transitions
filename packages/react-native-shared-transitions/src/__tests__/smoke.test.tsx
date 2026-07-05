import React from 'react'
import { Text } from 'react-native'
import { render } from '@testing-library/react-native'
import { SharedTransitionProvider, SharedElement, useSharedTransition } from '../index'

describe('react-native-shared-transitions', () => {
  it('renders children inside the provider and shared element', () => {
    const { getByText } = render(
      <SharedTransitionProvider>
        <SharedElement id="pin-1">
          <Text>hello</Text>
        </SharedElement>
      </SharedTransitionProvider>
    )
    expect(getByText('hello')).toBeTruthy()
  })

  it('exposes a stable imperative API', () => {
    let api: ReturnType<typeof useSharedTransition> | null = null
    function Probe() {
      api = useSharedTransition()
      return null
    }
    render(
      <SharedTransitionProvider>
        <Probe />
      </SharedTransitionProvider>
    )
    expect(typeof api!.begin).toBe('function')
    expect(typeof api!.dismiss).toBe('function')
    expect(typeof api!.isActive).toBe('function')
    expect(api!.isActive('pin-1')).toBe(false)
  })
})
