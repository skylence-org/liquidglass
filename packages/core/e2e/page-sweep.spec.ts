import { expect, test, type Page } from '@playwright/test'

import { frames, pixel } from './backdrop-page.ts'
import { stateOf } from './gl-state.ts'
import { mountEffects, type EffectsWindow } from './page-effects.ts'

// The page effects export (sweepPage): the page turns behind a wave (or, without WebGL2, a band), inside a
// view transition. The test page (page-effects.ts) is black left of x = 500 and white right of it; `change`
// paints the black part red.

type Context = { kind: string; gl: WebGLRenderingContext | WebGL2RenderingContext; canvas: unknown }
type SweepWindow = EffectsWindow & {
  all: Context[]
  vt: { calls: number; finished: number; inside: boolean }
  changes: boolean[]
  release?: () => void
  fail?: (reason: unknown) => void
  /** The page has changed (see `slow`). */
  changed?: () => void
  bitmaps: number
  /** How many of the held pictures were made (see holdBitmaps). */
  settled: number
  releaseBitmaps: (stop?: boolean) => void
  /** How many capture listeners for the events that end a transition (pointerdown, wheel, keydown) are on the window. */
  inputs: () => number
  /** Unhandled promise rejections the page saw. */
  rejections: number
}

type Sweep = {
  from?: 'top' | 'bottom' | 'left' | 'right' | 'center'
  /** How far the lean reaches (CSS px). */
  span?: number
  tune?: Record<string, unknown>
  /** The work: settled at once ('now'), held until `release` ('held'), or rejected at once ('fails'). */
  work?: 'now' | 'held' | 'fails'
  /** The page has not changed when `change` returns, but once `changed` is called: a promise that settles then. */
  slow?: true
}

/**
 * The page's `createImageBitmap` for the sweep's picture (an ImageData), held: it is made when the test says
 * (`releaseBitmaps`), so the sweep can be ended while it waits and no timer decides how long that is. `settled` counts
 * the pictures made. `releaseBitmaps(true)` also lets every later one through at once.
 */
function holdBitmaps(): void {
  const w = window as unknown as SweepWindow
  w.bitmaps = 0
  w.settled = 0
  let holding = true
  const held: (() => void)[] = []
  const make = window.createImageBitmap.bind(window)
  const counted = (): void => {
    w.settled++
  }
  window.createImageBitmap = (...args: unknown[]) => {
    const picture = (): Promise<ImageBitmap> => {
      const made = make(...(args as [ImageBitmapSource]))
      made.then(counted, counted)
      return made
    }
    if (!holding || !(args[0] instanceof ImageData)) return picture()
    w.bitmaps++
    return new Promise<ImageBitmap>((resolve) => {
      held.push(() => {
        resolve(picture())
      })
    })
  }
  w.releaseBitmaps = (stop = false) => {
    if (stop) holding = false
    for (const release of held.splice(0)) release()
  }
}

/** Every WebGL context the page is given and every view transition it starts, and which of them runs `change`. */
const instrument = async (page: Page): Promise<void> => {
  await page.addInitScript(() => {
    const w = window as unknown as SweepWindow
    w.all = []
    w.changes = []
    w.vt = { calls: 0, finished: 0, inside: false }
    for (const type of typeof OffscreenCanvas === 'undefined'
      ? [HTMLCanvasElement]
      : [HTMLCanvasElement, OffscreenCanvas]) {
      const proto = type.prototype as { getContext: (this: unknown, ...args: unknown[]) => unknown }
      const original = proto.getContext
      proto.getContext = function (this: unknown, ...args: unknown[]) {
        const context = original.apply(this, args)
        // (A context asked for again is the same one.)
        if ((args[0] === 'webgl2' || args[0] === 'webgl') && context !== null && !w.all.some((c) => c.gl === context))
          w.all.push({ kind: args[0], gl: context as WebGL2RenderingContext, canvas: this })
        return context
      }
    }
    if (typeof document.startViewTransition === 'function') {
      const start = document.startViewTransition.bind(document)
      document.startViewTransition = ((update?: () => unknown) => {
        w.vt.calls++
        const vt = start(async () => {
          w.vt.inside = true
          try {
            await update?.()
          } finally {
            w.vt.inside = false
          }
        })
        const done = (): void => {
          w.vt.finished++
        }
        vt.finished.then(done, done)
        return vt
      }) as typeof document.startViewTransition
    }
  })
}

const mount = async (page: Page, snapshot = false): Promise<void> => {
  await instrument(page)
  await mountEffects(page, snapshot)
}

/** Starts a sweep from the middle of the page; whether it plays. */
const sweep = (page: Page, options: Sweep = {}): Promise<boolean> =>
  page.evaluate((o) => {
    const w = window as unknown as SweepWindow
    const work =
      o.work === 'held'
        ? new Promise<void>((resolve, reject) => {
            w.release = resolve
            w.fail = reject
          })
        : o.work === 'fails'
          ? Promise.reject(new Error('the work failed'))
          : Promise.resolve()
    return w.fx.sweepPage({
      at: { x: 400, y: 300 },
      ...(o.from === undefined ? {} : { from: o.from }),
      ...(o.span === undefined ? {} : { span: o.span }),
      ...(o.tune === undefined ? {} : { tune: o.tune }),
      work,
      change: () => {
        w.changes.push(w.vt.inside)
        const dark = document.querySelector<HTMLElement>('#dark')
        if (dark !== null) dark.style.background = '#f00'
        return o.slow === undefined
          ? undefined
          : new Promise<void>((resolve) => {
              w.changed = resolve
            })
      },
    })
  }, options)

/** Waits for a sweep to begin (the root is marked while its transition is up) and to be over (its canvas is gone). */
const begun = (page: Page): Promise<unknown> =>
  page.waitForFunction(() => document.documentElement.dataset['sweep'] !== undefined, undefined, { timeout: 15_000 })
const over = async (page: Page): Promise<void> => {
  // The transition ends once the old page is gone; the wave goes on a little after it.
  await page.waitForFunction(
    () =>
      document.documentElement.dataset['sweep'] === undefined &&
      document.querySelector('canvas[data-sweep-band]') === null,
    undefined,
    { timeout: 30_000 },
  )
  await frames(page, 2)
}
const played = async (page: Page): Promise<void> => {
  await begun(page)
  await over(page)
}

