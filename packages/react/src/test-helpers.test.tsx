import { describe, expect, it } from 'vite-plus/test'

import { byHand, onClock } from './test-helpers.ts'

// What the page has before any test fakes it (kept to be compared with, never called unbound).
// oxlint-disable-next-line typescript/unbound-method
const { requestAnimationFrame: ask, cancelAnimationFrame: cancel } = window

describe('the clock and the frames a test runs by hand', () => {
  it('give each frame an id of its own, and a cancel takes back the frame it was given and no other', () => {
    const hand = byHand()
    try {
      const ran: string[] = []
      const first = requestAnimationFrame(() => {
        ran.push('first')
      })
      const second = requestAnimationFrame(() => {
        ran.push('second')
      })
      expect(first).not.toBe(second)
      cancelAnimationFrame(first)
      hand.step()
      expect(ran).toEqual(['second'])
    } finally {
      hand.stop()
    }
  })

  it('byHand: a test that never stops it leaves the frames faked ...', () => {
    byHand()
    expect(window.requestAnimationFrame).not.toBe(ask)
    expect(window.cancelAnimationFrame).not.toBe(cancel)
  })

  it('... and the next test has the page frames back', () => {
    expect(window.requestAnimationFrame).toBe(ask)
    expect(window.cancelAnimationFrame).toBe(cancel)
  })

  it('onClock: a test that never stops it leaves the clock and the frames faked ...', () => {
    onClock()
    expect(window.requestAnimationFrame).not.toBe(ask)
    expect(Object.hasOwn(performance, 'now')).toBe(true)
  })

  it('... and the next test has the page clock and frames back', () => {
    expect(window.requestAnimationFrame).toBe(ask)
    expect(window.cancelAnimationFrame).toBe(cancel)
    expect(Object.hasOwn(performance, 'now')).toBe(false)
  })

  it('a clock over frames by hand: a test that stops neither leaves both faked ...', () => {
    byHand()
    onClock()
    expect(window.requestAnimationFrame).not.toBe(ask)
  })

  it('... and the next test has the page frames back, not the frames by hand', () => {
    expect(window.requestAnimationFrame).toBe(ask)
    expect(window.cancelAnimationFrame).toBe(cancel)
  })

  it("a stop given twice (the test's own, then the afterEach) is harmless", () => {
    const clock = onClock()
    clock.stop()
    clock.stop()
    expect(window.requestAnimationFrame).toBe(ask)
  })
})
