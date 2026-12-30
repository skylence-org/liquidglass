import { expect, test, type Page } from '@playwright/test'

import { frames } from './backdrop-page.ts'
import { gathers, mountEffects, recordGathers, type GatherWindow } from './page-effects.ts'

// An action button with `sweep`: the page leans in on the press (pointer, Enter, Space), goes on from there while
// the action runs, and leans back when the press comes to nothing; the turn is the original landing's by default,
// and the colour the ring leaves on the edges stays by where the button is (#231). The test page is page-effects.ts's.

type PressWindow = GatherWindow & {
  button?: ReturnType<GatherWindow['lg']['createActionButton']>
  done?: () => void
  fail?: (reason: unknown) => void
  actions: number
  changed: number
  /** When the button was clicked and when the page turned (ms). */
  clickedAt: number
  turnedAt: number
  /** Every uHaze the lean is drawn with, and every uF of the wave. */
  hazes: number[]
  waves: number[][]
}
type Tune = Record<string, unknown>

/** The lean's haze and the wave's values, as their shaders are given them. */
const record = async (page: Page): Promise<void> => {
  await recordGathers(page)
  await page.addInitScript(() => {
    const w = window as unknown as PressWindow
    w.hazes = []
    w.waves = []
    const names = new WeakMap<object, string>()
    const proto = WebGL2RenderingContext.prototype
    // They are applied with the context as `this` below.
    // oxlint-disable-next-line typescript/unbound-method
    const { getUniformLocation, uniform1f, uniform1fv } = proto
    proto.getUniformLocation = function (this: WebGL2RenderingContext, program, name) {
      const at = getUniformLocation.call(this, program, name)
      if (at !== null) names.set(at, name)
      return at
    }
    proto.uniform1f = function (this: WebGL2RenderingContext, at, x) {
      if (at !== null && names.get(at) === 'uHaze') w.hazes.push(x)
      uniform1f.call(this, at, x)
    }
    proto.uniform1fv = function (this: WebGL2RenderingContext, at: WebGLUniformLocation | null, v: Float32List) {
      if (at !== null && names.get(at) === 'uF') w.waves.push([...v])
      uniform1fv.call(this, at, v)
    }
  })
}

/** An action button of 40 px high at the left of the page, whose action waits for `done` or `fail`. `tune: null` has the button's own numbers alone, `sweep: false` no sweep. */
async function mountButton(page: Page, tune: Tune | null = null, sweep = true): Promise<void> {
  await record(page)
  await mountEffects(page)
  await page.evaluate(
    ([numbers, on]) => {
      const w = window as unknown as PressWindow
      Object.assign(w, { actions: 0, changed: 0, clickedAt: 0, turnedAt: 0 })
      const element = document.createElement('button')
      element.id = 'action'
      element.type = 'button'
      element.textContent = 'Publish'
      element.style.cssText = 'position:absolute;left:40px;top:280px'
      document.body.append(element)
      element.addEventListener('click', () => {
        w.clickedAt = performance.now()
      })
      const change = (): void => {
        w.changed++
        w.turnedAt = performance.now()
      }
      w.button = w.lg.createActionButton(element, {
        tier: 'css',
        onAction: () => {
          w.actions++
          return new Promise<void>((resolve, reject) => {
            w.done = resolve
            w.fail = reject
          })
        },
        sweep: on ? { change, ...(numbers === null ? {} : { tune: numbers }) } : false,
      })
    },
    [tune, sweep] as const,
  )
  // (The button loads the page effects; the page has them already.)
  await frames(page, 4)
}

/** The page's own button: while a picture is taken the page has a copy of it too. */
const button = (page: Page): ReturnType<Page['locator']> => page.locator('body > #action')
const fields = (page: Page): Promise<number> => page.locator('canvas[data-page-lean]').count()
const last = async (page: Page): Promise<number> => (await gathers(page)).at(-1) ?? 0
type Recorded = Pick<PressWindow, 'actions' | 'changed' | 'gathers' | 'hazes' | 'waves'>
const read = async <K extends keyof Recorded>(page: Page, name: K): Promise<Recorded[K]> => {
  const recorded = await page.evaluate((): Recorded => {
    const { actions, changed, gathers: all, hazes, waves } = window as unknown as PressWindow
    return { actions, changed, gathers: all, hazes, waves }
  })
  return recorded[name]
}
const done = (page: Page): Promise<void> =>
  page.evaluate(() => {
    ;(window as unknown as PressWindow).done?.()
  })
