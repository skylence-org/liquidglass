import { expect, test } from '@playwright/test'

import { centre, draws, flag, open, run, selected, type TabsWindow } from './tabs-page.ts'

// createTabs's lens, on the webgl2 tier: what the pointer and the keys do to it. Its pictures and its
// uniforms against Liquid Glass UI's are tabs-reference.spec.ts's; the tabs' own behaviour is tabs.spec.ts's.

test.describe('the lens of tabs', () => {
  test.beforeEach(({ browserName }) => {
    test.skip(
      browserName !== 'chromium',
      'The lens is drawn on the GPU: the reference traces were recorded in Chromium.',
    )
  })

  test('idle tabs draw nothing and hold no canvas', async ({ page: p }) => {
    await open(p)
    await run(p, 1000)
    expect(await draws(p)).toBe(0)
    expect(await flag(p, 'data-glass-moving')).toBe(false)
    expect(await p.evaluate(() => document.querySelector<HTMLCanvasElement>('#tabs canvas')?.width ?? 0)).toBe(0)
  })

  test('a press on the selected tab opens the lens, and it goes back in when it rests', async ({ page: p }) => {
    await open(p)
    await p.mouse.move(...(await centre(p, 'week')))
    await p.mouse.down()
    await run(p, 400)
    expect(await flag(p, 'data-glass-moving')).toBe(true)
    expect(await p.locator('#tabs').getAttribute('data-glass-tier')).toBe('webgl2')
    await p.mouse.up()
    await run(p, 1500)
    expect(await flag(p, 'data-glass-moving')).toBe(false)
    expect(await selected(p)).toBe('week')
  })

  test('a click on another tab slides the lens to it', async ({ page: p }) => {
    await open(p)
    await p.mouse.move(...(await centre(p, 'month')))
    await p.mouse.down()
    await run(p, 32)
    await p.mouse.up()
    await run(p, 160)
    expect(await selected(p)).toBe('month')
    expect(await flag(p, 'data-glass-moving')).toBe(true)
    expect(await flag(p, 'data-glass-traveling')).toBe(true)
    await run(p, 1500)
    expect(await flag(p, 'data-glass-moving')).toBe(false)
    expect(await p.evaluate(() => (window as unknown as { changes: string[] }).changes)).toEqual(['month'])
  })

  test('a press that is not the main button opens no lens (their #31)', async ({ page: p }) => {
    await open(p)
    await p.mouse.move(...(await centre(p, 'week')))
    await p.mouse.down({ button: 'right' })
    await run(p, 400)
    await p.mouse.up({ button: 'right' })
    await run(p, 400)
    expect(await draws(p)).toBe(0)
    expect(await flag(p, 'data-glass-moving')).toBe(false)
  })

  test('the keys move the selection and the lens is there at once, drawn not at all', async ({ page: p }) => {
    await open(p)
    await p.focus('[data-value="week"]')
    await p.keyboard.press('ArrowRight')
    await run(p, 600)
    expect(await selected(p)).toBe('month')
    expect(await draws(p)).toBe(0)
  })

  test('under reduced motion there is no lens: the highlight jumps', async ({ page: p }) => {
    await p.emulateMedia({ reducedMotion: 'reduce' })
    await open(p)
    await p.mouse.move(...(await centre(p, 'month')))
    await p.mouse.down()
    await run(p, 200)
    await p.mouse.up()
    await run(p, 600)
    expect(await selected(p)).toBe('month')
    expect(await draws(p)).toBe(0)
    expect(await p.locator('#tabs').getAttribute('data-glass-tier')).toBe('css')
  })

  test('a tab that cannot be chosen opens no lens', async ({ page: p }) => {
    await open(p, { disabled: 'Month' })
    await p.mouse.move(...(await centre(p, 'month')))
    await p.mouse.down()
    await run(p, 400)
    await p.mouse.up()
    await run(p, 400)
    expect(await draws(p)).toBe(0)
    expect(await selected(p)).toBe('week')
  })

  test('a press held on another tab has glass appear under it, and a release chooses that tab', async ({ page: p }) => {
    await open(p)
    await p.mouse.move(...(await centre(p, 'month')))
    await p.mouse.down()
    await run(p, 400)
    expect(await flag(p, 'data-glass-moving')).toBe(true)
    expect(await selected(p)).toBe('week')
    await p.mouse.up()
    await run(p, 1500)
    expect(await selected(p)).toBe('month')
    expect(await flag(p, 'data-glass-moving')).toBe(false)
  })

  test('dragging the lens to another tab and letting go chooses it', async ({ page: p }) => {
    await open(p)
    const [x, y] = await centre(p, 'week')
    const [toX] = await centre(p, 'month')
    await p.mouse.move(x, y)
    await p.mouse.down()
    await run(p, 64)
    for (let i = 1; i <= 10; i++) {
      // oxlint-disable-next-line no-await-in-loop
      await p.mouse.move(x + ((toX - x) * i) / 10, y)
      // oxlint-disable-next-line no-await-in-loop
      await run(p, 32)
    }
    await p.mouse.up()
    await run(p, 1500)
    expect(await selected(p)).toBe('month')
    expect(await p.evaluate(() => (window as unknown as { changes: string[] }).changes)).toEqual(['month'])
  })

  // Their #93: a vertical tab list (aria-orientation=vertical, one tab above the other): the lens follows the
  // finger up and down, and the release chooses the tab under it.
  test('vertical: dragging the lens down the list and letting go chooses the tab under it (their #93)', async ({
    page: p,
  }) => {
    await open(p, { orientation: 'vertical' })
    expect(await p.locator('#tabs').getAttribute('aria-orientation')).toBe('vertical')
    expect(await p.locator('#tabs').evaluate((el) => getComputedStyle(el).touchAction)).toBe('pan-x')
    const [x, y] = await centre(p, 'week')
    const [, toY] = await centre(p, 'month')
    await p.mouse.move(x, y)
    await p.mouse.down()
    await run(p, 64)
    for (let i = 1; i <= 10; i++) {
      // oxlint-disable-next-line no-await-in-loop
      await p.mouse.move(x, y + ((toY - y) * i) / 10)
      // oxlint-disable-next-line no-await-in-loop
      await run(p, 32)
    }
    expect(await flag(p, 'data-glass-moving')).toBe(true)
    await p.mouse.up()
    await run(p, 1500)
    expect(await selected(p)).toBe('month')
    expect(await p.evaluate(() => (window as unknown as { changes: string[] }).changes)).toEqual(['month'])
  })

  test('vertical: the lens rests under a finger held between two tabs, not on the nearer one (their #93)', async ({
    page: p,
  }) => {
    await open(p, { orientation: 'vertical' })
    const [x, y] = await centre(p, 'week')
    const [, toY] = await centre(p, 'month')
    // The lens's centre down its canvas, in CSS px (dpr 1), as it was drawn last.
    const lensY = (): Promise<number> =>
      p.evaluate(() => {
        const last = (window as unknown as TabsWindow).drawn.frames.at(-1)!
        return (last['uCenter'] as number[])[1]! * (last['uUnit'] as number)
      })
    await p.mouse.move(x, y)
    await p.mouse.down()
    await run(p, 800)
    const from = await lensY()
    await p.mouse.move(x, y + (toY - y) * 0.4, { steps: 4 })
    await run(p, 800)
    expect((await lensY()) - from).toBeCloseTo((toY - y) * 0.4, 0)
    await p.mouse.up()
    await run(p, 1500)
    expect(await selected(p)).toBe('week')
  })

  test('vertical: dragging up the list chooses the tab above', async ({ page: p }) => {
    await open(p, { orientation: 'vertical' })
    const [x, y] = await centre(p, 'week')
    const [, upY] = await centre(p, 'day')
    await p.mouse.move(x, y)
    await p.mouse.down()
    await run(p, 64)
    for (let i = 1; i <= 10; i++) {
      // oxlint-disable-next-line no-await-in-loop
      await p.mouse.move(x + i * 2, y + ((upY - y) * i) / 10)
      // oxlint-disable-next-line no-await-in-loop
      await run(p, 32)
    }
    await p.mouse.up()
    await run(p, 1500)
    expect(await selected(p)).toBe('day')
  })

  test('the tabs use the one WebGL2 context of the page', async ({ page: p }) => {
    await open(p)
    await p.mouse.move(...(await centre(p, 'week')))
    await p.mouse.down()
    await run(p, 400)
    await p.mouse.up()
    expect(await p.evaluate(() => (window as unknown as TabsWindow).drawn.contexts)).toBe(1)
  })
})

test('without WebGL2 the tabs still show and choose (the css tier)', async ({ page: p }) => {
  await p.addInitScript(() => {
    Reflect.deleteProperty(window, 'OffscreenCanvas')
    const proto = HTMLCanvasElement.prototype
    // oxlint-disable-next-line typescript/unbound-method
    const getContext = proto.getContext
    Object.defineProperty(proto, 'getContext', {
      value(this: HTMLCanvasElement, kind: string, ...rest: unknown[]): unknown {
        return kind === 'webgl2' ? null : Reflect.apply(getContext, this, [kind, ...rest])
      },
    })
  })
  await open(p)
  await p.mouse.move(...(await centre(p, 'month')))
  await p.mouse.down()
  await run(p, 200)
  await p.mouse.up()
  await run(p, 600)
  expect(await selected(p)).toBe('month')
  expect(await p.locator('#tabs').getAttribute('data-glass-tier')).toBe('css')
  expect(await flag(p, 'data-glass-moving')).toBe(false)
})
