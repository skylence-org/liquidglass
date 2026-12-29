import { expect, test, type Page } from '@playwright/test'

import { centre, draws, flag, open, run, selected, type Setup } from './tabs-page.ts'

// What a switch of tabs costs on a phone (#207): how many pixels are copied from the renderer's surface to the tabs'
// canvas, and from how large a surface, counted on a stopped clock.

type Copy = { copied: number; surface: number; canvas: number }
type CopyWindow = Window & { copies: Copy[] }

/** Keeps every copy from a WebGL surface to the canvas of the tabs: the device px copied, those of the surface, and those of the canvas. */
function count(): void {
  const w = window as unknown as CopyWindow
  w.copies = []
  const P = CanvasRenderingContext2D.prototype
  // It is applied with the context as `this` below.
  // oxlint-disable-next-line typescript/unbound-method
  const copy = P.drawImage
  P.drawImage = function (this: CanvasRenderingContext2D, ...args: unknown[]) {
    Reflect.apply(copy, this, args)
    const [source] = args
    if (this.canvas.closest('#tabs') === null) return
    if (!(source instanceof OffscreenCanvas) && !(source instanceof HTMLCanvasElement)) return
    const [width, height] = args.length === 9 ? [Number(args[3]), Number(args[4])] : [source.width, source.height]
    w.copies.push({
      copied: width * height,
      surface: source.width * source.height,
      canvas: this.canvas.width * this.canvas.height,
    })
  }
}

const copies = (p: Page): Promise<Copy[]> => p.evaluate(() => (window as unknown as CopyWindow).copies)
const mega = (list: Copy[], what: keyof Copy): number => list.reduce((n, c) => n + c[what], 0) / 1e6

const FAQ: Setup = {
  labels: ['Shipping', 'Returns', 'Payment', 'Warranty', 'AQuestionOfThirtySixCharactersOrMore'],
  value: 'returns',
  size: 'lg',
  orientation: 'vertical',
}

/** A tap on the tab `value`, and what follows until the lens is in again. */
async function choose(p: Page, value: string): Promise<void> {
  await p.mouse.move(...(await centre(p, value)))
  await run(p, 48)
  await p.mouse.down()
  await run(p, 32)
  await p.mouse.up()
  await run(p, 1600)
}

type SentWindow = Window & { sent: number }

/** Counts the canvases sent to a WebGL context as textures. */
function countSent(): void {
  const w = window as unknown as SentWindow
  w.sent = 0
  const P = WebGL2RenderingContext.prototype
  // It is applied with the context as `this` below.
  // oxlint-disable-next-line typescript/unbound-method
  const send = P.texImage2D
  P.texImage2D = function (this: WebGL2RenderingContext, ...args: unknown[]) {
    if (args.at(-1) instanceof HTMLCanvasElement) w.sent++
    Reflect.apply(send, this, args)
  }
}

const sent = (p: Page): Promise<number> => p.evaluate(() => (window as unknown as SentWindow).sent)

test.describe('the first lens of a page', () => {
  test('is made ready while the page is idle, and draws nothing then', async ({ page: p }) => {
    await p.addInitScript(countSent)
    await open(p, FAQ)
    // What it is painted with, and the canvas it is copied to.
    await expect.poll(() => sent(p)).toBe(3)
    expect(await draws(p)).toBe(0)
    const held = await p.evaluate(() => [...document.querySelectorAll('canvas')].map((c) => c.width * c.height))
    expect(held).toEqual([0])
  })

  test('is not made ready where there will be none: under reduced motion', async ({ page: p }) => {
    await p.emulateMedia({ reducedMotion: 'reduce' })
    await p.addInitScript(countSent)
    await open(p, FAQ)
    await run(p, 480)
    expect(await sent(p)).toBe(0)
  })
})

test.describe('tabs in a column on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 })

  test('a switch copies the lens, not the whole list', async ({ page: p, browserName }, info) => {
    test.skip(browserName !== 'chromium', 'The clock of the frames is the one the traces were recorded on.')
    await p.addInitScript(count)
    await open(p, FAQ)
    await choose(p, 'payment')
    expect(await selected(p)).toBe('payment')
    expect(await flag(p, 'data-glass-moving')).toBe(false)
    const list = await copies(p)
    const said = `${list.length} copies, ${mega(list, 'copied').toFixed(1)} MP copied, surfaces of ${mega(list, 'surface').toFixed(1)} MP, canvases of ${mega(list, 'canvas').toFixed(1)} MP`
    await info.attach('copies', { body: said })
    expect(list.length).toBeGreaterThan(30)
    // 0.6.1 copied the whole list on each of 65 frames: 62.6 MP.
    expect(mega(list, 'copied')).toBeLessThan(62.6 / 5)
  })
})
