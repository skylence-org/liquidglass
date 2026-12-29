import { expect, test, type Page } from '@playwright/test'

import { canvasStyle, counts, expectNoFrames, glass, mount, run, uniform, type TestWindow } from './interactive-page.ts'

// A list that swells out of its button on a neck (popup-stretching.ts, popup-bridge.ts): a dropdown menu's and a select's.
// The page's clock is moved by hand.
type Open = { show: () => void; close: () => void; destroy: () => void }
type W = TestWindow & { list: Open }

const BUTTON = { b: [100, 40, 132, 48] as [number, number, number, number] }

/** The glass button #b with a dropdown menu of `rows` rows under it. */
async function dropdown(page: Page, options: { tempo?: 'quick' } = {}, rows = 4): Promise<void> {
  await mount(page, BUTTON, '#fff', { skipDraws: true })
  await glass(page, ['b'])
  await page.evaluate(
    ([o, count]) => {
      const w = window as unknown as W
      document.querySelector('#b')!.insertAdjacentHTML('beforeend', '<span id="label">Edit</span>')
      const content = document.createElement('div')
      content.id = 'menu'
      content.innerHTML = Array.from(
        { length: count },
        (_, i) => `<button id="row${i}" data-glass-dropdown-menu-item>Row ${i}</button>`,
      ).join('')
      document.body.append(content)
      w.list = w.lg.createDropdownMenu(content, { trigger: document.querySelector<HTMLElement>('#b')!, ...o })
    },
    [options, rows] as const,
  )
}

/** A select of `count` options in place of #b, its button a glass of its own over the scene. */
async function select(page: Page, count: number, backdrop: 'scene' | 'body' | 'none' = 'scene'): Promise<void> {
  await mount(page, BUTTON, '#fff', { skipDraws: true })
  await glass(page, ['b'])
  await page.evaluate(
    ([n, over]) => {
      const w = window as unknown as W
      const host = document.createElement('div')
      host.style.cssText = 'position:absolute;left:100px;top:40px;width:200px'
      host.innerHTML = `<select id="s" aria-label="Pick">${Array.from({ length: n }, (_, i) => `<option value="${i}">Option ${i}</option>`).join('')}</select>`
      document.querySelector('#b')!.remove()
      document.body.append(host)
      const element = document.querySelector<HTMLSelectElement>('#s')!
      const made =
        over === 'none'
          ? w.lg.createSelect(element)
          : w.lg.createSelect(element, { backdrop: over === 'body' ? 'body' : document.querySelector('canvas')! })
      made.trigger.id = 'b'
      w.list = made
    },
    [count, backdrop] as const,
  )
  await run(page, 100)
}

const show = (page: Page): Promise<void> =>
  page.evaluate(() => {
    ;(window as unknown as W).list.show()
  })
const close = (page: Page): Promise<void> =>
  page.evaluate(() => {
    ;(window as unknown as W).list.close()
  })

const seen = (page: Page) =>
  page.evaluate(() => {
    const b = document.querySelector<HTMLElement>('#b')!
    const m = document.querySelector<HTMLElement>('[data-glass-popup]')
    return {
      display: m === null ? 'none' : getComputedStyle(m).display,
      growing: m?.dataset['glassGrowing'],
      tier: m?.dataset['glassTier'],
      covered: Object.hasOwn(b.dataset, 'glassCovered'),
      swaying: Object.hasOwn(b.dataset, 'glassSwaying'),
      button: getComputedStyle(b).opacity,
      written: [b, m].map((e) => (e?.getAttribute('style') ?? '').includes('--glass')),
    }
  })

/** What is left once the list is open and at rest: the button is there, as it was, with its list beside it. */
const OPEN = { display: 'flex', growing: undefined, covered: false, swaying: false, button: '1' }
const SHUT = {
  display: 'none',
  growing: undefined,
  covered: false,
  swaying: false,
  button: '1',
  written: [false, false],
}

/** The jolt of the snap dies out this slowly (theirs does): the glass is at rest after it. */
const REST = 5000

/** How soft the two melt into each other (0: each is drawn alone), frame by frame over `ms`. */
async function melting(page: Page, ms: number): Promise<number[]> {
  const soft: number[] = []
  for (let at = 0; at < ms; at += 16) {
    // oxlint-disable-next-line no-await-in-loop -- one frame after the other
    await run(page, 16)
    // oxlint-disable-next-line no-await-in-loop
    soft.push((await uniform(page, 'uBlobShape'))[1] ?? 0)
  }
  return soft
}

test('a dropdown menu holds on to its button by a neck that snaps, and rests beside it', async ({ page }) => {
  await dropdown(page)
  const before = await counts(page)
  await show(page)
  const soft = await melting(page, 700)
  expect(Math.max(...soft)).toBeGreaterThan(10)
  expect(soft.at(-1)).toBeLessThan(1)
  await run(page, REST)
  expect(await seen(page)).toMatchObject({ ...OPEN, tier: 'webgl2' })
  expect((await counts(page)).textures - before.textures).toBeLessThanOrEqual(4)
  await expectNoFrames(page, 2000)
})

test('it closes by the same way back, and the button is as it was', async ({ page }) => {
  await dropdown(page)
  const canvas = await canvasStyle(page, 'b')
  await show(page)
  await run(page, 3500)
  await close(page)
  await run(page, 64)
  expect(await seen(page)).toMatchObject({ display: 'flex', growing: 'stretch' })
  await run(page, 2500)
  await expect.poll(async () => (await seen(page)).display).toBe('none')
  expect(await seen(page)).toMatchObject(SHUT)
  expect(await canvasStyle(page, 'b')).toBe(canvas)
  await expectNoFrames(page, 1000)
})

