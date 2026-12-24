import { expect, test, type CDPSession, type Page } from '@playwright/test'

import { mount, run, type TestWindow } from './interactive-page.ts'

// What a drag of a control costs the page, counted rather than timed: how much it uploads to the GPU, and how often the
// page is laid out for it (Chromium alone tells). What lies under a thumb or a lens changes as it moves: that part is
// sent, not the control's whole canvas.

type WorkWindow = Window & { uploads: number[] }

/** Keeps the size of every picture uploaded from a canvas, in bytes (4 a pixel). */
function count(): void {
  const w = window as unknown as WorkWindow
  w.uploads = []
  const P = WebGL2RenderingContext.prototype
  for (const name of ['texImage2D', 'texSubImage2D'] as const) {
    const original: unknown = Reflect.get(P, name)
    Object.defineProperty(P, name, {
      configurable: true,
      value: function (this: WebGL2RenderingContext, ...args: unknown[]): unknown {
        const source = args.at(-1)
        if (source instanceof HTMLCanvasElement) w.uploads.push(source.width * source.height * 4)
        return typeof original === 'function' ? Reflect.apply(original, this, args) : undefined
      },
    })
  }
}

/** A page with `html` in it, whose `#control` is made glass by `make`. */
async function open(
  page: Page,
  html: string,
  make: (lg: TestWindow['lg'], element: HTMLElement) => void,
): Promise<void> {
  await page.addInitScript(count)
  await mount(page, {}, '#fff', { skipDraws: true })
  await page.evaluate((body) => {
    document.body.insertAdjacentHTML('beforeend', body)
  }, html)
  await page.evaluate(`(${make.toString()})(window.lg, document.querySelector('#control'))`)
}

/** Steps the page's clock until the control's glass has drawn, and it rests. */
async function drawn(page: Page): Promise<void> {
  await expect
    .poll(async () => {
      await run(page, 100)
      return page.locator('#control[data-glass-tier="webgl2"]').count()
    })
    .toBe(1)
  await run(page, 1000)
}

const middle = async (page: Page, selector: string): Promise<{ x: number; y: number }> => {
  const box = await page.locator(selector).boundingBox()
  expect(box).not.toBeNull()
  return { x: (box?.x ?? 0) + (box?.width ?? 0) / 2, y: (box?.y ?? 0) + (box?.height ?? 0) / 2 }
}

const layouts = async (cdp: CDPSession): Promise<number> => {
  const { metrics } = await cdp.send('Performance.getMetrics')
  return metrics.find((m) => m.name === 'LayoutCount')?.value ?? Number.NaN
}

/** Presses at `from` and starts a drag, then moves on by `by` px, 2 px a frame: the layouts, frames and uploads of that way. */
async function drag(
  page: Page,
  from: { x: number; y: number },
  by: number,
): Promise<{ layouts: number; frames: number; uploads: number[] }> {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Performance.enable')
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await run(page, 800)
  await page.mouse.move(from.x + 8, from.y)
  await run(page, 200)
  await page.evaluate(() => {
    ;(window as unknown as WorkWindow).uploads = []
  })
  const before = await layouts(cdp)
  const frames = by / 2
  for (let i = 1; i <= frames; i++) {
    // One frame after the other, in order.
    // oxlint-disable-next-line no-await-in-loop
    await page.mouse.move(from.x + 8 + i * 2, from.y)
    // oxlint-disable-next-line no-await-in-loop
    await run(page, 16)
  }
  const after = await layouts(cdp)
  const uploads = await page.evaluate(() => (window as unknown as WorkWindow).uploads)
  await page.mouse.up()
  return { layouts: after - before, frames, uploads }
}

const tab = (value: string): string => `<button type="button" role="tab" data-value="${value}">${value}</button>`

/** The bytes of a picture this large, in CSS px: the page has 1 device px for each. */
const picture = (width: number, height: number): number => width * height * 4

test.describe('a drag', () => {
  test.use({ deviceScaleFactor: 1 })
  test.skip(({ browserName }) => browserName !== 'chromium', 'Only Chromium says how often it laid the page out.')

  test('of a slide to confirm lays nothing out, and uploads the strip under its thumb', async ({ page }) => {
    await open(
      page,
      '<div id="control" style="position:absolute;left:40px;top:60px;width:320px">Slide to send $240</div>',
      (lg, element) => {
        lg.createSlideToConfirm(element, { hint: false, shimmer: false, onConfirm: () => Promise.resolve() })
      },
    )
    await drawn(page)
    const d = await drag(page, await middle(page, '[data-glass-slide="thumb"]'), 160)
    expect(d.layouts).toBe(0)
    expect(d.uploads.length).toBeGreaterThan(0)
    expect(d.uploads.length).toBeLessThanOrEqual(d.frames)
    // Its canvas is 436 x 118, of which the thumb (40 px) can read 104 px across.
    expect(Math.max(...d.uploads)).toBeLessThanOrEqual(picture(104, 118))
  })

  test('of a slider lays nothing out, and uploads the end of its fill', async ({ page }) => {
    await open(
      page,
      '<span id="control" style="position:absolute;left:40px;top:60px;width:320px"><input type="range" value="20"></span>',
      (lg, element) => {
        lg.createSlider(element)
      },
    )
    await drawn(page)
    const { y } = await middle(page, '#control')
    const d = await drag(page, { x: 40 + 64, y }, 160)
    expect(d.layouts).toBe(0)
    expect(d.uploads.length).toBeGreaterThan(0)
    expect(d.uploads.length).toBeLessThanOrEqual(d.frames)
    // Its canvas is 380 x 113. The fill's end is 12 px tall, and is sent in steps of 32 px across.
    expect(Math.max(...d.uploads)).toBeLessThanOrEqual(picture(32, 15))
  })

  test('of a switch lays nothing out, and uploads its track', async ({ page }) => {
    await open(
      page,
      '<span id="control" style="position:absolute;left:40px;top:60px"><input type="checkbox"></span>',
      (lg, element) => {
        lg.createSwitch(element, { size: 'lg' })
      },
    )
    await drawn(page)
    const { y } = await middle(page, '#control')
    const d = await drag(page, { x: 40 + 20, y }, 16)
    expect(d.layouts).toBe(0)
    expect(d.uploads.length).toBeGreaterThan(0)
    expect(d.uploads.length).toBeLessThanOrEqual(d.frames)
    // Its canvas is 154 x 144, its track 82 x 36.
    expect(Math.max(...d.uploads)).toBeLessThanOrEqual(picture(96, 39))
  })

  test('of the lens of tabs lays nothing out, and uploads nothing', async ({ page }) => {
    await open(
      page,
      `<div id="control" data-glass-tabs style="position:absolute;left:40px;top:60px">${tab('day')}${tab('week')}${tab('month')}</div>`,
      (lg, element) => {
        lg.createTabs(element, { value: 'week' })
      },
    )
    await run(page, 1000)
    const d = await drag(page, await middle(page, '#control [aria-selected="true"]'), 40)
    await expect(page.locator('#control')).toHaveAttribute('data-glass-tier', 'webgl2')
    expect(d.layouts).toBe(0)
    expect(d.uploads).toEqual([])
  })
})