/** The sweep's own contexts that are still alive: made by the page after `from` contexts, and not lost. */
const alive = (page: Page, from: number): Promise<number> =>
  page.evaluate(
    (n) => (window as unknown as SweepWindow).all.slice(n).filter((c) => !c.gl.isContextLost()).length,
    from,
  )
const made = (page: Page): Promise<number> => page.evaluate(() => (window as unknown as SweepWindow).all.length)
const changes = (page: Page): Promise<boolean[]> => page.evaluate(() => [...(window as unknown as SweepWindow).changes])
const layers = (page: Page): Promise<number> =>
  page.evaluate(() => document.querySelectorAll('canvas[data-sweep-band], style[data-sweep-cut]').length)
/** A glass over the page's four-colour canvas: the renderer of the page, and its one context. */
const glass = async (page: Page): Promise<void> => {
  await page.evaluate(() => {
    const w = window as unknown as EffectsWindow
    const element = document.querySelector<HTMLElement>('#glass')
    const source = document.querySelector<HTMLCanvasElement>('#scene')
    if (element === null || source === null) throw new Error('missing element')
    w.glass = w.lg.createGlass(element, { backdrop: source })
  })
  await page.waitForSelector('#glass[data-glass-tier="webgl2"]')
  await frames(page, 6)
}
/** The GL state of the glass's context (the first the page was given), whatever contexts came after. */
const glassState = async (page: Page): Promise<Record<string, unknown>> => {
  await page.evaluate(() => {
    const w = window as unknown as SweepWindow
    w.gl = w.all[0]?.gl as WebGL2RenderingContext
  })
  return stateOf(page)
}
/** The glass drawn again from its backdrop, twice: what its draws leave the context in is what the state test compares with (its first draws leave other bindings than the ones after). */
const redrawOnce = async (page: Page): Promise<void> => {
  await page.evaluate(() => {
    const w = window as unknown as EffectsWindow
    const source = document.querySelector<HTMLCanvasElement>('#scene')
    if (source === null) throw new Error('missing element')
    w.lg.redrawBackdrop(source)
  })
  await frames(page, 6)
}
const redraw = async (page: Page): Promise<void> => {
  await redrawOnce(page)
  await redrawOnce(page)
}
const red = async (page: Page): Promise<boolean> => ((await pixel(page, 100, 300))[0] ?? 0) > 200
/** The tab goes to the background: `document.hidden` is true and the page says so. */
const hide = (page: Page): Promise<void> =>
  page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
const show = (page: Page): Promise<void> =>
  page.evaluate(() => {
    Reflect.deleteProperty(document, 'hidden')
  })
const waves = (page: Page): Promise<number> =>
  page.evaluate(() => document.querySelectorAll('canvas[data-sweep-wave]').length)

