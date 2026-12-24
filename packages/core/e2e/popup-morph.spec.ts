import { expect, test, type Page } from '@playwright/test'

import { canvasStyle, counts, expectNoFrames, glass, mount, run, uniform, type TestWindow } from './interactive-page.ts'

// A button that becomes its surface (popup-morphing.ts, popup-morph.ts): a popover, and a dropdown menu that lies over its
// button. The page's clock is moved by hand.
type W = TestWindow & { popup: { show: () => void; close: () => void; destroy: () => void } }

const BUTTON = { b: [140, 160, 120, 48] as [number, number, number, number] }

async function open(
  page: Page,
  kind: 'popover' | 'menu',
  over: 'center' | 'edge' | null = 'center',
  from?: 'top' | 'bottom',
): Promise<void> {
  await mount(page, BUTTON, '#fff', { skipDraws: true })
  await glass(page, ['b'])
  await page.evaluate(
    ([k, o, way]) => {
      const w = window as unknown as W
      const trigger = document.querySelector<HTMLElement>('#b')!
      trigger.insertAdjacentHTML('beforeend', '<span id="label">Edit</span>')
      const content = document.createElement('div')
      content.id = 'popup'
      content.innerHTML =
        k === 'menu'
          ? '<button id="part" data-glass-dropdown-menu-item>Copy</button><button data-glass-dropdown-menu-item>Cut</button>'
          : '<h2 id="part" data-glass-popover-title>Title</h2><button id="close" data-glass-popover-close>Close</button>'
      document.body.append(content)
      const { createDropdownMenu, createPopover } = w.lg
      w.popup =
        k === 'menu'
          ? createDropdownMenu(content, { trigger, over: 'edge' })
          : createPopover(content, {
              trigger,
              ...(o === null ? {} : { over: o }),
              ...(way === undefined ? {} : { from: way }),
            })
    },
    [kind, over, from] as const,
  )
}

const show = (page: Page): Promise<void> =>
  page.evaluate(() => {
    ;(window as unknown as W).popup.show()
  })
const close = (page: Page): Promise<void> =>
  page.evaluate(() => {
    ;(window as unknown as W).popup.close()
  })

const seen = (page: Page) =>
  page.evaluate(() => {
    const b = document.querySelector<HTMLElement>('#b')!
    const p = document.querySelector<HTMLElement>('#popup')
    const part = document.querySelector('#part')
    return {
      display: p === null ? 'none' : getComputedStyle(p).display,
      growing: p?.dataset['glassGrowing'],
      tier: p?.dataset['glassTier'],
      covered: Object.hasOwn(b.dataset, 'glassCovered'),
      returning: b.dataset['glassReturning'],
      content: part === null ? '' : getComputedStyle(part).filter,
      written: [b, p].map((e) => (e?.getAttribute('style') ?? '').includes('--glass-c')),
    }
  })
const OPEN = { display: 'flex', growing: undefined, tier: 'webgl2', covered: true, content: 'none' }
const SHUT = { display: 'none', growing: undefined, covered: false, written: [false, false] }

for (const kind of ['popover', 'menu'] as const)
  test(`a ${kind} over its button: the button is thrown, becomes it, and is the button again`, async ({ page }) => {
    await open(page, kind)
    const [canvas, before] = [await canvasStyle(page, 'b'), await counts(page)]
    await show(page)
    await run(page, 80)
    expect(await seen(page)).toMatchObject({ display: 'flex', growing: 'morph', covered: true })
    // Still the button's size: only thrown.
    expect((await uniform(page, 'uHalf'))[1]).toBeLessThan(80)
    await run(page, 3500)
    expect(await seen(page)).toMatchObject(OPEN)
    expect((await counts(page)).textures - before.textures).toBeLessThanOrEqual(4)
    await expectNoFrames(page, 2000)
    await close(page)
    await run(page, 80)
    expect(await seen(page)).toMatchObject({ display: 'flex', growing: 'morph' })
    await run(page, 2000)
    await expect.poll(async () => (await seen(page)).display).toBe('none')
    expect(await seen(page)).toMatchObject(SHUT)
    expect(await canvasStyle(page, 'b')).toBe(canvas)
    await expect.poll(async () => (await seen(page)).returning).toBeUndefined()
    await expectNoFrames(page, 1000)
  })