test('reversed half way it goes on from where it is, and opens again', async ({ page }) => {
  await dropdown(page)
  await show(page)
  await run(page, 240)
  await close(page)
  await run(page, 64)
  expect(await seen(page)).toMatchObject({ display: 'flex', growing: 'stretch' })
  await show(page)
  await run(page, REST)
  expect(await seen(page)).toMatchObject(OPEN)
  await close(page)
  await run(page, 2500)
  await expect.poll(async () => (await seen(page)).display).toBe('none')
  expect(await seen(page)).toMatchObject(SHUT)
})

test('with reduced motion nothing moves: it is open, and shut, on the next frame', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await dropdown(page)
  await show(page)
  await run(page, 32)
  expect(await seen(page)).toMatchObject(OPEN)
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('#row3')!).opacity)).toBe('1')
  await close(page)
  await run(page, 32)
  await expect.poll(async () => (await seen(page)).display).toBe('none')
})

test("a select's list swells out of its button, and 40 options scroll at once", async ({ page }) => {
  await select(page, 40)
  await show(page)
  await run(page, 200)
  expect(await seen(page)).toMatchObject({ display: 'block', growing: 'stretch', tier: 'webgl2' })
  const scrolled = await page.evaluate(() => {
    const list = document.querySelector<HTMLElement>('[data-glass-select-list]')!
    list.scrollTop = 300
    return { by: list.scrollTop, room: list.scrollHeight - list.clientHeight }
  })
  expect(scrolled.room).toBeGreaterThan(300)
  expect(scrolled.by).toBe(300)
  await run(page, REST)
  expect(await seen(page)).toMatchObject({ ...OPEN, display: 'block' })
  await close(page)
  await run(page, 2500)
  await expect.poll(async () => (await seen(page)).display).toBe('none')
  expect(await seen(page)).toMatchObject(SHUT)
  await expectNoFrames(page, 1000)
})

test('the light of the press travels from the button to the list', async ({ page }) => {
  await dropdown(page)
  await page.mouse.move(166, 64)
  await page.mouse.down()
  await run(page, 32)
  const [, , pressed = 0] = await uniform(page, 'uGlow')
  await page.mouse.up()
  await show(page)
  await run(page, 260)
  const [, , later = 0, lit = 0] = await uniform(page, 'uGlow')
  expect(lit).toBeGreaterThan(0)
  // (On its way to the middle of the list it widens until it covers it.)
  expect(later).toBeGreaterThan(pressed)
  await run(page, 3500)
  expect((await uniform(page, 'uGlow'))[3]).toBe(0)
})

test.describe('any end on the way leaves the button as it was', () => {
  const ends: Record<string, () => void> = {
    'the list destroyed': () => {
      ;(window as unknown as W).list.destroy()
    },
    'the list taken off the page': () => {
      document.querySelector('#menu')!.remove()
    },
    'the page hidden, then the list shut': () => {
      for (const value of ['hidden', 'visible']) {
        Object.defineProperty(document, 'visibilityState', { value, configurable: true })
        document.dispatchEvent(new Event('visibilitychange'))
      }
      ;(window as unknown as W).list.close()
    },
  }
  for (const [name, end] of Object.entries(ends))
    test(name, async ({ page }) => {
      await dropdown(page)
      const canvas = await canvasStyle(page, 'b')
      await show(page)
      await run(page, 200)
      await page.evaluate(end)
      await run(page, 3000)
      const { covered, swaying, button, written } = await seen(page)
      expect({ covered, swaying, button, written: written[0] }).toEqual({
        covered: false,
        swaying: false,
        button: '1',
        written: false,
      })
      expect(await canvasStyle(page, 'b')).toBe(canvas)
    })
})

// (At 2 device px a CSS px the list's picture of the page is large enough to be sent to the GPU over two frames.)
test.describe('on a dense screen', () => {
  test.use({ deviceScaleFactor: 2 })

  test('a select with a selector for its backdrop swells out of its button, its list drawn on the way', async ({
    page,
  }) => {
    await select(page, 4, 'body')
    // (The painter is a chunk that loads in real time, and paints on the page's clock.)
    await expect
      .poll(async () => {
        await run(page, 32)
        return page.evaluate(() => document.querySelector<HTMLElement>('#b')!.dataset['glassTier'])
      })
      .toBe('webgl2')
    await show(page)
    let tier: string | undefined
    for (let frame = 0; frame < 40 && tier !== 'webgl2'; frame++) {
      // oxlint-disable-next-line no-await-in-loop -- one frame after the other
      await run(page, 16)
      // oxlint-disable-next-line no-await-in-loop
      tier = (await seen(page)).tier
    }
    expect(await seen(page)).toMatchObject({ growing: 'stretch', tier: 'webgl2' })
  })
})

test('a select with no options opens on the CSS spring: its button has no glass to come out of', async ({ page }) => {
  await select(page, 4, 'none')
  await show(page)
  await run(page, 64)
  expect(await seen(page)).toMatchObject({ growing: undefined, swaying: false })
  expect(await page.locator('[data-glass-popup][data-glass-grows]').count()).toBe(0)
})
