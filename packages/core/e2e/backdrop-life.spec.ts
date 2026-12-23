import { expect, test } from '@playwright/test'

import { create, dominant, frames, mount, near, pixel, tierOf, type TestWindow } from './backdrop-page.ts'

// The webgl2 tier: uploads, preferences, failures and the context, in every engine.

test('a live backdrop is uploaded again on every frame, and shows what it draws now', async ({ page }) => {
  await mount(page)
  await create(page, '#scene', undefined, { live: true })
  expect(dominant(await pixel(page, 150, 150))).toBe('red')
  await page.evaluate(() => {
    const scene = document.querySelector<HTMLCanvasElement>('#scene')
    const ctx = scene?.getContext('2d')
    if (scene === null || ctx === null || ctx === undefined) throw new Error('no scene')
    ctx.fillStyle = '#0000ff'
    ctx.fillRect(0, 0, 200, 200)
    scene.style.visibility = 'hidden'
  })
  await frames(page)
  expect(dominant(await pixel(page, 150, 150))).toBe('blue')
})

test('a live backdrop is left alone while its glass is off the page, and uploaded again once it is back', async ({
  page,
}) => {
  await mount(page)
  await create(page, '#scene', undefined, { live: true })
  const uploads = (): Promise<number> => page.evaluate(() => (window as unknown as TestWindow).uploads)
  const element = await page.evaluateHandle(() => {
    const glass = document.querySelector<HTMLElement>('#glass')
    if (glass === null) throw new Error('no glass')
    glass.remove()
    return glass
  })
  const before = await uploads()
  expect(before).toBeGreaterThan(0)
  await frames(page, 5)
  expect(await uploads()).toBe(before)
  await element.evaluate((glass) => {
    document.body.append(glass)
  })
  await frames(page, 5)
  expect(await uploads()).toBeGreaterThan(before + 1)
  expect(await tierOf(page)).toBe('webgl2')
})

test('a still backdrop is uploaded once: scrolling past 20 glasses uploads nothing', async ({ page }) => {
  await mount(page)
  await page.evaluate(() => {
    const w = window as unknown as TestWindow
    const scene = document.querySelector<HTMLCanvasElement>('#scene')
    if (scene === null) throw new Error('no scene')
    for (let i = 0; i < 20; i++) {
      const element = document.createElement('div')
      element.style.cssText = `position:absolute;left:${(i % 5) * 80}px;top:${Math.floor(i / 5) * 80}px;width:60px;height:60px`
      document.body.append(element)
      w.lg.createGlass(element, { backdrop: scene })
    }
  })
  await frames(page)
  expect(await page.evaluate(() => (window as unknown as TestWindow).uploads)).toBe(1)
  await page.evaluate(() => {
    window.scrollTo(0, 120)
  })
  await frames(page)
  expect(await page.evaluate(() => (window as unknown as TestWindow).uploads)).toBe(1)
})

test('glass that a transition of its own has moved shows what lies behind it where it came to rest', async ({
  page,
}) => {
  await mount(page)
  await create(page, '#scene')
  // Hidden, the scene is seen through the glass alone.
  await page.evaluate(() => {
    document.querySelector<HTMLElement>('#scene')!.style.visibility = 'hidden'
  })
  await frames(page)
  expect(dominant(await pixel(page, 170, 150))).toBe('red')
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        const glass = document.querySelector<HTMLElement>('#glass')!
        glass.addEventListener('transitionend', resolve, { once: true })
        glass.style.transition = 'translate 0.2s linear'
        glass.style.translate = '60px 0'
      }),
  )
  await frames(page)
  // 60 px on, this part of the glass has gone from the red quadrant to the green one.
  expect(dominant(await pixel(page, 230, 150))).toBe('green')
})

test('glass can be capped to a lower tier', async ({ page }) => {
  await mount(page)
  expect(await create(page, '#scene', 0, { tier: 'css' })).toBe('css')
  expect(await page.locator('#glass > canvas[data-glass-canvas]').count()).toBe(0)
})

test('an image that never arrives shows no backdrop and stays on the tier below', async ({ page }) => {
  await mount(page)
  await page.evaluate(() => {
    const held = document.createElement('img')
    held.id = 'held'
    held.src = '/held.png'
    held.style.cssText = 'position:absolute;left:0;top:0;width:400px;height:400px'
    document.body.append(held)
  })
  const tier = await create(page, '#held')
  expect(tier === 'css' || tier === 'svg').toBe(true)
  expect(near(await pixel(page, 200, 200), [0, 0, 0])).toBe(false)
})

test('a lost context drops the glass to the tier below, and it comes back', async ({ page }) => {
  await mount(page)
  expect(await create(page, '#scene')).toBe('webgl2')
  // The extension is taken while the context lives: a lost context gives none.
  await page.evaluate(() => {
    const w = window as unknown as TestWindow & { lose?: WEBGL_lose_context | null | undefined }
    w.lose = w.gl?.getExtension('WEBGL_lose_context')
    w.lose?.loseContext()
  })
  await page.waitForFunction(() => document.querySelector<HTMLElement>('#glass')?.dataset['glassTier'] !== 'webgl2')
  await page.evaluate(() => {
    ;(window as unknown as TestWindow & { lose?: WEBGL_lose_context | null | undefined }).lose?.restoreContext()
  })
  await page.waitForFunction(() => document.querySelector<HTMLElement>('#glass')?.dataset['glassTier'] === 'webgl2')
})

test('glass coming and going never costs the app its own WebGL context', async ({ page }) => {
  await mount(page)
  const lost = await page.evaluate(async () => {
    const w = window as unknown as TestWindow
    const app = document.createElement('canvas').getContext('webgl2')
    const element = document.querySelector<HTMLElement>('#glass')
    const scene = document.querySelector<HTMLCanvasElement>('#scene')
    if (app === null || element === null || scene === null) throw new Error('setup')
    // One glass after another, each drawn once and taken off.
    const cycle = (left: number): Promise<void> =>
      left === 0
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            const glass = w.lg.createGlass(element, { backdrop: scene })
            requestAnimationFrame(() => {
              glass.destroy()
              requestAnimationFrame(() => {
                resolve()
              })
            })
          }).then(() => cycle(left - 1))
    await cycle(20)
    return { lost: app.isContextLost(), contexts: w.contexts }
  })
  expect(lost.lost).toBe(false)
  // The app's context and one for all the glass: glass that comes and goes reuses it.
  expect(lost.contexts).toBe(2)
})

test('on a dark page in any colour space, the glass takes the dark tint', async ({ page }) => {
  await mount(page)
  await page.evaluate(() => {
    document.documentElement.style.background = 'oklch(0.2 0 0)'
    document.body.style.background = 'oklch(0.2 0 0)'
    const scene = document.querySelector<HTMLElement>('#scene')
    if (scene !== null) scene.style.visibility = 'hidden'
  })
  await create(page, '#scene')
  // The middle of the glass over red: under a black tint it is darker than the red itself.
  const [r = 0, g = 0, b = 0] = await pixel(page, 150, 150)
  expect(r).toBeLessThan(200)
  expect(g + b).toBeLessThan(120)
})