test('reversed half way it goes on from where it is', async ({ page }) => {
  await open(page, 'popover')
  await show(page)
  await run(page, 240)
  const at = (await uniform(page, 'uHalf'))[1] ?? 0
  await close(page)
  await run(page, 16)
  expect(Math.abs(((await uniform(page, 'uHalf'))[1] ?? 0) - at)).toBeLessThan(at * 0.35)
  await run(page, 48)
  await show(page)
  await run(page, 3500)
  expect(await seen(page)).toMatchObject(OPEN)
})

test('with reduced motion nothing moves: it is open, and shut, on the next frame', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page, 'popover')
  await show(page)
  await run(page, 32)
  expect(await seen(page)).toMatchObject(OPEN)
  await close(page)
  await run(page, 32)
  await expect.poll(async () => (await seen(page)).display).toBe('none')
  expect(await seen(page)).toMatchObject({ ...SHUT, returning: undefined })
})

for (const from of ['top', 'bottom'] as const)
  test(`from the ${from} it is thrown the other way first`, async ({ page }) => {
    await open(page, 'popover', 'center', from)
    await show(page)
    await run(page, 16)
    const at = (await uniform(page, 'uCenter'))[1] ?? 0
    await run(page, 80)
    const thrown = ((await uniform(page, 'uCenter'))[1] ?? 0) - at
    expect(from === 'top' ? thrown : -thrown).toBeGreaterThan(2)
  })

test('beside its button it takes the glass of the button along, and brings it back', async ({ page }) => {
  await open(page, 'popover', null)
  await show(page)
  await run(page, 3500)
  expect(await seen(page)).toMatchObject(OPEN)
  await close(page)
  await run(page, 2000)
  await expect.poll(async () => (await seen(page)).display).toBe('none')
  expect(await seen(page)).toMatchObject(SHUT)
})

test('a press on a part that closes it lights it there, and the light goes into the button with it', async ({
  page,
}) => {
  await open(page, 'popover')
  await show(page)
  await run(page, 3500)
  expect((await uniform(page, 'uGlow'))[3]).toBe(0)
  await page.locator('#close').click()
  await run(page, 96)
  expect((await uniform(page, 'uGlow'))[3]).toBeGreaterThan(0.5)
  await run(page, 4000)
  await expect.poll(async () => (await seen(page)).display).toBe('none')
  expect((await uniform(page, 'uGlow'))[3]).toBe(0)
})

test.describe('any end on the way leaves the button as it was', () => {
  const ends: Record<string, () => void> = {
    destroyed: () => {
      ;(window as unknown as W).popup.destroy()
    },
    'taken off the page': () => {
      document.querySelector('#popup')!.remove()
    },
    'the page hidden, then shut': () => {
      for (const value of ['hidden', 'visible']) {
        Object.defineProperty(document, 'visibilityState', { value, configurable: true })
        document.dispatchEvent(new Event('visibilitychange'))
      }
      ;(window as unknown as W).popup.close()
    },
  }
  for (const [name, end] of Object.entries(ends))
    test(name, async ({ page }) => {
      await open(page, 'popover')
      const canvas = await canvasStyle(page, 'b')
      await show(page)
      await run(page, 200)
      await page.evaluate(end)
      await run(page, 3000)
      const { covered, written } = await seen(page)
      expect({ covered, written: written[0] }).toEqual({ covered: false, written: false })
      expect(await canvasStyle(page, 'b')).toBe(canvas)
    })
})