const over = (page: Page): Promise<unknown> =>
  page.waitForFunction(
    () =>
      document.querySelector('[data-sweep-band], [data-page-lean]') === null &&
      document.documentElement.dataset['sweep'] === undefined,
    undefined,
    { timeout: 30_000 },
  )
/** The page is the page again, and the button as it was. */
const clean = async (page: Page): Promise<void> => {
  await expect.poll(() => fields(page), { timeout: 15_000 }).toBe(0)
  expect(await page.locator('canvas[data-sweep-band], style[data-sweep-cut]').count()).toBe(0)
  expect(
    await button(page).evaluate((element: HTMLElement) => [
      element.style.transform,
      element.style.transformOrigin,
      element.inert,
    ]),
  ).toEqual(['', '', false])
}

const HELD = { x: 80, y: 300 }
const mouseDown = async (page: Page): Promise<void> => {
  await page.mouse.move(HELD.x, HELD.y)
  await page.mouse.down()
}
const presses = {
  'a pointer': {
    down: mouseDown,
    up: (page: Page): Promise<void> => page.mouse.up(),
  },
  Space: {
    down: async (page: Page): Promise<void> => {
      await button(page).focus()
      await page.keyboard.down('Space')
    },
    up: (page: Page): Promise<void> => page.keyboard.up('Space'),
  },
  // (Enter clicks as it goes down.)
  Enter: {
    down: async (page: Page): Promise<void> => {
      await button(page).focus()
      await page.keyboard.down('Enter')
    },
    up: (page: Page): Promise<void> => page.keyboard.up('Enter'),
  },
}
/** Quick numbers: what is compared is how far in the page is, whatever the pace. */
const QUICK = { gather: 60, beat: 0, snap: 200, wave: { travel: 0.4 } }