test.describe('a wave', () => {
  test.setTimeout(90_000)

  test('turns the page inside a view transition, once, and gives its context back', async ({ page }) => {
    await mount(page)
    const glassClip = { x: 640, y: 440, width: 120, height: 120 }
    await glass(page)
    const before = await made(page)
    const glassBefore = await page.screenshot({ clip: glassClip })
    expect(await red(page)).toBe(false)
    expect(await sweep(page, { from: 'bottom' })).toBe(true)
    await played(page)
    // Once, inside the transition's update callback, which the page started once.
    expect(await changes(page)).toEqual([true])
    expect(await page.evaluate(() => (window as unknown as SweepWindow).vt.calls)).toBe(1)
    expect(await red(page)).toBe(true)
    // One context of its own, lost; no canvas or sheet of the sweep's left; the root is the page's again.
    expect(await made(page)).toBe(before + 1)
    expect(await alive(page, before)).toBe(0)
    expect(await layers(page)).toBe(0)
    expect(await page.evaluate(() => document.querySelectorAll('[data-sweep-unnamed]').length)).toBe(0)
    // The glass's own context was not touched: it is alive and draws what it drew.
    expect(await page.evaluate(() => (window as unknown as SweepWindow).all[0]?.gl.isContextLost())).toBe(false)
    expect((await page.screenshot({ clip: glassClip })).equals(glassBefore)).toBe(true)
  })

  test('draws while it crosses: the page is not what it was', async ({ page }) => {
    await mount(page)
    const clip = { x: 0, y: 0, width: 800, height: 600 }
    const still = await page.screenshot({ clip })
    // A change that shows nothing: what differs on the screen is the wave. It takes a minute to cross, so it is there
    // for as long as the test looks, and the test ends it.
    await page.evaluate(() => {
      const w = window as unknown as SweepWindow
      w.fx.sweepPage({
        at: { x: 400, y: 300 },
        from: 'bottom',
        tune: { wave: { travel: 60 } },
        work: Promise.resolve(),
        change: () => {
          w.changes.push(w.vt.inside)
        },
      })
    })
    await begun(page)
    await expect.poll(async () => (await page.screenshot({ clip })).equals(still), { timeout: 15_000 }).toBe(false)
    await page.evaluate(() => {
      ;(window as unknown as EffectsWindow).fx.endSweep()
    })
    await over(page)
    expect((await page.screenshot({ clip })).equals(still)).toBe(true)
  })

  // As it is, and with no lean and no beat: then the page is pictured as the action is done, and not two seconds after.
  // (The letters of a long label come in for longer than the spinner does: the page waits for them, not for it alone.)
  const bare = { tune: { drag: 0, beat: 0 } }
  for (const [how, turn, pending] of [
    ['', true, 'working'],
    [', with no lean before it', bare, 'working'],
    [', with no lean before it and a long label', bare, 'working on it, this may take a while'],
  ] as const)
    test(`an action button's pending label has come in when the page is pictured, also for an action done at once (#230)${how}`, async ({
      page,
    }) => {
      await mount(page)
      await page.evaluate(
        ([sweeps, pendingLabel]) => {
          const w = window as unknown as SweepWindow & { last?: string }
          const button = document.createElement('button')
          button.id = 'action'
          button.textContent = 'read the docs'
          document.body.append(button)
          w.lg.createActionButton(button, { tier: 'css', pendingLabel, onAction: () => null, sweep: sweeps })
          // The picture's canvas is sized as the picture is taken: how far its last letter has come in by then. The wave's is
          // the last one before the turn begins (the lean has pictures of its own before it). The letters go once the last of
          // them stands, and the label itself is there: that is all the way in, if they have played.
          let last = 'no picture'
          let seen = false
          const watch = new MutationObserver((records) => {
            const letters = button.querySelector('glass-letters')
            seen ||= letters !== null
            if (!records.some(({ target }) => target instanceof Element && target.matches('canvas[data-page-picture]')))
              return
            const letter = letters?.shadowRoot?.lastElementChild ?? null
            const gone = seen ? '1' : 'no letters'
            last = letter === null ? gone : getComputedStyle(letter).opacity
          })
          watch.observe(document.body, {
            subtree: true,
            childList: true,
            attributes: true,
            attributeFilter: ['width', 'height'],
          })
          const begins = new MutationObserver(() => {
            watch.disconnect()
            begins.disconnect()
            w.last = last
          })
          begins.observe(document.documentElement, { attributeFilter: ['data-sweep'] })
        },
        [turn, pending] as const,
      )
      // (The button loads the page effects; the page has them already.)
      await frames(page, 4)
      await page.focus('#action')
      await page.keyboard.press('Enter')
      const last = await page.waitForFunction(() => (window as unknown as { last?: string }).last)
      expect(Number(await last.jsonValue())).toBeGreaterThan(0.98)
      // (The page's own: while a picture is taken the page has a copy of the button too.)
      await expect(page.locator('body > #action')).toHaveAttribute('data-state', 'success')
    })

  test('an action button on a page that hides while its pending label comes in lands its success all the same (#230)', async ({
    page,
  }) => {
    await mount(page)
    await page.evaluate(() => {
      const button = document.createElement('button')
      button.id = 'action'
      button.textContent = 'read the docs'
      document.body.append(button)
      const { lg } = window as unknown as SweepWindow
      lg.createActionButton(button, { tier: 'css', pendingLabel: 'working', onAction: () => null, sweep: true })
    })
    await frames(page, 4)
    await page.evaluate(() => {
      const button = document.querySelector<HTMLElement>('body > #action')
      button?.click()
      // Held where it is, as on a hidden page: it never ends.
      const letters = [...(button?.querySelector('glass-letters')?.shadowRoot?.children ?? [])]
      if (letters.length === 0) throw new Error('no letters')
      const coming = [button, ...letters].flatMap((part) => part?.getAnimations({ subtree: true }) ?? [])
      for (const animation of coming) animation.pause()
    })
    await frames(page, 4)
    await expect(page.locator('body > #action')).toHaveAttribute('data-state', 'pending')
    await hide(page)
    await expect(page.locator('body > #action')).toHaveAttribute('data-state', 'success')
    expect(await waves(page)).toBe(0)
  })

  test('waits for the work, and nothing turns when the work fails', async ({ page }) => {
    await mount(page)
    expect(await sweep(page, { work: 'held' })).toBe(true)
    // Nothing is to happen while the work is held: thirty-six frames (about 600 ms on a fast machine), not a window in ms.
    await frames(page, 36)
    expect(await changes(page)).toEqual([])
    expect(await page.evaluate(() => document.documentElement.dataset['sweep'] !== undefined)).toBe(false)
    await page.evaluate(() => {
      ;(window as unknown as SweepWindow).release?.()
    })
    await played(page)
    expect(await changes(page)).toEqual([true])
    // A work that fails: the page is let go as it is, `change` is not called, and the next sweep plays.
    const before = await made(page)
    expect(await sweep(page, { work: 'fails' })).toBe(true)
    await page.waitForFunction(() => (window as unknown as SweepWindow).all.length > 0 && true)
    await frames(page, 3)
    expect(await changes(page)).toEqual([true])
    expect(await alive(page, before)).toBe(0)
    expect(await layers(page)).toBe(0)
    expect(await sweep(page)).toBe(true)
    await played(page)
    expect(await changes(page)).toEqual([true, true])
  })

  test('a page that takes longer to change than the transition waits for still turns, and the wave ends', async ({
    page,
  }) => {
    await mount(page)
    const before = await made(page)
    expect(await sweep(page, { slow: true })).toBe(true)
    // The page has changed only once the transition has stopped waiting for it (200 ms).
    await page.waitForFunction(() => {
      const w = window as unknown as SweepWindow
      if (w.changes.length === 0 || w.vt.inside) return false
      w.changed?.()
      return true
    })
    await over(page)
    expect(await changes(page)).toEqual([true])
    expect(await layers(page)).toBe(0)
    expect(await alive(page, before)).toBe(0)
    // Nothing is left playing: another can be asked for.
    expect(await sweep(page)).toBe(true)
    await played(page)
    expect(await changes(page)).toEqual([true, true])
  })

  for (const look of ['wave', 'band']) {
    test(`a page that never finishes changing does not hold the ${look} for ever: it goes on over what is there`, async ({
      page,
    }) => {
      await mount(page)
      // (The glass's renderer, which a lean draws with, is there before: it is not the sweep's.)
      await glass(page)
      const before = await made(page)
      expect(await sweep(page, { slow: true, tune: { look, gather: 300, run: 600, release: 300 } })).toBe(true)
      await played(page)
      expect(await changes(page)).toEqual([true])
      expect(await layers(page)).toBe(0)
      expect(await alive(page, before)).toBe(0)
      // Nothing is left playing: another can be asked for.
      expect(await sweep(page)).toBe(true)
      await played(page)
    })
  }

  test('one at a time: a second asked for while one plays does not play and does not turn the page', async ({
    page,
  }) => {
    await mount(page)
    expect(await sweep(page)).toBe(true)
    expect(await sweep(page)).toBe(false)
    const before = await made(page)
    await played(page)
    expect(await changes(page)).toEqual([true])
    // Never two of the wave's contexts at once, and none left.
    expect(await alive(page, 0)).toBeLessThanOrEqual(before)
    expect(await sweep(page)).toBe(true)
    await played(page)
    expect(await changes(page)).toEqual([true, true])
    expect(await alive(page, 0)).toBe(0)
  })

  test('endSweep takes it away at once, and so does a hidden page', async ({ page }) => {
    await mount(page)
    expect(await sweep(page)).toBe(true)
    await begun(page)
    await page.evaluate(() => {
      ;(window as unknown as EffectsWindow).fx.endSweep()
    })
    await page.waitForFunction(() => document.documentElement.dataset['sweep'] === undefined, undefined, {
      timeout: 5000,
    })
    expect(await alive(page, 0)).toBe(0)
    expect(await layers(page)).toBe(0)
    // The page turned once, whichever of the two (inside the transition or, if it had not started, outside it).
    expect(await changes(page)).toHaveLength(1)
    // The page can be turned again; and a page that goes away ends the sweep, and still turns.
    expect(await sweep(page)).toBe(true)
    await hide(page)
    await page.waitForFunction(() => document.querySelectorAll('canvas[data-sweep-band]').length === 0, undefined, {
      timeout: 5000,
    })
    expect(await alive(page, 0)).toBe(0)
    // Hidden before the wave turned: no canvas, no turn left over, and the page changed once, outside a transition.
    expect(await waves(page)).toBe(0)
    expect(await page.evaluate(() => document.documentElement.dataset['sweep'] !== undefined)).toBe(false)
    expect((await changes(page)).slice(1)).toEqual([false])
    expect(await red(page)).toBe(true)
    await show(page)
    await frames(page, 2)
    expect(await sweep(page)).toBe(true)
    await played(page)
    expect(await changes(page)).toHaveLength(3)
  })

  test('a hidden page before the wave turns turns the page once its work is done, once, outside the transition', async ({
    page,
  }) => {
    await mount(page)
    expect(await sweep(page, { work: 'held' })).toBe(true)
    await hide(page)
    // The work is still pending: the page is not turned before it.
    await frames(page, 6)
    expect(await changes(page)).toEqual([])
    expect(await waves(page)).toBe(0)
    expect(await alive(page, 0)).toBe(0)
    await page.evaluate(() => {
      ;(window as unknown as SweepWindow).release?.()
    })
    await expect.poll(() => changes(page)).toEqual([false])
    expect(await red(page)).toBe(true)
    await show(page)
    await frames(page, 4)
    expect(await changes(page)).toEqual([false])
    expect(await sweep(page)).toBe(true)
    await played(page)
    expect(await changes(page)).toEqual([false, true])
  })

  test('endSweep before the wave turns turns the page once its work is done, once; a work that failed does not', async ({
    page,
  }) => {
    await mount(page)
    expect(await sweep(page, { work: 'held' })).toBe(true)
    await page.evaluate(() => {
      ;(window as unknown as EffectsWindow).fx.endSweep()
    })
    await frames(page, 6)
    expect(await changes(page)).toEqual([])
    await page.evaluate(() => {
      ;(window as unknown as SweepWindow).release?.()
    })
    await expect.poll(() => changes(page)).toEqual([false])
    await frames(page, 4)
    expect(await changes(page)).toEqual([false])
    expect(await waves(page)).toBe(0)
    // The work failed: the page was let go as it is.
    expect(await sweep(page, { work: 'fails' })).toBe(true)
    await frames(page, 4)
    expect(await changes(page)).toEqual([false])
  })

  test('a wave ended while its work is pending turns nothing when the work then fails', async ({ page }) => {
    await mount(page)
    expect(await sweep(page, { work: 'held' })).toBe(true)
    await page.evaluate(() => {
      ;(window as unknown as EffectsWindow).fx.endSweep()
    })
    await page.evaluate(() => {
      ;(window as unknown as SweepWindow).fail?.(new Error('work rejects'))
    })
    await frames(page, 8)
    expect(await changes(page)).toEqual([])
    expect(await waves(page)).toBe(0)
    expect(await red(page)).toBe(false)
    expect(await page.evaluate(() => (window as unknown as EffectsWindow).fx.canSweep())).toBe(true)
  })

  test('an ended wave whose work settles after a later sweep has played turns nothing over the later page', async ({
    page,
  }) => {
    await mount(page)
    expect(await sweep(page, { work: 'held' })).toBe(true)
    await page.evaluate(() => {
      ;(window as unknown as EffectsWindow).fx.endSweep()
    })
    await frames(page, 2)
    expect(await page.evaluate(() => (window as unknown as EffectsWindow).fx.canSweep())).toBe(true)
    // A later sweep plays and turns the page inside its transition.
    expect(await sweep(page)).toBe(true)
    await played(page)
    expect(await changes(page)).toEqual([true])
    // The first one's work settles only now: its turn is the older page's, and does not land over this one.
    await page.evaluate(() => {
      ;(window as unknown as SweepWindow).release?.()
    })
    await frames(page, 8)
    expect(await changes(page)).toEqual([true])
  })

  test('a wave ended after its transition started but before its update ran turns the page once, outside it', async ({
    page,
  }) => {
    await mount(page)
    await page.evaluate(() => {
      const w = window as unknown as SweepWindow & { probe: string[] }
      w.probe = []
      const root = document.documentElement
      // The root is marked as the transition is started: the sweep is ended there, before the update callback has run.
      const watch = new MutationObserver(() => {
        if (root.dataset['sweep'] !== undefined) {
          watch.disconnect()
          w.probe.push(`started ${w.vt.calls}`)
          w.fx.endSweep()
        }
      })
      watch.observe(root, { attributes: true, attributeFilter: ['data-sweep'] })
    })
    expect(await sweep(page)).toBe(true)
    await frames(page, 12)
    expect(await page.evaluate(() => (window as unknown as { probe: string[] }).probe)).toEqual(['started 1'])
    expect(await changes(page)).toEqual([false])
    expect(await waves(page)).toBe(0)
    expect(await page.evaluate(() => (window as unknown as EffectsWindow).fx.canSweep())).toBe(true)
  })

  test('a wave ended while the old picture is made into a bitmap leaves no canvas and no turn behind (WebKit)', async ({
    page,
    browserName,
  }) => {
    // Only WebKit's page picture is an ImageData (read back slowly), which `createImageBitmap` turns into a picture.
    test.skip(browserName !== 'webkit', 'the picture is never made into a bitmap here')
    // (Held, so that the sweep can be ended while it waits for the picture.)
    await page.addInitScript(holdBitmaps)
    await mount(page, true)
    expect(await sweep(page)).toBe(true)
    await page.waitForFunction(() => (window as unknown as SweepWindow).bitmaps > 0, undefined, { timeout: 15_000 })
    await page.evaluate(() => {
      ;(window as unknown as EffectsWindow).fx.endSweep()
    })
    // The picture is made only now, after the end, and what is left is looked at once it is made and the page has had frames to act on it.
    await page.evaluate(() => {
      ;(window as unknown as SweepWindow).releaseBitmaps(true)
    })
    await page.waitForFunction(
      () => {
        const w = window as unknown as SweepWindow
        return w.settled >= w.bitmaps
      },
      undefined,
      { timeout: 15_000 },
    )
    await frames(page, 30)
    expect(await waves(page)).toBe(0)
    expect(await page.evaluate(() => document.documentElement.dataset['sweep'] !== undefined)).toBe(false)
    expect(await layers(page)).toBe(0)
    expect(await alive(page, 0)).toBe(0)
    // The page turned once (outside a transition: the sweep had not begun one), and another sweep plays.
    expect(await changes(page)).toEqual([false])
    expect(await page.evaluate(() => (window as unknown as EffectsWindow).fx.canSweep())).toBe(true)
    expect(await sweep(page)).toBe(true)
    await played(page)
    expect(await changes(page)).toEqual([false, true])
  })

  test('a wave ended while the new picture is made into a bitmap leaves no input listener behind (WebKit)', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'webkit', 'the picture is never made into a bitmap here')
    await page.addInitScript(holdBitmaps)
    await page.addInitScript(() => {
      const w = window as unknown as SweepWindow
      // The capture listeners the window has for what ends a transition.
      const live: { type: string; listener: unknown }[] = []
      // (This function is run in the page: it cannot be taken out of here.)
      /* oxlint-disable-next-line unicorn/consistent-function-scoping */
      const captured = (options: unknown): boolean =>
        options === true ||
        (typeof options === 'object' && options !== null && Reflect.get(options, 'capture') === true)
      /* oxlint-disable-next-line unicorn/consistent-function-scoping */
      const watched = (type: string): boolean => type === 'pointerdown' || type === 'wheel' || type === 'keydown'
      const add = window.addEventListener.bind(window)
      const remove = window.removeEventListener.bind(window)
      window.addEventListener = (type: string, listener: EventListenerOrEventListenerObject, options?: unknown) => {
        if (watched(type) && captured(options) && !live.some((l) => l.type === type && l.listener === listener))
          live.push({ type, listener })
        add(type, listener, options as AddEventListenerOptions)
      }
      window.removeEventListener = (type: string, listener: EventListenerOrEventListenerObject, options?: unknown) => {
        if (watched(type) && captured(options)) {
          const at = live.findIndex((l) => l.type === type && l.listener === listener)
          if (at >= 0) live.splice(at, 1)
        }
        remove(type, listener, options as EventListenerOptions)
      }
      w.inputs = () => live.length
    })
    await mount(page, true)
    // (The page has some of its own.)
    const before = await page.evaluate(() => (window as unknown as SweepWindow).inputs())
    expect(await sweep(page)).toBe(true)
    // The first bitmap is the old page's: made when it is let go, and then the new page's is asked for.
    await page.waitForFunction(() => (window as unknown as SweepWindow).bitmaps >= 1, undefined, { timeout: 15_000 })
    await page.evaluate(() => {
      ;(window as unknown as SweepWindow).releaseBitmaps()
    })
    // The second bitmap is the new page's: asked for once the transition's pictures are up.
    await page.waitForFunction(() => (window as unknown as SweepWindow).bitmaps >= 2, undefined, { timeout: 15_000 })
    await page.evaluate(() => {
      ;(window as unknown as EffectsWindow).fx.endSweep()
    })
    await page.evaluate(() => {
      ;(window as unknown as SweepWindow).releaseBitmaps(true)
    })
    await page.waitForFunction(
      () => {
        const w = window as unknown as SweepWindow
        return w.settled >= w.bitmaps
      },
      undefined,
      { timeout: 15_000 },
    )
    await frames(page, 30)
    expect(await page.evaluate(() => (window as unknown as SweepWindow).inputs())).toBe(before)
    expect(await waves(page)).toBe(0)
    expect(await page.evaluate(() => document.documentElement.dataset['sweep'] !== undefined)).toBe(false)
    expect(await changes(page)).toEqual([true])
  })

  test('a picture that cannot be made into a bitmap turns the page without a wave, and no rejection is left (WebKit)', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'webkit', 'the picture is never made into a bitmap here')
    await page.addInitScript(() => {
      const w = window as unknown as SweepWindow
      w.rejections = 0
      window.addEventListener('unhandledrejection', () => {
        w.rejections++
      })
      const make = window.createImageBitmap.bind(window)
      // (Only the sweep's picture, an ImageData, cannot be made: the test's own pixel reads still can.)
      window.createImageBitmap = (...args: unknown[]) =>
        args[0] instanceof ImageData ? Promise.reject(new Error('no bitmap')) : make(...(args as [ImageBitmapSource]))
    })
    await mount(page, true)
    expect(await sweep(page)).toBe(true)
    await expect.poll(() => changes(page)).toEqual([false])
    await expect.poll(() => page.evaluate(() => (window as unknown as EffectsWindow).fx.canSweep())).toBe(true)
    await frames(page, 6)
    expect(await page.evaluate(() => (window as unknown as SweepWindow).rejections)).toBe(0)
    expect(await waves(page)).toBe(0)
    expect(await red(page)).toBe(true)
  })

  for (const { name, slow } of [
    { name: 'a new page', slow: false },
    { name: 'a new page that came too late for the transition', slow: true },
  ]) {
    test(`${name} whose picture cannot be made into a bitmap is turned to all the same, and no rejection is left (WebKit)`, async ({
      page,
      browserName,
    }) => {
      test.skip(browserName !== 'webkit', 'the picture is never made into a bitmap here')
      await page.addInitScript(() => {
        const w = window as unknown as SweepWindow
        w.rejections = 0
        w.bitmaps = 0
        window.addEventListener('unhandledrejection', () => {
          w.rejections++
        })
        const make = window.createImageBitmap.bind(window)
        // (The old page's picture is made; the new page's, the second ImageData, is not.)
        window.createImageBitmap = (...args: unknown[]) =>
          args[0] instanceof ImageData && ++w.bitmaps > 1
            ? Promise.reject(new Error('no bitmap'))
            : make(...(args as [ImageBitmapSource]))
      })
      await mount(page, true)
      expect(await sweep(page, slow ? { slow } : {})).toBe(true)
      if (slow)
        await page.waitForFunction(() => {
          const w = window as unknown as SweepWindow
          if (w.changes.length === 0 || w.vt.inside) return false
          w.changed?.()
          return true
        })
      await expect
        .poll(() => page.evaluate(() => (window as unknown as SweepWindow).bitmaps), { timeout: 15_000 })
        .toBe(2)
      await expect
        .poll(() => page.evaluate(() => (window as unknown as EffectsWindow).fx.canSweep()), { timeout: 30_000 })
        .toBe(true)
      await frames(page, 6)
      expect(await changes(page)).toEqual([true])
      expect(await page.evaluate(() => (window as unknown as SweepWindow).rejections)).toBe(0)
      expect(await waves(page)).toBe(0)
      expect(await red(page)).toBe(true)
    })
  }
})

