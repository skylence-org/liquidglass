import { expect, test, type Page } from '@playwright/test'

import {
  canvasStyle,
  counts,
  expectNoFrames,
  glass,
  hold,
  mount,
  run,
  uniform,
  type TestWindow,
} from './interactive-page.ts'

// A menu whose glass grows out of its button's (popup-growth.ts, popup-parts.ts): the page's clock is moved by hand.
type W = TestWindow & { menu: ReturnType<TestWindow['lg']['createMenu']> }
type Options = { tier?: 'css' }

const BUTTON = { b: [100, 40, 120, 40] as [number, number, number, number] }

/** The button #b on the scene, with glass, and a menu of four rows under it. */
async function menu(page: Page, options: Options = {}, button: Parameters<typeof glass>[2] = {}): Promise<void> {
  await mount(page, BUTTON, '#fff', { skipDraws: true })
  await glass(page, ['b'], button)
  await page.evaluate((o) => {
    const w = window as unknown as W
    document.querySelector('#b')!.insertAdjacentHTML('beforeend', '<span id="label">Edit</span>')
    const content = document.createElement('div')
    content.id = 'menu'
    content.innerHTML = ['Copy', 'Cut', 'Paste', 'Delete']
      .map((name) => `<button id="${name}" data-glass-menu-item>${name}</button>`)
      .join('')
    document.body.append(content)
    w.menu = w.lg.createMenu(content, { trigger: document.querySelector<HTMLElement>('#b')!, ...o })
  }, options)
}

const show = (page: Page): Promise<void> =>
  page.evaluate(() => {
    ;(window as unknown as W).menu.show()
  })
const close = (page: Page): Promise<void> =>
  page.evaluate(() => {
    ;(window as unknown as W).menu.close()
  })

/** What the page shows of the two on this frame. */
const seen = (page: Page) =>
  page.evaluate(() => {
    const b = document.querySelector<HTMLElement>('#b')!
    const m = document.querySelector<HTMLElement>('#menu')
    const item = document.querySelector('#Copy')
    return {
      button: getComputedStyle(b).opacity,
      covered: Object.hasOwn(b.dataset, 'glassCovered'),
      leaving: Object.hasOwn(b.dataset, 'glassLeaving'),
      // (What the motion writes. Where a popup lies is written for as long as it is open: position.ts.)
      written: [b, m].map((e) => /--glass-(at-|content|cut|grown|label)/u.test(e?.getAttribute('style') ?? '')),
      display: m === null ? 'none' : getComputedStyle(m).display,
      growing: m !== null && Object.hasOwn(m.dataset, 'glassGrowing'),
      tier: m?.dataset['glassTier'],
      content: item === null ? '' : getComputedStyle(item).filter,
      canvases: [b, m].map((e) => e?.querySelector<HTMLElement>(':scope > canvas')?.style.visibility),
    }
  })
const half = async (page: Page): Promise<number> => (await uniform(page, 'uHalf'))[1] ?? 0
/** The middle of the shape, down its canvas. */
const middle = async (page: Page): Promise<number> => (await uniform(page, 'uCenter'))[1] ?? 0

test("a menu's glass is its button's: it is drawn from the same picture, grows past the menu and comes to rest on it", async ({
  page,
}) => {
  await menu(page)
  const before = await counts(page)
  await show(page)
  await run(page, 64)
  const first = await seen(page)
  expect(first).toMatchObject({ display: 'flex', growing: true, tier: 'webgl2', covered: false, button: '1' })
  const from = await middle(page)
  const heights: number[] = []
  const way: number[] = []
  for (let i = 0; i < 80; i++) {
    // oxlint-disable-next-line no-await-in-loop -- one frame after the other
    await run(page, 16)
    // oxlint-disable-next-line no-await-in-loop
    heights.push(await half(page))
    // oxlint-disable-next-line no-await-in-loop
    way.push(Math.abs((await middle(page)) - from))
  }
  await run(page, 2000)
  const rest = await half(page)
  expect(heights[0]).toBeLessThan(rest * 0.7)
  // (It lands past its place, and comes back.)
  expect(Math.max(...way)).toBeGreaterThan((way.at(-1) ?? 0) + 10)
  expect(await seen(page)).toMatchObject({
    growing: false,
    leaving: false,
    covered: true,
    button: '0',
    written: [false, false],
    content: 'none',
    canvases: ['hidden', ''],
  })
  // (What it shows, its surroundings and its frost, that one made larger once at most: never one a frame, and never the page's again.)
  expect((await counts(page)).textures - before.textures).toBeLessThanOrEqual(4)
  await expectNoFrames(page, 2000)
})

