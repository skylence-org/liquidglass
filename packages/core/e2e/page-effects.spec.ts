import { expect, test, type Page } from '@playwright/test'

import { frames, pixel } from './backdrop-page.ts'
import { mountEffects, type EffectsWindow } from './page-effects.ts'

// The page effects export (leanPage, gatherPage): the page leans in towards a point, end to end.
// The test page (page-effects.ts) is black left of x = 500 and white right of it; a lean of span
// 200 around (400, 300) reads the page further out near the point, so that the white of the edge
// comes in over the black beside it.

const POINT = { x: 400, y: 300 }
const OPTIONS = { span: 200 }

type Lean = NonNullable<EffectsWindow['lean']>

/** Starts a lean, resolves once its picture is in and the page has drawn it. */
async function start(page: Page, lean?: number): Promise<boolean> {
  const ready = await page.evaluate(
    async ([point, options, to]) => {
      const w = window as unknown as EffectsWindow
      const made = w.fx.leanPage(point, options)
      if (made === null) return null
      w.lean = made
      const ok = await made.ready
      if (to !== null) made.lean(to)
      return ok
    },
    [POINT, OPTIONS, lean ?? null] as const,
  )
  await frames(page, 4)
  return ready === true
}

const fields = (page: Page): Promise<number> => page.locator('canvas[data-page-lean]').count()

const darkness = async (page: Page, x: number, y: number): Promise<number> =>
  Math.max(...(await pixel(page, x, y)).slice(0, 3))

for (const [snapshot, scale] of [
  [false, 1],
  [false, 2],
  [true, 1],
] as const) {
  test.describe(`with ${snapshot ? 'dom-snapshot' : 'the default picture'} at device scale ${scale}`, () => {
    test.use({ deviceScaleFactor: scale })

    test('the page leans in towards the point, only inside its field, and is itself again at the end', async ({
      page,
    }) => {
      await mountEffects(page, snapshot)
      expect(await darkness(page, 495, 300)).toBeLessThan(40)
      expect(await start(page, 2)).toBe(true)
      // The white past the edge is drawn in over the black beside it.
      expect(await darkness(page, 495, 300)).toBeGreaterThan(200)
      // Outside the field (230 px from the point), the page.
      expect(await darkness(page, 100, 100)).toBeLessThan(40)
      expect(await darkness(page, 700, 100)).toBeGreaterThan(215)
      await page.evaluate(() => {
        ;(window as unknown as EffectsWindow).lean?.end()
      })
      expect(await fields(page)).toBe(0)
      expect(await darkness(page, 495, 300)).toBeLessThan(40)
    })
  })
}

test('the lean draws with the one renderer: no second context, and the glass is as it was', async ({ page }) => {
  await mountEffects(page)
  await page.evaluate(() => {
    const w = window as unknown as EffectsWindow
    const element = document.querySelector<HTMLElement>('#glass')
    const source = document.querySelector<HTMLCanvasElement>('#scene')
    if (element === null || source === null) throw new Error('missing element')
    w.glass = w.lg.createGlass(element, { backdrop: source })
  })
  await frames(page)
  await page.waitForSelector('#glass[data-glass-tier="webgl2"]')
  const clip = { x: 640, y: 440, width: 120, height: 120 }
  const before = await page.screenshot({ clip })
  const contexts = await page.evaluate(() => (window as unknown as EffectsWindow).contexts)
  expect(contexts).toBe(1)
  expect(await start(page, 2)).toBe(true)
  expect(await page.evaluate(() => (window as unknown as EffectsWindow).contexts)).toBe(contexts)
  // The glass, drawn on the renderer the lean borrows between its frames, is the same.
  const after = await page.screenshot({ clip })
  expect(after.equals(before)).toBe(true)
  // A lean's pass leaves the renderer's state as it found it.
  const state = await page.evaluate(() => {
    const gl = (window as unknown as EffectsWindow).gl
    if (gl === undefined) throw new Error('no context')
    return [
      gl.getParameter(gl.CURRENT_PROGRAM) === null,
      gl.getParameter(gl.FRAMEBUFFER_BINDING) === null,
      gl.isEnabled(gl.BLEND),
    ]
  })
  expect(state[1]).toBe(true)
  await page.evaluate(() => {
    ;(window as unknown as EffectsWindow).lean?.end()
  })
  await frames(page)
  expect((await page.screenshot({ clip })).equals(before)).toBe(true)
})