/** What a router that swaps the document does to it (Astro's does): every attribute of the root goes, what the head holds, and the body. */
function swapDocument(): void {
  const root = document.documentElement
  for (const name of root.getAttributeNames()) root.removeAttribute(name)
  for (const style of document.head.querySelectorAll('style')) style.remove()
  const body = document.createElement('body')
  body.style.cssText = 'margin:0;height:600px;background:#f00'
  body.dataset['new'] = ''
  document.body.replaceWith(body)
}

/** What the page that comes looks like with nothing over it. */
const plain = async (page: Page): Promise<Buffer> => {
  await page.evaluate(`window.swapDocument = ${swapDocument.toString()}; window.swapDocument()`)
  await page.evaluate(() => {
    delete document.body.dataset['new']
  })
  return page.screenshot()
}
/** Starts a sweep whose `change` swaps the document, in a view transition of its own when `own`. It takes a minute to cross: `endSwap` ends it. */
const sweepSwap = (page: Page, look: 'wave' | 'band', own: boolean): Promise<boolean> =>
  page.evaluate(
    (o) => {
      const w = window as unknown as SweepWindow & { swapDocument: () => void }
      return w.fx.sweepPage({
        at: { x: 400, y: 300 },
        from: 'top',
        tune: { look: o.look, gather: 100, run: 60_000, wave: { travel: 60 } },
        work: Promise.resolve(),
        change: async () => {
          if (o.own) await document.startViewTransition(w.swapDocument).updateCallbackDone
          else w.swapDocument()
        },
      })
    },
    { look, own },
  )
