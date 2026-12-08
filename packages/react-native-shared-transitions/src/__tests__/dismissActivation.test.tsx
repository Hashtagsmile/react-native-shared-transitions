import React from 'react'
import { render } from '@testing-library/react-native'
import { SharedTransitionProvider, useSharedElementDismiss } from '../index'
import { dismissActivation, DISMISS_ACTIVATION_SLOP as SLOP } from '../internal/dismissActivation'

describe('dismissActivation', () => {
  it('waits while the finger is inside the slop', () => {
    expect(dismissActivation(0, 0, 0, SLOP)).toBe('wait')
    expect(dismissActivation(3, SLOP, 0, SLOP)).toBe('wait')
    expect(dismissActivation(-SLOP, -SLOP, 0, SLOP)).toBe('wait')
  })

  it('takes a downward drag when the content is at the top', () => {
    expect(dismissActivation(0, SLOP + 1, 0, SLOP)).toBe('activate')
    expect(dismissActivation(5, SLOP + 1, 0, SLOP)).toBe('activate')
  })

  it('leaves a downward drag to the scroll view when it is scrolled down', () => {
    expect(dismissActivation(0, SLOP + 1, 40, SLOP)).toBe('fail')
  })

  it('leaves upward and sideways drags to the scroll view', () => {
    expect(dismissActivation(0, -(SLOP + 1), 0, SLOP)).toBe('fail')
    expect(dismissActivation(SLOP + 1, 2, 0, SLOP)).toBe('fail')
    expect(dismissActivation(-(SLOP + 1), 2, 0, SLOP)).toBe('fail')
  })

  it('calls a mostly-vertical diagonal drag vertical', () => {
    expect(dismissActivation(SLOP + 1, SLOP + 5, 0, SLOP)).toBe('activate')
  })
})

describe('useSharedElementDismiss', () => {
  it('returns the hero gesture, the scroll view gesture and scroll handler, and a content style', () => {
    let result: ReturnType<typeof useSharedElementDismiss> | null = null
    function Probe() {
      result = useSharedElementDismiss('pin-1')
      return null
    }
    render(
      <SharedTransitionProvider>
        <Probe />
      </SharedTransitionProvider>
    )
    expect(result!.gesture).toBeDefined()
    expect(result!.scrollGesture).toBeDefined()
    expect(result!.scrollHandler).toBeDefined()
    expect(result!.contentStyle).toEqual({ opacity: 1 })
  })

  it('returns a plain scroll function for lists that call onScroll themselves', () => {
    let result: ReturnType<typeof useSharedElementDismiss> | null = null
    function Probe() {
      result = useSharedElementDismiss('pin-1')
      return null
    }
    render(
      <SharedTransitionProvider>
        <Probe />
      </SharedTransitionProvider>
    )
    // FlashList and FlatList call `onScroll(event)` from JS.
    expect(typeof result!.onScroll).toBe('function')
    const event = { nativeEvent: { contentOffset: { x: 0, y: 40 } } }
    expect(() => result!.onScroll(event as never)).not.toThrow()
  })

  it('leaves a back press alone when no morph is open', () => {
    const onClose = jest.fn()
    let withClose: ReturnType<typeof useSharedElementDismiss> | null = null
    let withoutClose: ReturnType<typeof useSharedElementDismiss> | null = null
    function Probe() {
      withClose = useSharedElementDismiss('pin-1', { onClose })
      withoutClose = useSharedElementDismiss('pin-2')
      return null
    }
    render(
      <SharedTransitionProvider>
        <Probe />
      </SharedTransitionProvider>
    )
    expect(withClose!.handleBackPress()).toBe(false)
    expect(withoutClose!.handleBackPress()).toBe(false)
    expect(onClose).not.toHaveBeenCalled()
  })
})
