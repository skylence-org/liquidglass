import { endSweep } from '@skylence-ai/liquidglass/page-effects'
import { afterEach, beforeEach, describe, expect, it, onTestFinished } from 'vite-plus/test'

import { FREEZE } from '../../core/src/page-effects/sweep-dom.ts'
import { sweepNavigate } from '../src/index.ts'
import { frames } from './support.ts'

/** A promise that stays pending until `release` is called. */
const held = (): { promise: Promise<void>; release: () => void } => {
  let settle: (() => void) | undefined
  const promise = new Promise<void>((resolve) => {
    settle = resolve
  })
  return {
    promise,
    release: () => {
      settle?.()
    },
  }
}

/**
 * A sweep lets go of a route that is not there after FREEZE ms, inside a transition that paints no frame: held for
 * this test, so the transition's callback settles when the router does, however slow the machine is, or not at all.
 */
function holdFreeze(): void {
  const real = window.setTimeout
  window.setTimeout = ((run: TimerHandler, ms?: number): number =>
    ms === FREEZE ? 0 : real(run, ms)) as typeof window.setTimeout
  onTestFinished(() => {
    window.setTimeout = real
  })
}

/** Lets every promise that can settle do so, with no wait on the clock (and no frame: a transition paints none). */
const flush = (): Promise<void> =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 0)
  })

let button: HTMLButtonElement | null = null
let startViewTransition: typeof document.startViewTransition
/** What the router and the route did, in order, and when the callback of the view transition settled. */
const events: string[] = []
let settledAt = 0
let routedAt = Infinity

/** A router that is done when `done` has settled. */
const routerTaking = (done: Promise<void> = Promise.resolve()) => ({
  async push(to: string): Promise<void> {
    events.push('push ' + to)
    await done
    routedAt = performance.now()
    events.push('routed')
  },
})
const router = routerTaking()

beforeEach(() => {
  button = document.createElement('button')
  button.textContent = 'go'
  document.body.append(button)
  events.length = 0
  settledAt = 0
  routedAt = Infinity
  startViewTransition = document.startViewTransition.bind(document)
  // Records when the callback that changes the page settles.
  document.startViewTransition = ((update?: ViewTransitionUpdateCallback) =>
    startViewTransition(async () => {
      await update?.()
      settledAt = performance.now()
    })) as typeof document.startViewTransition
})

afterEach(async () => {
  endSweep()
  document.startViewTransition = startViewTransition
  button?.remove()
  button = null
  await frames(2)
})

const control = (): HTMLButtonElement => {
  if (button === null) throw new Error('no control')
  return button
}

describe('sweepNavigate', () => {
  it('pushes inside the transition, and lets it take its picture once the router is done', async () => {
    holdFreeze()
    const routing = held()
    expect(await sweepNavigate(routerTaking(routing.promise), '/next', control())).toBe(true)
    // Not before the wave starts: the page is still the page it was.
    expect(events).toEqual([])
    await expect.poll(() => events, { timeout: 15_000 }).toEqual(['push /next'])
    await flush()
    expect(settledAt).toBe(0)
    routing.release()
    await expect.poll(() => settledAt, { timeout: 5000 }).toBeGreaterThan(0)
    expect(events).toEqual(['push /next', 'routed'])
    expect(settledAt).toBeGreaterThanOrEqual(routedAt)
    await expect.poll(() => document.documentElement.dataset['sweep'], { timeout: 30_000 }).toBeUndefined()
    expect(events.filter((event) => event.startsWith('push'))).toEqual(['push /next'])
  })

  it('arms the hook of the framework before the push, and waits for it', async () => {
    holdFreeze()
    const commit = held()
    expect(
      await sweepNavigate(router, '/next', control(), {
        committed: async () => {
          events.push('armed')
          await commit.promise
          events.push('committed')
        },
      }),
    ).toBe(true)
    await expect.poll(() => events, { timeout: 15_000 }).toEqual(['armed', 'push /next', 'routed'])
    await flush()
    expect(settledAt).toBe(0)
    commit.release()
    await expect.poll(() => settledAt, { timeout: 5000 }).toBeGreaterThan(0)
    expect(events).toEqual(['armed', 'push /next', 'routed', 'committed'])
    await expect.poll(() => document.documentElement.dataset['sweep'], { timeout: 30_000 }).toBeUndefined()
  })

  it('pushes when the sweep ends before it has turned the page', async () => {
    const { promise: ready, release } = held()
    expect(await sweepNavigate(router, '/next', control(), { ready })).toBe(true)
    expect(events).toEqual([])
    // A page that hides, or endSweep: the page was asked to turn, and does, once its work is done.
    endSweep()
    await frames(3)
    expect(events).toEqual([])
    release()
    await expect.poll(() => events, { timeout: 5000 }).toEqual(['push /next', 'routed'])
    await frames(3)
    expect(events.filter((event) => event.startsWith('push'))).toEqual(['push /next'])
  })

  it('does not push when the route has changed since it was asked for', async () => {
    const { promise: ready, release } = held()
    const current: { value: unknown } = { value: { path: '/' } }
    expect(await sweepNavigate({ ...router, currentRoute: current }, '/next', control(), { ready })).toBe(true)
    endSweep()
    // The user went somewhere else meanwhile (a plain navigation): the deferred push is stale.
    current.value = { path: '/other' }
    release()
    await frames(3)
    expect(events).toEqual([])
  })

  it('pushes at once where no sweep can play', async () => {
    Reflect.set(Document.prototype, 'startViewTransition', undefined)
    Reflect.deleteProperty(document, 'startViewTransition')
    try {
      expect(await sweepNavigate(router, '/plain', control())).toBe(false)
      expect(events).toEqual(['push /plain', 'routed'])
    } finally {
      Reflect.set(Document.prototype, 'startViewTransition', startViewTransition)
    }
  })
})
