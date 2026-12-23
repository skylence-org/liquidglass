import { expect, test, type Page } from '@playwright/test'

import { glass, mount, run } from './interactive-page.ts'

// Where a glass's copy to its own canvas is slow (Firefox reads a WebGL canvas back for drawImage, all of it), it is copied
// from a surface no larger than it needs (slow-copy.ts). The copy's cost is given here, on a clock that only it moves: no
// test waits, and none depends on the engine it runs in.

type CopyWindow = Window & {
  /** What the next copies cost, in ms, one after another; the last one holds for every copy after it. */
  costs: number[]
  /** How many times wider than what was copied the renderer's surface was, for every copy so far, by the glass's id. */
  room: Record<string, number[]>
}

/** Makes each copy from the renderer's surface to a glass's canvas cost what `costs` says, on the page's clock. */
function price(): void {
  const w = window as unknown as CopyWindow
  w.costs = [0]
  w.room = {}
  let spent = 0
  // (Once the page has loaded: Playwright's clock puts its own in place before that.)
  window.addEventListener('DOMContentLoaded', () => {
    const now = performance.now.bind(performance)
    performance.now = () => now() + spent
  })
  const P = CanvasRenderingContext2D.prototype
  // It is applied with the context as `this` below.
  // oxlint-disable-next-line typescript/unbound-method
  const copy = P.drawImage
  P.drawImage = function (this: CanvasRenderingContext2D, ...args: unknown[]) {
    Reflect.apply(copy, this, args)
    const { canvas } = this
    if (!('glassCanvas' in canvas.dataset)) return
    spent += (w.costs.length > 1 ? w.costs.shift() : w.costs[0]) ?? 0
    const id = canvas.parentElement?.id ?? ''
    ;(w.room[id] ??= []).push((args[0] as HTMLCanvasElement).width / canvas.width)
  }
}

const SLOW = 8
const FAST = 0.02

const cost = (page: Page, ...costs: number[]): Promise<void> =>
  page.evaluate((list) => {
    ;(window as unknown as CopyWindow).costs = list
  }, costs)

/** Moves the mouse beside the glass, which leans its light to it: `frames` frames. */
async function lean(page: Page, frames: number): Promise<void> {
  for (let i = 0; i < frames; i++) {
    // The moves follow each other.
    // oxlint-disable-next-line no-await-in-loop
    await page.mouse.move(320 + (i % 2) * 20, 330 + i)
    // oxlint-disable-next-line no-await-in-loop
    await run(page, 17)
  }
}

/** Longer than glass takes to come to rest and be drawn once more. */
const rest = (page: Page): Promise<void> => run(page, 6000)

test('where copies are slow the surface is no larger than each glass needs, where they are fast it stays', async ({
  page,
}) => {
  await page.addInitScript(price)
  await mount(page, { a: [20, 40, 200, 200], b: [240, 40, 60, 30] }, '#fff', { skipDraws: true })
  await glass(page, ['a', 'b'])
  /** The room beside the small glass on the last copy of eight frames. */
  const room = async (ms: number): Promise<number> => {
    await rest(page)
    await cost(page, ms)
    await lean(page, 8)
    return page.evaluate(() => (window as unknown as CopyWindow).room['b']?.at(-1) ?? 0)
  }
  expect(await room(FAST)).toBeGreaterThan(2)
  expect(await room(SLOW)).toBeLessThan(2)
})
