import React from 'react'
import { Text } from 'react-native'
import { act, render } from '@testing-library/react-native'
import { SharedElement, SharedTransitionProvider, useSharedTransition } from '../index'

// A started transition waits up to 800 ms for its destination; fake timers keep
// that timeout from outliving the test.
beforeEach(() => jest.useFakeTimers())
afterEach(() => {
  jest.clearAllTimers()
  jest.useRealTimers()
  jest.restoreAllMocks()
})

// Mounts a card and starts a transition from it: the busiest moment for logs.
function mountAndBegin(debug: boolean) {
  let begin: ((id: string) => void) | null = null
  function Probe() {
    begin = useSharedTransition().begin
    return null
  }
  render(
    <SharedTransitionProvider debug={debug}>
      <Probe />
      <SharedElement id="pin-1">
        <Text>card</Text>
      </SharedElement>
    </SharedTransitionProvider>
  )
  act(() => begin!('pin-1'))
}

describe('engine logging', () => {
  it('stays quiet without debug', () => {
    const log = jest.spyOn(console, 'log').mockImplementation(() => {})
    mountAndBegin(false)
    expect(log).not.toHaveBeenCalled()
  })

  it('logs engine events with debug on', () => {
    const log = jest.spyOn(console, 'log').mockImplementation(() => {})
    mountAndBegin(true)
    expect(log).toHaveBeenCalledWith(expect.stringContaining('[RNST] SharedElement "pin-1" mounted'))
    expect(log).toHaveBeenCalledWith(expect.stringContaining('[RNST] begin("pin-1") called'))
  })

  it('warns once about elements with no provider', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    render(
      <>
        <SharedElement id="pin-1">
          <Text>one</Text>
        </SharedElement>
        <SharedElement id="pin-2">
          <Text>two</Text>
        </SharedElement>
      </>
    )
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('no <SharedTransitionProvider>'))
  })
})