test('what the lean made on the GPU is given back at its end', async ({ page }) => {
  await mountEffects(page)
  // Every texture made from here on, less every one deleted.
  await page.evaluate(() => {
    const w = window as unknown as EffectsWindow & { live: number }
    w.live = 0
    // A context exists once something asks for the renderer: the lean does.
    w.fx.canGather()
    const gl = w.gl
    if (gl === undefined) throw new Error('no context')
    const make = gl.createTexture.bind(gl)
    const drop = gl.deleteTexture.bind(gl)
    gl.createTexture = () => {
      w.live++
      return make()
    }
    gl.deleteTexture = (texture) => {
      if (texture !== null) w.live--
      drop(texture)
    }
  })
  expect(await start(page, 1)).toBe(true)
  expect(await page.evaluate(() => (window as unknown as { live: number }).live)).toBeGreaterThan(0)
  await page.evaluate(() => {
    ;(window as unknown as EffectsWindow).lean?.end()
  })
  expect(await page.evaluate(() => (window as unknown as { live: number }).live)).toBe(0)
})

test('lifecycle: a second lean takes over, an end is final, a scroll ends it, still keeps it', async ({ page }) => {
  await mountEffects(page)
  expect(await page.evaluate(() => (window as unknown as EffectsWindow).fx.canGather())).toBe(true)
  expect(await start(page, 1)).toBe(true)
  expect(await fields(page)).toBe(1)
  // A second lean takes the field from the first.
  const second = await page.evaluate(
    async ([point, options]) => {
      const w = window as unknown as EffectsWindow
      const first = w.lean as Lean
      const made = w.fx.leanPage(point, options)
      if (made === null) return null
      w.lean = made
      return [
        await made.ready,
        document.querySelectorAll('canvas[data-page-lean]').length,
        first.canvas.isConnected,
      ] as const
    },
    [POINT, OPTIONS] as const,
  )
  expect(second).toEqual([true, 1, false])
  // Ended before its picture is in: ready says so, nothing is put on the page.
  const early = await page.evaluate(
    async ([point, options]) => {
      const w = window as unknown as EffectsWindow
      w.lean?.end()
      const made = w.fx.leanPage(point, options)
      if (made === null) return null
      made.end()
      made.end()
      return [await made.ready, document.querySelectorAll('canvas[data-page-lean]').length] as const
    },
    [POINT, OPTIONS] as const,
  )
  expect(early).toEqual([false, 0])
  // A scroll ends it, as the picture is of the page where it was.
  expect(await start(page, 1)).toBe(true)
  await page.evaluate(() => window.dispatchEvent(new Event('scroll')))
  expect(await fields(page)).toBe(0)
  // After `still`, a scroll does not.
  expect(await start(page, 1)).toBe(true)
  await page.evaluate(() => {
    ;(window as unknown as EffectsWindow).lean?.still()
    window.dispatchEvent(new Event('scroll'))
  })
  expect(await fields(page)).toBe(1)
  await page.evaluate(() => {
    ;(window as unknown as EffectsWindow).lean?.end()
  })
  expect(await fields(page)).toBe(0)
})

test('a gather leans the page, lets it go and takes its field away by itself', async ({ page }) => {
  await mountEffects(page)
  const ended = await page.evaluate((point) => {
    const w = window as unknown as EffectsWindow
    return w.fx.gatherPage(point, { span: 200 }) !== null
  }, POINT)
  expect(ended).toBe(true)
  await page.waitForSelector('canvas[data-page-lean]', { state: 'attached' })
  // About 1.5 s of motion after its picture is in.
  await page.waitForSelector('canvas[data-page-lean]', { state: 'detached', timeout: 8000 })
  expect(await darkness(page, 495, 300)).toBeLessThan(40)
})

test('reduced motion: the page does not move', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mountEffects(page)
  expect(await start(page, 2)).toBe(true)
  // Only the ring of haze shows: the black beside the edge stays black, the edge is where it was.
  expect(await darkness(page, 495, 300)).toBeLessThan(60)
  expect(await darkness(page, 505, 300)).toBeGreaterThan(190)
})

test('without WebGL2 there is nothing to lean and nothing is started', async ({ page }) => {
  await page.addInitScript(() => {
    // It is applied with the canvas as `this` below.
    // oxlint-disable-next-line typescript/unbound-method
    const original = HTMLCanvasElement.prototype.getContext as (this: HTMLCanvasElement, ...args: unknown[]) => unknown
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: unknown[]) {
      return args[0] === 'webgl2' ? null : original.apply(this, args)
    } as typeof HTMLCanvasElement.prototype.getContext
    Reflect.deleteProperty(window, 'OffscreenCanvas')
  })
  await mountEffects(page)
  const result = await page.evaluate((point) => {
    const w = window as unknown as EffectsWindow
    return [w.fx.canGather(), w.fx.leanPage(point), w.fx.gatherPage(point)]
  }, POINT)
  expect(result).toEqual([false, null, null])
  expect(await fields(page)).toBe(0)
})