test('opened by no press it is lit as by one, at the middle of the button', async ({ page }) => {
  await menu(page)
  await show(page)
  await run(page, 96)
  expect((await uniform(page, 'uGlow'))[3]).toBeGreaterThan(2)
  await run(page, 2500)
  expect((await uniform(page, 'uGlow'))[3]).toBe(0)
})

test('it goes back into the button, which is then as it was', async ({ page }) => {
  await menu(page)
  const [canvas, look] = [await canvasStyle(page, 'b'), await uniform(page, 'uHalf')]
  await show(page)
  await run(page, 2500)
  await close(page)
  await run(page, 100)
  expect(await seen(page)).toMatchObject({ display: 'flex', growing: true })
  await run(page, 1500)
  await expect.poll(async () => (await seen(page)).display).toBe('none')
  await run(page, 2000)
  expect(await seen(page)).toMatchObject({ growing: false, covered: false, leaving: false, written: [false, false] })
  expect(await canvasStyle(page, 'b')).toBe(canvas)
  expect(await uniform(page, 'uHalf')).toEqual(look)
  await expectNoFrames(page, 1000)
})

test('reversed half way it turns round from where it is', async ({ page }) => {
  await menu(page)
  await show(page)
  await run(page, 200)
  const at = await half(page)
  await close(page)
  await run(page, 16)
  const next = await half(page)
  expect(Math.abs(next - at)).toBeLessThan(at * 0.35)
  await show(page)
  await run(page, 2500)
  expect(await seen(page)).toMatchObject({ covered: true, growing: false, display: 'flex' })
})

test("tempo 'quick' gets there sooner", async ({ page }) => {
  const until = async (): Promise<number> => {
    await show(page)
    let ms = 0
    do {
      // oxlint-disable-next-line no-await-in-loop -- one frame after the other
      await run(page, 16)
      ms += 16
      // oxlint-disable-next-line no-await-in-loop
    } while (ms < 4000 && (await seen(page)).content !== 'none')
    return ms
  }
  await menu(page)
  const usual = await until()
  await page.evaluate(() => {
    const w = window as unknown as W
    w.menu.destroy()
    w.menu = w.lg.createMenu(document.querySelector<HTMLElement>('#menu')!, {
      trigger: document.querySelector<HTMLElement>('#b')!,
      tempo: 'quick',
    })
  })
  expect(await until()).toBeLessThan(usual * 0.8)
})

test('with reduced motion nothing moves: it is open, and shut, on the next frame', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await menu(page)
  await show(page)
  await run(page, 32)
  expect(await seen(page)).toMatchObject({ growing: false, covered: true, content: 'none', display: 'flex' })
  await close(page)
  await run(page, 32)
  await expect.poll(async () => (await seen(page)).display).toBe('none')
  expect(await seen(page)).toMatchObject({ covered: false, button: '1' })
})

test.describe('any end on the way leaves the button as it was', () => {
  const ends: Record<string, () => void> = {
    'the menu destroyed': () => {
      ;(window as unknown as W).menu.destroy()
    },
    'the menu taken off the page': () => {
      document.querySelector('#menu')!.remove()
    },
    'the page hidden, then the menu shut': () => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
      ;(window as unknown as W).menu.close()
    },
  }
  for (const [name, end] of Object.entries(ends))
    test(name, async ({ page }) => {
      await menu(page)
      const canvas = await canvasStyle(page, 'b')
      await show(page)
      await run(page, 160)
      await page.evaluate(end)
      await run(page, 3000)
      expect(await seen(page)).toMatchObject({ covered: false, leaving: false, button: '1' })
      expect((await seen(page)).written[0]).toBe(false)
      expect(await canvasStyle(page, 'b')).toBe(canvas)
    })
})