test.describe('a press on an action button with sweep', () => {
  test.setTimeout(90_000)

  for (const [name, { down, up }] of Object.entries(presses)) {
    test(`${name} leans the page in, and the sweep goes on from there`, async ({ page }) => {
      await mountButton(page, QUICK)
      await down(page)
      if (name !== 'Enter') {
        // Held: as far as a slide has the page at the end of its track (SWEEP.drag), and no further.
        await expect.poll(() => last(page), { timeout: 15_000 }).toBeCloseTo(0.2, 6)
        expect(await read(page, 'actions')).toBe(0)
      }
      await up(page)
      // The action runs: the page goes on in, up to SWEEP.hold, and the ring around the button is as soft as a slide has it.
      await expect.poll(() => last(page), { timeout: 15_000 }).toBeCloseTo(1.35, 6)
      await expect.poll(async () => (await read(page, 'hazes')).at(-1), { timeout: 15_000 }).toBeCloseTo(1, 6)
      expect(await read(page, 'actions')).toBe(1)
      expect(await fields(page)).toBe(1)
      await done(page)
      await over(page)
      // One field from the press to the end, struck in to SWEEP.strike.
      expect(await page.evaluate(() => (window as unknown as PressWindow).begins.length)).toBeLessThanOrEqual(2)
      expect(Math.max(...(await gathers(page)))).toBeCloseTo(1.8, 6)
      expect(await read(page, 'changed')).toBe(1)
      await expect(button(page)).toHaveAttribute('data-state', 'success')
      await clean(page)
    })
  }

  test('let go beside the button: the page leans back, and nothing is left of it', async ({ page }) => {
    await mountButton(page)
    await mouseDown(page)
    await expect.poll(() => last(page), { timeout: 15_000 }).toBeCloseTo(0.2, 6)
    await page.mouse.move(500, 100, { steps: 4 })
    // Still held: still leaned in.
    await frames(page, 6)
    expect(await fields(page)).toBe(1)
    await page.mouse.up()
    await clean(page)
    expect(await read(page, 'actions')).toBe(0)
    await expect(button(page)).toHaveAttribute('data-state', 'idle')
    // And the next press leans it in again.
    await mouseDown(page)
    await expect.poll(() => fields(page), { timeout: 15_000 }).toBe(1)
    await page.mouse.move(500, 100)
    await page.mouse.up()
    await clean(page)
  })

  test('a pointer press that takes the focus from another field leans the page in all the same', async ({ page }) => {
    await mountButton(page)
    await page.evaluate(() => {
      const input = document.createElement('input')
      input.style.cssText = 'position:absolute;left:500px;top:40px'
      document.body.append(input)
      input.focus()
    })
    await mouseDown(page)
    await expect.poll(() => last(page), { timeout: 15_000 }).toBeCloseTo(0.2, 6)
    await page.mouse.move(500, 100)
    await page.mouse.up()
    await clean(page)
  })

  test('Space let go once the focus has left the button leans back', async ({ page }) => {
    await mountButton(page)
    await presses.Space.down(page)
    await expect.poll(() => last(page), { timeout: 15_000 }).toBeCloseTo(0.2, 6)
    await button(page).evaluate((element: HTMLElement) => {
      element.blur()
    })
    await page.keyboard.up('Space')
    await clean(page)
    expect(await read(page, 'actions')).toBe(0)
  })

  for (const type of ['pointercancel', 'blur', 'scroll']) {
    test(`a ${type} takes the lean back`, async ({ page }) => {
      await mountButton(page)
      await mouseDown(page)
      await expect.poll(() => fields(page), { timeout: 15_000 }).toBe(1)
      await page.evaluate((name) => {
        window.dispatchEvent(new Event(name))
      }, type)
      await clean(page)
      await page.mouse.move(500, 100)
      await page.mouse.up()
    })
  }

  const ways = {
    'taken off': (w: PressWindow): void => w.button?.destroy(),
    'told to sweep no more': (w: PressWindow): void => w.button?.set({ sweep: false }),
  }
  for (const [name, way] of Object.entries(ways)) {
    test(`a button ${name} lets the page go at once`, async ({ page }) => {
      await mountButton(page)
      await mouseDown(page)
      await expect.poll(() => fields(page), { timeout: 15_000 }).toBe(1)
      const handle = await page.evaluateHandle(() => window as unknown as PressWindow)
      await handle.evaluate(way)
      expect(await fields(page)).toBe(0)
      await page.mouse.up()
      await frames(page, 12)
      expect(await fields(page)).toBe(0)
    })
  }

  test('an action that fails lets the page lean back, and the button can be pressed again', async ({ page }) => {
    // (Let go slowly, so that frames fall in it on a slow machine.)
    await mountButton(page, { ...QUICK, letGo: 3000 })
    await mouseDown(page)
    await page.mouse.up()
    await expect.poll(() => last(page), { timeout: 15_000 }).toBeCloseTo(1.35, 6)
    const from = await page.evaluate(() => {
      const w = window as unknown as PressWindow
      w.fail?.(new Error('no'))
      return w.gathers.length
    })
    await expect(button(page)).toHaveAttribute('data-state', 'idle')
    await clean(page)
    const back = (await gathers(page)).slice(from).filter((gather) => gather < 1.35 - 1e-6)
    expect(back.length).toBeGreaterThan(2)
    expect(back).toEqual(back.toSorted((a, b) => b - a))
    expect(await read(page, 'changed')).toBe(0)
  })

  test('a click with no press before it leans the page in too', async ({ page }) => {
    await mountButton(page, QUICK)
    await button(page).evaluate((element: HTMLElement) => {
      element.click()
    })
    await expect.poll(() => last(page), { timeout: 15_000 }).toBeCloseTo(1.35, 6)
    await done(page)
    await over(page)
    await clean(page)
  })

  test('no lean: without sweep, for another mouse button, a disabled button, `drag: 0`', async ({ page }) => {
    await mountButton(page, { drag: 0 })
    await mouseDown(page)
    await frames(page, 12)
    expect(await fields(page)).toBe(0)
    await page.mouse.move(500, 100)
    await page.mouse.up()
    const still = async (): Promise<void> => {
      await frames(page, 12)
      expect(await fields(page)).toBe(0)
    }
    await page.evaluate(() => {
      ;(window as unknown as PressWindow).button?.set({ sweep: true })
    })
    await page.mouse.move(HELD.x, HELD.y)
    await page.mouse.down({ button: 'right' })
    await still()
    await page.mouse.up({ button: 'right' })
    await button(page).evaluate((element: HTMLButtonElement) => {
      element.disabled = true
    })
    await mouseDown(page)
    await still()
    await page.mouse.up()
    await button(page).evaluate((element: HTMLButtonElement) => {
      element.disabled = false
      ;(window as unknown as PressWindow).button?.set({ sweep: false })
    })
    await mouseDown(page)
    await still()
    await page.mouse.up()
  })

  test('reduced motion: the page stays as it is, and the success lands', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await mountButton(page)
    await mouseDown(page)
    await frames(page, 12)
    expect(await fields(page)).toBe(0)
    await page.mouse.up()
    await done(page)
    await expect(button(page)).toHaveAttribute('data-state', 'success')
    expect(await read(page, 'gathers')).toEqual([])
  })
})

