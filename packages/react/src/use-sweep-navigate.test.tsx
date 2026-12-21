import { endSweep } from '@skylence-ai/liquidglass/page-effects'
import { createElement, useState } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, onTestFinished } from 'vite-plus/test'

import { FREEZE } from '../../core/src/page-effects/sweep-dom.ts'
import { frames } from './test-helpers.ts'
import { useSweepNavigate } from './use-sweep-navigate.ts'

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
 * this test, so the transition's callback settles when the route does, however slow the machine is, or not at all.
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

type Api = {
  go: ReturnType<typeof useSweepNavigate>
  setPath: (path: string) => void
  button: HTMLButtonElement | null
}
let api: Api | null = null
let root: Root | null = null
let host: HTMLElement | null = null
const navigated: string[] = []
/** When the callback a view transition was given settled, and when the route committed (performance.now()). */
let settledAt = 0
let committedAt = Infinity
let startViewTransition: typeof document.startViewTransition

function App() {
  const [path, setPath] = useState('/')
  const go = useSweepNavigate((href) => {
    navigated.push(href)
  }, path)
  api = { go, setPath, button: null }
  return createElement(
    'button',
    {
      ref: (node: HTMLButtonElement | null) => {
        if (api !== null) api.button = node
      },
    },
    'go',
  )
}

const route = (path: string): void => {
  flushSync(() => {
    api?.setPath(path)
  })
  committedAt = performance.now()
}

const go = (href: string, options?: Parameters<Api['go']>[2]): Promise<boolean> => {
  const button = api?.button
  if (api === undefined || api === null || button === null || button === undefined) throw new Error('not rendered')
  return api.go(href, button, options)
}

beforeEach(async () => {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  flushSync(() => {
    root?.render(createElement(App))
  })
  await frames()
  navigated.length = 0
  settledAt = 0
  committedAt = Infinity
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
  root?.unmount()
  host?.remove()
  root = null
  host = null
  api = null
  await frames(2)
})

describe('useSweepNavigate', () => {
  it('navigates inside the transition and lets it take its picture once the route has committed', async () => {
    holdFreeze()
    expect(await go('/next')).toBe(true)
    // Not before the wave starts: the page is still the page it was.
    expect(navigated).toEqual([])
    await expect.poll(() => navigated, { timeout: 15_000 }).toEqual(['/next'])
    // The router has been asked; the route has not committed, and the callback has not settled.
    await flush()
    expect(settledAt).toBe(0)
    route('/next')
    await expect.poll(() => settledAt, { timeout: 5000 }).toBeGreaterThan(0)
    expect(settledAt).toBeGreaterThanOrEqual(committedAt)
    await expect.poll(() => document.documentElement.dataset['sweep'], { timeout: 30_000 }).toBeUndefined()
    expect(navigated).toEqual(['/next'])
  })

  it('lets the transition go on when the route takes the component that asked away with it', async () => {
    // (A short wave: the sweep waits for a page that never settles for 4 s at most.)
    expect(await go('/next', { tune: { run: 400, gather: 300, release: 300 } })).toBe(true)
    await expect.poll(() => navigated, { timeout: 15_000 }).toEqual(['/next'])
    // The new route is committed, and the page that asked is not on it.
    root?.unmount()
    const gone = performance.now()
    await expect.poll(() => document.documentElement.dataset['sweep'], { timeout: 30_000 }).toBeUndefined()
    await expect.poll(() => document.querySelectorAll('canvas[data-sweep-band]').length, { timeout: 30_000 }).toBe(0)
    // Not held for the 4 s a page that never settles is waited for, on top of the wave's own 3.5 s.
    expect(performance.now() - gone).toBeLessThan(5500)
  })

  it('does not wait for a commit that will not come when the route is the one the page is on', async () => {
    // With the sweep's own limit held, only the hook can let the callback settle: at once, or never.
    holdFreeze()
    expect(await go('/', {})).toBe(true)
    await expect.poll(() => navigated, { timeout: 15_000 }).toEqual(['/'])
    await expect.poll(() => settledAt, { timeout: 5000 }).toBeGreaterThan(0)
  })

  it('navigates when the sweep ends before it has turned the page', async () => {
    const { promise: ready, release } = held()
    expect(await go('/next', { ready })).toBe(true)
    expect(navigated).toEqual([])
    // A page that hides, or endSweep: the page was asked to turn, and does, once its work is done.
    endSweep()
    await frames(3)
    expect(navigated).toEqual([])
    release()
    await expect.poll(() => navigated, { timeout: 5000 }).toEqual(['/next'])
    await frames(3)
    expect(navigated).toEqual(['/next'])
  })

  it('does not navigate when the component has gone before the page was to turn, and does not hold the sweep', async () => {
    const { promise: ready, release } = held()
    expect(await go('/next', { ready, tune: { run: 400, gather: 300, release: 300 } })).toBe(true)
    // The user took another link: the component is gone before the wave has started.
    root?.unmount()
    release()
    await expect.poll(() => settledAt, { timeout: 15_000 }).toBeGreaterThan(0)
    expect(navigated).toEqual([])
    await expect.poll(() => document.documentElement.dataset['sweep'], { timeout: 30_000 }).toBeUndefined()
  })

  it('does not navigate when the route has changed since it was asked for', async () => {
    const { promise: ready, release } = held()
    expect(await go('/next', { ready })).toBe(true)
    endSweep()
    // The user went somewhere else meanwhile (a plain navigation): the deferred one is stale.
    route('/other')
    release()
    await frames(3)
    expect(navigated).toEqual([])
  })

  it('navigates at once where no sweep can play', async () => {
    // (Without view transitions nothing plays.)
    Reflect.deleteProperty(document, 'startViewTransition')
    Reflect.set(Document.prototype, 'startViewTransition', undefined)
    try {
      expect(await go('/plain')).toBe(false)
      expect(navigated).toEqual(['/plain'])
    } finally {
      Reflect.deleteProperty(Document.prototype, 'startViewTransition')
      Reflect.set(Document.prototype, 'startViewTransition', startViewTransition)
    }
  })
})
