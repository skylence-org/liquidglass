import { endSweep } from '@skylence-ai/liquidglass/page-effects'
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test'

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

const wait = (ms: number): Promise<void> =>
  new Promise<void>((resolve) => {
    // real-time: the sweep's own timers; follow-up: step them by hand (#113)
    setTimeout(resolve, ms)
  })

let button: HTMLButtonElement | null = null
let startViewTransition: typeof document.startViewTransition
/** What the router and the route did, in order, and when the callback of the view transition settled. */
const events: string[] = []
let settledAt = 0
let routedAt = Infinity

const routerTaking = (ms: number) => ({
  async push(to: string): Promise<void> {
    events.push('push ' + to)
    await wait(ms)
    routedAt = performance.now()
    events.push('routed')
  },
})
const router = routerTaking(80)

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
    expect(await sweepNavigate(router, '/next', control())).toBe(true)
    // Not before the wave starts: the page is still the page it was.
    expect(events).toEqual([])
    await expect.poll(() => settledAt, { timeout: 15_000 }).toBeGreaterThan(0)
    expect(events).toEqual(['push /next', 'routed'])
    expect(settledAt).toBeGreaterThanOrEqual(routedAt)
    await expect.poll(() => document.documentElement.dataset['sweep'], { timeout: 30_000 }).toBeUndefined()
    expect(events.filter((event) => event.startsWith('push'))).toEqual(['push /next'])
  })

  it('arms the hook of the framework before the push, and waits for it', async () => {
    expect(
      await sweepNavigate(routerTaking(0), '/next', control(), {
        committed: async () => {
          events.push('armed')
          await wait(120)
          events.push('committed')
        },
      }),
    ).toBe(true)
    await expect.poll(() => settledAt, { timeout: 15_000 }).toBeGreaterThan(0)
    expect(events).toEqual(['armed', 'push /next', 'routed', 'committed'])
    await expect.poll(() => document.documentElement.dataset['sweep'], { timeout: 30_000 }).toBeUndefined()
  })

  it('pushes when the sweep ends before it has turned the page', async () => {
    const { promise: ready, release } = held()
    expect(await sweepNavigate(router, '/next', control(), { ready })).toBe(true)
    expect(events).toEqual([])
    // A page that hides, or endSweep: the page was asked to turn, and does, once its work is done.
    endSweep()
    await wait(300)
    expect(events).toEqual([])
    release()
    await expect.poll(() => events, { timeout: 5000 }).toEqual(['push /next', 'routed'])
    await wait(300)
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
    await wait(300)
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