test.describe("the button's own turn", () => {
  test.setTimeout(90_000)

  test("is the original landing's: a ring, struck a beat after the page has leaned in, that the button goes in with", async ({
    page,
  }) => {
    await mountButton(page)
    expect(await page.evaluate(() => (window as unknown as PressWindow).fx.LANDING_TURN)).toEqual({
      from: 'center',
      edge: 30,
      tones: 0.15,
      linger: 0.3,
      sink: 1,
      beat: 380,
    })
    await mouseDown(page)
    await page.mouse.up()
    await done(page)
    // It goes in with the page: read 0.16 further out at the point for a lean of 1.
    await expect
      .poll(() => button(page).evaluate((element: HTMLElement) => element.style.transform), { timeout: 15_000 })
      .toMatch(/^scale\(0\.\d+\)$/u)
    await over(page)
    // Never before the page has had SWEEP.gather and the beat.
    const waited = await page.evaluate(() => {
      const w = window as unknown as PressWindow
      return w.turnedAt - w.clickedAt
    })
    expect(waited).toBeGreaterThanOrEqual(1500 + 380 - 5)
    // The ring (uF's 15th), which leaves at once.
    const waves = await read(page, 'waves')
    expect(waves.length).toBeGreaterThan(0)
    expect(waves.every((wave) => wave[15] === 1)).toBe(true)
    await clean(page)
  })
})

/** Where the glow has cleared to (uF's 12th), with the ring (its 3rd) this side of the far edge and past it, in points. */
const crossing = async (page: Page, wave: Tune): Promise<{ near: number; before: number; after: number }> => {
  await record(page)
  await mountEffects(page)
  await page.evaluate((numbers) => {
    ;(window as unknown as PressWindow).fx.sweepPage({
      at: { x: 60, y: 300 },
      from: 'center',
      tune: { wave: numbers },
      work: Promise.resolve(),
      change: () => 0,
    })
  }, wave)
  await page.waitForFunction(() => (window as unknown as PressWindow).waves.length > 0, undefined, {
    timeout: 15_000,
  })
  await over(page)
  const waves = await read(page, 'waves')
  const k = 800 / (waves[0]?.[8] ?? 1)
  const past = waves.findIndex((values) => (values[3] ?? 0) >= 740 / k)
  return { near: 60 / k, before: waves[past - 1]?.[12] ?? Infinity, after: waves[past]?.[12] ?? -Infinity }
}

test.describe('the colour a ring leaves on the edges', () => {
  test.setTimeout(90_000)

  test('is still on the nearest edge as the ring comes to the last one', async ({ page }) => {
    const { near, before } = await crossing(page, {})
    expect(before).toBeLessThan(near)
  })

  test("goes on the caller's own times where it has any", async ({ page }) => {
    const { near, after } = await crossing(page, { linger: -0.35 })
    expect(after).toBeGreaterThan(near)
  })
})
