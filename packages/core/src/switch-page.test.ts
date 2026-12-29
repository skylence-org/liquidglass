import { afterEach, describe, expect, it, vi } from 'vite-plus/test'

import { watchScreen } from './switch-page.ts'

type Entries = { isIntersecting: boolean }[]

/** Stands in for the observers: keeps the callbacks it was given, in the order they were made (the IntersectionObserver first). */
class Observer {
  static made: ((entries: Entries) => void)[] = []
  constructor(callback: (entries: Entries) => void) {
    Observer.made.push(callback)
  }
  observe(): void {}
  disconnect(): void {}
}

/** Watches an element and gives what `changed` was told, once the browser has batched `entries`. */
function heard(entries: Entries): (boolean | null)[] {
  Observer.made = []
  vi.stubGlobal('IntersectionObserver', Observer)
  vi.stubGlobal('MutationObserver', Observer)
  const calls: (boolean | null)[] = []
  const defaultView = { matchMedia: () => new EventTarget() }
  const element = { ownerDocument: { documentElement: {}, body: {}, defaultView } } as unknown as Element
  const stop = watchScreen(element, (visible) => {
    calls.push(visible)
  })
  Observer.made[0]?.(entries)
  stop()
  return calls
}

afterEach(() => {
  vi.unstubAllGlobals()
  Observer.made = []
})

describe('watching a canvas come on screen and leave it (their #30)', () => {
  it('hears every entry a browser batches, in order, so that the last one wins', () => {
    // Scrolled into view and out again before the callback ran: the observer reports both, the newest last.
    expect(heard([{ isIntersecting: true }, { isIntersecting: false }])).toEqual([true, false])
    expect(heard([{ isIntersecting: false }, { isIntersecting: true }])).toEqual([false, true])
  })
})