const endSwap = async (page: Page): Promise<void> => {
  await page.evaluate(() => {
    ;(window as unknown as EffectsWindow).fx.endSweep()
  })
  await over(page)
  expect(await layers(page)).toBe(0)
  expect(await red(page)).toBe(true)
}

// The sweep's own things go with the document, unless the sweep puts them back.
test.describe('a change that swaps the document', () => {
  test.setTimeout(90_000)

  for (const look of ['wave', 'band'] as const) {
    test(`the ${look} goes on over the new page, the old one cut where it is`, async ({ page, browserName }) => {
      await mount(page)
      await glass(page)
      const still = await plain(page)
      expect(await sweepSwap(page, look, false)).toBe(true)
      await page.waitForFunction(
        () =>
          document.body.dataset['new'] !== undefined &&
          document.documentElement.dataset['sweep'] !== undefined &&
          document.querySelector('style[data-sweep-css]') !== null &&
          document.querySelector('body > canvas[data-sweep-band]') !== null,
        undefined,
        { timeout: 15_000 },
      )
      // The wave cuts the old page by a rule of its own sheet, written every frame.
      if (look === 'wave')
        await page.waitForFunction(
          () => {
            const rule = document.querySelector<HTMLStyleElement>('style[data-sweep-cut]')?.sheet?.cssRules[0]
            return rule instanceof CSSStyleRule && rule.style.clipPath.startsWith('polygon')
          },
          undefined,
          { timeout: 15_000 },
        )
      // And it draws there: what differs from the page itself is the sweep. (WebKit's screenshots leave out what is
      // shown in a view transition, its screencast has it; the test below, with none held, looks in WebKit too.)
      if (browserName !== 'webkit')
        await expect.poll(async () => (await page.screenshot()).equals(still), { timeout: 15_000 }).toBe(false)
      await endSwap(page)
    })

    test(`the ${look} plays over the new page when the change has a view transition of its own`, async ({ page }) => {
      await mount(page)
      await glass(page)
      const still = await plain(page)
      expect(await sweepSwap(page, look, true)).toBe(true)
      await page.waitForFunction(
        () =>
          document.body.dataset['new'] !== undefined &&
          document.querySelector('body > canvas[data-sweep-band]') !== null,
        undefined,
        { timeout: 15_000 },
      )
      // The other transition is not held up: its pictures are not the sweep's to keep.
      await expect(page.locator('html')).not.toHaveAttribute('data-sweep', /.*/u)
      // And it draws there: what differs from the page itself is the sweep.
      await expect.poll(async () => (await page.screenshot()).equals(still), { timeout: 15_000 }).toBe(false)
      await endSwap(page)
    })
  }
})

