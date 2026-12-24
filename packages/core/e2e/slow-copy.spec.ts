import { expect, test, type Page } from '@playwright/test'

import { canvasStyle, glass, mount, run } from './interactive-page.ts'

// Where a glass's copy to its own canvas is slow (Firefox reads a WebGL canvas back for drawImage), glass is drawn at one
// device pixel per CSS pixel while it moves and at the screen's own number once it rests, and copied from a surface no
// larger than it needs (slow-copy.ts). The copy's cost is given here, and what it really takes does not count (price): no
// test waits, and none depends on the engine or the machine it runs in.

type CopyWindow = Window & {
  /** What the next copies cost, in ms, one after another; the last one holds for every copy after it. */
  costs: number[]
  /** Device px per CSS px of every copy so far, by the glass's id. */
  drawn: Record<string, number[]>
  /** How many times wider than what was copied the renderer's surface was, for every copy so far, by the glass's id. */
  room: Record<string, number[]>
}

/**
 * Makes each copy from the renderer's surface to a glass's canvas cost what `costs` says on the page's clock, and nothing
 * else: that clock stands still while a script runs. (Until `glass` stops it, it goes with the real one, and a real copy of
 * 2 ms on a busy machine would count as a slow one.)
 */
function price(): void {
  const w = window as unknown as CopyWindow
  w.costs = [0]
  w.drawn = {}
  w.room = {}
  let spent = 0
  // (Once the page has loaded: Playwright's clock puts its own in place before that.)
  window.addEventListener('DOMContentLoaded', () => {
    const now = performance.now.bind(performance)
    let held: number | undefined
    performance.now = () => {
      if (held === undefined) {
        held = now()
        // A microtask runs once the script has ended.
        queueMicrotask(() => {
          held = undefined
        })
      }
      return held + spent
    }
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
    ;(w.drawn[id] ??= []).push(Math.round((canvas.width / canvas.offsetWidth) * 100) / 100)
    ;(w.room[id] ??= []).push((args[0] as HTMLCanvasElement).width / canvas.width)
  }
}

const SLOW = 8
const FAST = 0.02

const cost = (page: Page, ...costs: number[]): Promise<void> =>
  page.evaluate((list) => {
    ;(window as unknown as CopyWindow).costs = list
  }, costs)

/** The copies of a glass since the last call. */
const copies = (page: Page, id = 'a'): Promise<number[]> =>
  page.evaluate((i) => {
    const { drawn } = window as unknown as CopyWindow
    const list = drawn[i] ?? []
    drawn[i] = []
    return list
  }, id)

/** Moves the mouse beside the glass, which leans its light to it: `frames` frames, `apart` ms from each other. */
async function lean(page: Page, frames: number, apart = 17): Promise<void> {
  for (let i = 0; i < frames; i++) {
    // The moves follow each other.
    // oxlint-disable-next-line no-await-in-loop
    await page.mouse.move(320 + (i % 2) * 20, 330 + i)
    // oxlint-disable-next-line no-await-in-loop
    await run(page, apart)
  }
}

/** One glass of 200 x 200 at rest, its copies so far forgotten. */
async function one(page: Page, ...costs: number[]): Promise<void> {
  await page.addInitScript(price)
  await mount(page, { a: [40, 40, 200, 200] }, '#fff', { skipDraws: true })
  await glass(page, ['a'])
  await rest(page)
  await copies(page)
  await cost(page, ...costs)
}

/** Longer than glass takes to come to rest and be drawn once more. */
const rest = (page: Page): Promise<void> => run(page, 6000)

test.describe('on a screen of 2 device pixels per CSS pixel', () => {
  test.use({ deviceScaleFactor: 2 })

  test('glass whose copy is slow moves at one device pixel per CSS pixel and rests at two', async ({ page }) => {
    await one(page, SLOW)
    await lean(page, 12)
    const moving = await copies(page)
    expect(moving.slice(0, 3)).toEqual([2, 2, 2])
    expect(new Set(moving.slice(3))).toEqual(new Set([1]))
    const style = await canvasStyle(page, 'a')
    await rest(page)
    expect((await copies(page)).at(-1)).toBe(2)
    // Its canvas lies in the page as it did: only its pixels changed.
    expect(await canvasStyle(page, 'a')).toBe(style)
  })

  test('glass whose copy is slow is drawn in full on the frame it wakes', async ({ page }) => {
    await one(page, SLOW)
    await lean(page, 6)
    await rest(page)
    await copies(page)
    await lean(page, 6)
    const moving = await copies(page)
    expect(moving[0]).toBe(2)
    expect(new Set(moving.slice(1))).toEqual(new Set([1]))
  })

  test('a slow pointer does not make it step up and down', async ({ page }) => {
    await one(page, SLOW)
    await lean(page, 6)
    await copies(page)
    await lean(page, 8, 300)
    expect(new Set(await copies(page))).toEqual(new Set([1]))
  })

  test('glass whose copy is fast is drawn in full on every frame', async ({ page }) => {
    await one(page, FAST)
    await lean(page, 12)
    await rest(page)
    const all = await copies(page)
    expect(all.length).toBeGreaterThan(10)
    expect(new Set(all)).toEqual(new Set([2]))
  })

  test('one slow copy does not bring the step on, one fast copy does not take it off', async ({ page }) => {
    await one(page, FAST, 40, FAST)
    await lean(page, 12)
    await rest(page)
    expect(new Set(await copies(page))).toEqual(new Set([2]))
    await cost(page, SLOW)
    await lean(page, 8)
    await rest(page)
    await copies(page)
    // The frame it wakes on is the next full one: its copy is fast this once.
    await cost(page, FAST, SLOW)
    await lean(page, 6)
    expect((await copies(page)).slice(1, 5)).toEqual([1, 1, 1, 1])
  })

  test('each glass goes by its own copies', async ({ page }) => {
    await page.addInitScript(price)
    await mount(page, { a: [20, 40, 200, 200], b: [240, 40, 60, 30] }, '#fff', { skipDraws: true })
    await glass(page, ['a', 'b'])
    await rest(page)
    // They are drawn in turns: the large one's copy is slow, the small one's is not.
    await cost(page, ...Array.from({ length: 24 }, (_, i) => (i % 2 === 0 ? SLOW : FAST)))
    await copies(page, 'a')
    await copies(page, 'b')
    await lean(page, 8)
    expect((await copies(page, 'a')).at(-1)).toBe(1)
    expect(new Set(await copies(page, 'b'))).toEqual(new Set([2]))
  })
})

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

test.describe('on a screen of 1 device pixel per CSS pixel', () => {
  test.use({ deviceScaleFactor: 1 })

  test('nothing changes', async ({ page }) => {
    await one(page, SLOW)
    await lean(page, 12)
    await rest(page)
    expect(new Set(await copies(page))).toEqual(new Set([1]))
  })
})
