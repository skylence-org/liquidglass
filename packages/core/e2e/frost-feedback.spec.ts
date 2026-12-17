import { expect, test } from '@playwright/test'

import { frames, mount, type TestWindow } from './backdrop-page.ts'

// Follow-ups to the page picture (#64), measured by its round-3 review: the frost's picture is
// bound on a unit the frost pass does not sample, and a large backdrop is drawn a frame after its
// bottom half is in.

type FrameLog = { halves: number[]; drawn: number[]; errorCalls: Map<number, number> }
type Spied = TestWindow & { errors: string[]; frameLog: FrameLog }

/** Wraps every GL method of the page so that each call is followed by a getError; what it finds is kept. */
async function watchErrors(page: Parameters<typeof mount>[0]): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as Spied
    w.errors = []
    const proto = WebGL2RenderingContext.prototype
    // oxlint-disable-next-line typescript/unbound-method
    const getError = proto.getError
    for (const name of Object.getOwnPropertyNames(proto)) {
      const descriptor = Object.getOwnPropertyDescriptor(proto, name)
      if (name === 'getError' || name === 'constructor' || typeof descriptor?.value !== 'function') continue
      const method = descriptor.value as (...args: unknown[]) => unknown
      Object.defineProperty(proto, name, {
        ...descriptor,
        value: function (this: WebGL2RenderingContext, ...args: unknown[]) {
          const result = Reflect.apply(method, this, args)
          const error = getError.call(this)
          if (error !== 0) w.errors.push(`${name}: 0x${error.toString(16)}`)
          return result
        },
      })
    }
  })
}

test.describe('at 2 device px per CSS px', () => {
  test.use({ deviceScaleFactor: 2 })

  test('a card glass that is made, grows and is released draws without a GL error', async ({ page }) => {
    await watchErrors(page)
    await mount(page)
    // Frost has a picture of its own where the glass is large (card-look.ts, frostPassOf): 200 x 200 CSS px is.
    await page.evaluate(() => {
      const w = window as unknown as Spied
      const scene = document.querySelector<HTMLCanvasElement>('#scene')
      const element = document.querySelector<HTMLElement>('#glass')
      if (scene === null || element === null) throw new Error('missing element')
      w.glass = w.lg.createGlass(element, { backdrop: scene, kind: 'card' })
    })
    await frames(page, 8)
    expect(await page.locator('#glass[data-glass-tier="webgl2"]').count()).toBe(1)
    // It grows: the picture is made again, larger.
    await page.evaluate(() => {
      const element = document.querySelector<HTMLElement>('#glass')
      if (element === null) throw new Error('missing element')
      element.style.width = '360px'
      element.style.height = '360px'
    })
    await frames(page, 8)
    // And goes with the last glass that frosts.
    await page.evaluate(() => {
      ;(window as unknown as Spied).glass?.destroy()
    })
    await frames(page, 8)
    expect(await page.evaluate(() => [...new Set((window as unknown as Spied).errors)])).toEqual([])
  })
})

/** Puts a large ImageData (2400 x 1800 device px: split in two halves) behind `count` glasses; the page keeps what it sees. */
async function overLarge(page: Parameters<typeof mount>[0], count: number): Promise<void> {
  await page.evaluate((n) => {
    const w = window as unknown as Spied
    w.frameLog = { halves: [], drawn: [], errorCalls: new Map() }
    const log = w.frameLog
    const proto = WebGL2RenderingContext.prototype
    // They are applied with the context as `this` below.
    // oxlint-disable-next-line typescript/unbound-method
    const sub = proto.texSubImage2D
    // oxlint-disable-next-line typescript/unbound-method
    const getError = proto.getError
    // It runs in the page (page.evaluate), where nothing from this module's scope exists.
    // oxlint-disable-next-line unicorn/consistent-function-scoping
    const now = (): number => Number(document.timeline.currentTime)
    proto.texSubImage2D = function (this: WebGL2RenderingContext, ...args: unknown[]) {
      if (args.at(-1) instanceof ImageData) log.halves.push(now())
      Reflect.apply(sub, this, args)
    }
    // How often each frame waited on the GPU for an error.
    proto.getError = function (this: WebGL2RenderingContext) {
      log.errorCalls.set(now(), (log.errorCalls.get(now()) ?? 0) + 1)
      return getError.call(this)
    }
    const element = document.querySelector<HTMLElement>('#glass')
    if (element === null) throw new Error('missing element')
    new MutationObserver(() => {
      if (element.dataset['glassTier'] === 'webgl2' && log.drawn.length === 0) log.drawn.push(now())
    }).observe(element, { attributes: true })
    const picture = new OffscreenCanvas(innerWidth * 3, innerHeight * 3)
    const ctx = picture.getContext('2d')
    if (ctx === null) throw new Error('no 2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, picture.width, picture.height)
    const data = ctx.getImageData(0, 0, picture.width, picture.height)
    w.lg.createGlass(element, { backdrop: data })
    for (let i = 1; i < n; i++) {
      const other = document.createElement('div')
      other.style.cssText = `position:absolute;left:${500 + i * 20}px;top:100px;width:100px;height:100px`
      document.body.append(other)
      w.lg.createGlass(other, { backdrop: data })
    }
  }, count)
  await frames(page, 8)
}

test('a large backdrop glass draws on the frame after the bottom half is in', async ({ page }) => {
  await mount(page)
  await overLarge(page, 1)
  const log = await page.evaluate(() => {
    const { halves, drawn } = (window as unknown as Spied).frameLog
    return { halves, drawn }
  })
  expect(log.halves).toHaveLength(2)
  expect(log.drawn).toHaveLength(1)
  // Neither half's frame carries the glass's own first draw (Firefox, 2 device px: 15 ms instead of 10).
  expect(log.drawn[0]).toBeGreaterThan(log.halves[1] ?? Number.NaN)
})

test('a second glass on the frame of a half does not wait for the GPU again', async ({ page, browser }) => {
  const calls = async (target: typeof page, count: number): Promise<number> => {
    await overLarge(target, count)
    return target.evaluate(() => {
      const { halves, errorCalls } = (window as unknown as Spied).frameLog
      return errorCalls.get(halves[0] ?? Number.NaN) ?? 0
    })
  }
  await mount(page)
  const alone = await calls(page, 1)
  const other = await browser.newPage()
  await mount(other)
  const two = await calls(other, 2)
  await other.close()
  expect(alone).toBeGreaterThan(0)
  expect(two).toBe(alone)
})