test.describe('where the wave cannot play', () => {
  test.setTimeout(90_000)

  test('a band plays where there is no WebGL2: its own context, given back', async ({ page }) => {
    await page.addInitScript(() => {
      for (const type of [HTMLCanvasElement, OffscreenCanvas]) {
        const proto = type.prototype as { getContext: (this: unknown, ...args: unknown[]) => unknown }
        const original = proto.getContext
        proto.getContext = function (this: unknown, ...args: unknown[]) {
          return args[0] === 'webgl2' ? null : original.apply(this, args)
        }
      }
    })
    await mount(page)
    // (No WebGL2: there is no renderer for the glass, nor a lean.)
    const before = await made(page)
    expect(await sweep(page, { from: 'top' })).toBe(true)
    await played(page)
    expect(await changes(page)).toEqual([true])
    expect(await red(page)).toBe(true)
    expect(await made(page)).toBe(before + 1)
    expect(await page.evaluate((n) => (window as unknown as SweepWindow).all[n]?.kind, before)).toBe('webgl')
    expect(await alive(page, before)).toBe(0)
    expect(await layers(page)).toBe(0)
  })

  test('a band is the look when it is asked for, and the page leans in while the work runs', async ({ page }) => {
    await mount(page)
    expect(await page.evaluate(() => (window as unknown as EffectsWindow).fx.canGather())).toBe(true)
    const before = await made(page)
    expect(await sweep(page, { work: 'held', tune: { look: 'band', gather: 300, run: 600, release: 300 } })).toBe(true)
    await page.waitForSelector('canvas[data-page-lean]', { state: 'attached', timeout: 15_000 })
    await page.evaluate(() => {
      ;(window as unknown as SweepWindow).release?.()
    })
    await played(page)
    expect(await changes(page)).toEqual([true])
    expect(await red(page)).toBe(true)
    expect(await page.locator('canvas[data-page-lean], canvas[data-sweep-band]').count()).toBe(0)
    // The band's context (WebGL1) is lost; the glass's is not.
    expect(await alive(page, before)).toBe(0)
    expect(await page.evaluate((n) => (window as unknown as SweepWindow).all[n]?.kind, before)).toBe('webgl')
  })

  test('the lean of a band takes the glass renderer for a time and gives its state back', async ({ page }) => {
    await mount(page)
    await glass(page)
    await redraw(page)
    const clip = { x: 640, y: 440, width: 120, height: 120 }
    const before = await page.screenshot({ clip })
    const state = await glassState(page)
    // A lean of 200 px, well away from the glass: its field does not reach it.
    expect(
      await sweep(page, { span: 200, work: 'held', tune: { look: 'band', gather: 300, run: 600, release: 300 } }),
    ).toBe(true)
    // The lean is on the page while the work runs, and is drawn by the glass's renderer: between its frames the
    // renderer is in the state it was in, whatever the lean's pass bound.
    await page.waitForSelector('canvas[data-page-lean]', { state: 'attached', timeout: 15_000 })
    await frames(page, 8)
    const during = await glassState(page)
    // A unit may be let go of, but none holds a texture the glass did not have: the lean's is never left bound.
    const units = (during['units'] as (number | null)[]).map(
      (unit, i) => unit ?? (state['units'] as (number | null)[])[i],
    )
    expect({ ...during, units }).toEqual(state)
    await page.evaluate(() => {
      ;(window as unknown as SweepWindow).release?.()
    })
    await played(page)
    expect(await changes(page)).toEqual([true])
    await frames(page, 4)
    expect((await page.screenshot({ clip })).equals(before)).toBe(true)
    expect(await page.evaluate(() => (window as unknown as SweepWindow).all[0]?.gl.isContextLost())).toBe(false)
  })

  test('a theme turn sets the theme once, behind the band, and at once where nothing plays', async ({ page }) => {
    await mount(page)
    const turn = (): Promise<boolean> =>
      page.evaluate(() => {
        const w = window as unknown as SweepWindow
        const control = document.querySelector<HTMLElement>('#glass')
        if (control === null) throw new Error('missing control')
        return w.fx.turnTheme('dark', control, (theme) => {
          w.changes.push(w.vt.inside)
          document.documentElement.dataset['theme'] = theme
        })
      })
    expect(await turn()).toBe(true)
    await played(page)
    // Set once, inside the view transition, with the theme asked for.
    expect(await changes(page)).toEqual([true])
    expect(await page.evaluate(() => document.documentElement.dataset['theme'])).toBe('dark')
    expect(await layers(page)).toBe(0)
    // The band of a theme turn is drawn with a context of its own, given back.
    expect(await alive(page, 0)).toBe(0)
    // A turn on the screen: nothing plays, and the theme is set at once (once).
    expect(await turn()).toBe(true)
    await begun(page)
    expect(await turn()).toBe(false)
    await over(page)
    // (The turn on the screen set inside its transition, the one refused outside.)
    const set = await changes(page)
    expect(set).toHaveLength(3)
    expect(set.filter(Boolean)).toHaveLength(2)
  })

  test('a theme turn sets the theme when the page hides before the band has turned it', async ({ page }) => {
    await mount(page)
    expect(
      await page.evaluate(() => {
        const w = window as unknown as SweepWindow
        const control = document.querySelector<HTMLElement>('#glass')
        if (control === null) throw new Error('missing control')
        const turned = w.fx.turnTheme('dark', control, (theme) => {
          w.changes.push(w.vt.inside)
          document.documentElement.dataset['theme'] = theme
        })
        // The page hides in the same task, before the sweep has taken its first picture: no wait decides whether the
        // transition has started by then (waiting for it to begin was too late in WebKit: its update had run).
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
        document.dispatchEvent(new Event('visibilitychange'))
        return turned
      }),
    ).toBe(true)
    // Set once (outside a transition: none was started), though the band never turned the page.
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset['theme'] ?? null)).toBe('dark')
    await frames(page, 4)
    expect(await changes(page)).toEqual([false])
    expect(await layers(page)).toBe(0)
  })

  test('a band ended while its work runs lets the lean go, and the page turns once its work is done', async ({
    page,
  }) => {
    await mount(page)
    expect(await sweep(page, { work: 'held', tune: { look: 'band', gather: 300, run: 600, release: 300 } })).toBe(true)
    await page.waitForSelector('canvas[data-page-lean]', { state: 'attached', timeout: 15_000 })
    await page.evaluate(() => {
      ;(window as unknown as EffectsWindow).fx.endSweep()
    })
    await frames(page, 4)
    expect(await page.locator('canvas[data-page-lean], canvas[data-sweep-band]').count()).toBe(0)
    // The work is still pending: the page is not turned before it.
    expect(await changes(page)).toEqual([])
    await page.evaluate(() => {
      ;(window as unknown as SweepWindow).release?.()
    })
    await expect.poll(() => changes(page)).toEqual([false])
    await frames(page, 4)
    expect(await changes(page)).toEqual([false])
  })

  test('a band ended while its work is pending turns nothing when the work then fails', async ({ page }) => {
    await mount(page)
    expect(await sweep(page, { work: 'held', tune: { look: 'band', gather: 300, run: 600, release: 300 } })).toBe(true)
    await page.waitForSelector('canvas[data-page-lean]', { state: 'attached', timeout: 15_000 })
    await page.evaluate(() => {
      ;(window as unknown as EffectsWindow).fx.endSweep()
    })
    await page.evaluate(() => {
      ;(window as unknown as SweepWindow).fail?.(new Error('work rejects'))
    })
    await frames(page, 8)
    expect(await changes(page)).toEqual([])
    expect(await page.locator('canvas[data-page-lean], canvas[data-sweep-band]').count()).toBe(0)
    expect(await red(page)).toBe(false)
  })

  test('an ended band whose work settles after a later sweep has played turns nothing over the later page', async ({
    page,
  }) => {
    await mount(page)
    const tune = { look: 'band', gather: 300, run: 600, release: 300 }
    expect(await sweep(page, { work: 'held', tune })).toBe(true)
    await page.waitForSelector('canvas[data-page-lean]', { state: 'attached', timeout: 15_000 })
    await page.evaluate(() => {
      ;(window as unknown as EffectsWindow).fx.endSweep()
    })
    await frames(page, 4)
    expect(await sweep(page, { tune })).toBe(true)
    await played(page)
    expect(await changes(page)).toEqual([true])
    await page.evaluate(() => {
      ;(window as unknown as SweepWindow).release?.()
    })
    await frames(page, 8)
    expect(await changes(page)).toEqual([true])
  })

  test('nothing plays without view transitions, and `change` is not called', async ({ page }) => {
    await page.addInitScript(() => {
      Reflect.deleteProperty(Document.prototype, 'startViewTransition')
    })
    await mount(page)
    expect(await sweep(page)).toBe(false)
    expect(await changes(page)).toEqual([])
    expect(await layers(page)).toBe(0)
  })

  test("reduced motion: opacity only, in the browser's own cross-fade, with no context made", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await mount(page)
    const before = await made(page)
    expect(await sweep(page)).toBe(true)
    await page.waitForFunction(
      () => {
        const { vt } = window as unknown as SweepWindow
        return vt.calls === 1 && vt.finished === 1
      },
      undefined,
      { timeout: 15_000 },
    )
    await frames(page, 4)
    expect(await changes(page)).toEqual([true])
    expect(await page.evaluate(() => document.documentElement.dataset['sweep'] !== undefined)).toBe(false)
    expect(await layers(page)).toBe(0)
    expect(await made(page)).toBe(before)
    expect(await red(page)).toBe(true)
  })

  test('reduced motion: an ended sweep whose work settles after a later cross-fade turns nothing over it', async ({
    page,
  }) => {
    await mount(page)
    expect(await sweep(page, { work: 'held' })).toBe(true)
    await page.evaluate(() => {
      ;(window as unknown as EffectsWindow).fx.endSweep()
    })
    await frames(page, 2)
    // Motion is reduced from here on: the later sweep plays as the cross-fade.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    expect(await sweep(page)).toBe(true)
    await page.waitForFunction(
      () => {
        const { vt } = window as unknown as SweepWindow
        return vt.calls === 1 && vt.finished === 1
      },
      undefined,
      { timeout: 15_000 },
    )
    expect(await changes(page)).toEqual([true])
    // The first one's work settles only now: its turn is the older page's, and does not land over this one.
    await page.evaluate(() => {
      ;(window as unknown as SweepWindow).release?.()
    })
    await frames(page, 8)
    expect(await changes(page)).toEqual([true])
  })
})