test('a menu kept to CSS, or out of a button with no drawn glass, opens as it always did', async ({ page }) => {
  await menu(page, { tier: 'css' })
  await show(page)
  await run(page, 64)
  expect(await seen(page)).toMatchObject({ growing: false, covered: true, tier: 'css' })
  await page.evaluate(() => {
    const w = window as unknown as W
    w.menu.destroy()
    w.glasses['b']!.destroy()
    w.menu = w.lg.createMenu(document.querySelector<HTMLElement>('#menu')!, {
      trigger: document.querySelector<HTMLElement>('#b')!,
    })
  })
  await show(page)
  await run(page, 64)
  expect(await seen(page)).toMatchObject({ growing: false, covered: true })
})

test("out of a tinted button the glass takes the button's colour with it, and no picture", async ({ page }) => {
  await menu(page, {}, { material: 'tinted' })
  await show(page)
  await run(page, 64)
  expect(await seen(page)).toMatchObject({ growing: true, tier: 'webgl2' })
  await run(page, 2500)
  expect(await seen(page)).toMatchObject({ growing: false, covered: true })
})

test("out of an item of a button group it is the group's glass that grows", async ({ page }) => {
  await menu(page)
  await page.evaluate(() => {
    const w = window as unknown as W
    w.menu.destroy()
    const group = document.querySelector<HTMLElement>('#b')!
    group.dataset['glassButtonGroup'] = ''
    group.insertAdjacentHTML('beforeend', '<button id="item" data-glass-item>More</button>')
    w.menu = w.lg.createMenu(document.querySelector<HTMLElement>('#menu')!, {
      trigger: document.querySelector<HTMLElement>('#item')!,
    })
  })
  await show(page)
  await run(page, 64)
  expect(await seen(page)).toMatchObject({ growing: true, leaving: true })
  await run(page, 2500)
  expect(await seen(page)).toMatchObject({ growing: false, covered: true, button: '0' })
})

test('while it goes back a press on what lies under it is the page’s, and a second press of the button opens it again', async ({
  page,
}) => {
  await menu(page)
  await page.mouse.move(700, 500)
  await page.mouse.click(160, 60)
  await run(page, 2500)
  expect(await seen(page)).toMatchObject({ covered: true })
  // (The button was still swelling from the press as its glass went over to the menu's: no frame is left due for it.)
  await expectNoFrames(page, 1000)
  await page.keyboard.press('Escape')
  await run(page, 48)
  const under = await page.evaluate(() => {
    const box = document.querySelector('#Paste')!.getBoundingClientRect()
    return document.elementFromPoint(box.x + 10, box.y + 10)?.closest('#menu') ?? null
  })
  expect(under).toBeNull()
  await hold(page)
})

// (At 2 device px a CSS px the popup's picture of the page is large enough to be sent to the GPU over two frames.)
test.describe('on a dense screen', () => {
  test.use({ deviceScaleFactor: 2 })

  test("over a selector's picture the menu is drawn on its way: the button it grows out of is not in that picture", async ({
    page,
  }) => {
    await menu(page, {}, { backdrop: 'body' })
    // (The painter is a chunk that loads in real time, and paints on the page's clock.)
    await expect
      .poll(async () => {
        await run(page, 32)
        return page.evaluate(() => document.querySelector<HTMLElement>('#b')!.dataset['glassTier'])
      })
      .toBe('webgl2')
    await show(page)
    // (A dozen frames or so send the picture. Unsent for as long as the button drew, the popup was drawn only at rest.)
    let tier: string | undefined
    for (let frame = 0; frame < 40 && tier !== 'webgl2'; frame++) {
      // oxlint-disable-next-line no-await-in-loop -- one frame after the other
      await run(page, 16)
      // oxlint-disable-next-line no-await-in-loop
      tier = (await seen(page)).tier
    }
    expect(await seen(page)).toMatchObject({ growing: true, tier: 'webgl2' })
  })
})