/** The brightest channel along a strip of the screen. */
const brightest = async (page: Page, clip: { x: number; y: number; width: number; height: number }): Promise<number> =>
  page.evaluate(
    async (bytes) => {
      const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
      const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')
      if (ctx === null) throw new Error('no 2d context')
      ctx.drawImage(image, 0, 0)
      const { data } = ctx.getImageData(0, 0, image.width, image.height)
      return data.reduce((most, value, i) => (i % 4 === 3 ? most : Math.max(most, value)), 0)
    },
    [...(await page.screenshot({ clip }))],
  )

// The lean draws its picture of the page over the edge it leans away from: what the picture holds there is what shows,
// from the click until the band has passed (#215). The page is plain black here, so anything else at the edge is a gap.
test.describe('a band over a black page', () => {
  test.use({ viewport: { width: 1280, height: 850 } })

  // The point is a button in a top corner, and the strip is the edge beside it, where the band comes to last.
  for (const { from, x, strip } of [
    { from: 'top', x: 1220, strip: { x: 1240, y: 500, width: 40, height: 350 } },
    { from: 'left', x: 1220, strip: { x: 1240, y: 100, width: 40, height: 750 } },
    { from: 'bottom', x: 1220, strip: { x: 1240, y: 100, width: 40, height: 350 } },
    { from: 'right', x: 60, strip: { x: 0, y: 100, width: 40, height: 750 } },
  ] as const)
    test(`from ${from}: the edge keeps the old theme until the band comes to it`, async ({ page, browserName }) => {
      await page.clock.install()
      await mount(page)
      await page.evaluate(() => {
        for (const element of document.querySelectorAll('#dark, #scene, #glass')) element.remove()
        document.body.style.background = '#000'
      })
      await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))
      const plays = await page.evaluate(
        ([side, left]) => {
          const { fx } = window as unknown as SweepWindow
          return fx.sweepPage({
            at: { x: left, y: 32 },
            from: side,
            // (No colour of the band's own: its glow reaches ahead of it.)
            tune: { ...fx.THEME_TURN, alpha: 0 },
            work: Promise.resolve(),
            change: () => {
              document.body.style.background = '#fff'
            },
          })
        },
        [from, x] as const,
      )
      expect(plays).toBe(true)
      await page.waitForSelector('canvas[data-page-lean]', { state: 'attached', timeout: 15_000 })
      const cut = (): Promise<boolean> =>
        page.evaluate(() =>
          document
            .getAnimations()
            .some(
              ({ effect }) =>
                effect instanceof KeyframeEffect && effect.pseudoElement === '::view-transition-old(root)',
            ),
        )
      // Frame by frame while the page leans in, and on until the band has begun to cross. (Only Chromium's screenshots
      // show the cut: Firefox's have the browser's own cross-fade in its place, WebKit's leave the transition out.)
      const shows = browserName === 'chromium'
      const seen: number[] = []
      let turned = false
      let crossing = 0
      /* oxlint-disable no-await-in-loop */
      while (seen.length < 40 && crossing < 3) {
        await page.clock.runFor(64)
        turned = await page.evaluate(() => document.documentElement.dataset['sweep'] !== undefined)
        if (turned && !shows) break
        if (turned && (await cut())) crossing++
        seen.push(await brightest(page, strip))
      }
      /* oxlint-enable no-await-in-loop */
      expect(turned).toBe(true)
      expect(crossing).toBe(shows ? 3 : 0)
      expect(seen.length).toBeGreaterThan(5)
      expect(seen.filter((most) => most > 8)).toEqual([])
      await page.evaluate(() => {
        ;(window as unknown as EffectsWindow).fx.endSweep()
      })
    })
})
