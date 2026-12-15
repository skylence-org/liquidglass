import { expect, test } from '@playwright/test'

import { create, frames, mount, near, pixel, type TestWindow } from './backdrop-page.ts'

// The webgl2 tier: how glass over a backdrop looks, in every engine.

test('a glass over a backdrop draws it itself', async ({ page }) => {
  await mount(page)
  expect(await create(page, '#scene')).toBe('webgl2')
  expect(await page.locator('#glass > canvas[data-glass-canvas]').count()).toBe(1)
})

test('it shows the backdrop the right way up and the right way round', async ({ page }) => {
  await mount(page)
  await create(page, '#scene')
  // Hide the scene: whatever is seen inside the glass is now the glass's own drawing.
  await page.evaluate(() => {
    const scene = document.querySelector<HTMLElement>('#scene')
    if (scene !== null) scene.style.visibility = 'hidden'
  })
  expect(near(await pixel(page, 120, 120), [255, 0, 0])).toBe(true)
  expect(near(await pixel(page, 280, 120), [0, 255, 0])).toBe(true)
  expect(near(await pixel(page, 120, 280), [0, 0, 255])).toBe(true)
  expect(near(await pixel(page, 280, 280), [255, 255, 0])).toBe(true)
  // Outside the glass the hidden scene shows nothing.
  expect(near(await pixel(page, 20, 20), [255, 255, 255])).toBe(true)
})

test('the rim bends the backdrop and the middle stays put', async ({ page }) => {
  await mount(page)
  // The glass's left edge sits 10 px left of the line between red and green.
  await page.evaluate(() => {
    const glass = document.querySelector<HTMLElement>('#glass')
    const scene = document.querySelector<HTMLElement>('#scene')
    if (glass === null || scene === null) throw new Error('missing element')
    glass.style.left = '190px'
    scene.style.visibility = 'hidden'
  })
  // Flat glass shows what is right behind it: red.
  await create(page, '#scene', 0)
  expect(near(await pixel(page, 194, 150), [255, 0, 0])).toBe(true)
  await page.evaluate(() => {
    ;(window as unknown as TestWindow).glass?.destroy()
  })
  // With refraction the rim reads from further in, across the line: green. The middle is unmoved.
  await create(page, '#scene', 24)
  expect(near(await pixel(page, 194, 150), [0, 255, 0])).toBe(true)
  expect(near(await pixel(page, 290, 150), [0, 255, 0])).toBe(true)
  expect(near(await pixel(page, 290, 250), [255, 255, 0])).toBe(true)
})

test('every glass shares one WebGL2 context', async ({ page }) => {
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
  expect(await page.locator('[data-glass-tier="webgl2"]').count()).toBe(20)
  expect(await page.evaluate(() => (window as unknown as TestWindow).contexts)).toBe(1)
})

test('a backdrop WebGL may not read leaves the glass on the tier below, without throwing', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await mount(page)
  await page.waitForFunction(() => document.querySelector<HTMLImageElement>('#foreign')?.complete === true)
  const tier = await create(page, '#foreign')
  expect(tier === 'css' || tier === 'svg').toBe(true)
  expect(errors).toEqual([])
})

test('destroy takes the canvas off and gives the context back', async ({ page }) => {
  await mount(page)
  await create(page, '#scene')
  const lost = await page.evaluate(async () => {
    const w = window as unknown as TestWindow
    const canvas = document.querySelector('canvas[data-glass-canvas]')
    w.glass?.destroy()
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => {
        resolve()
      })
    })
    return canvas?.isConnected
  })
  expect(lost).toBe(false)
  expect(await page.evaluate(() => document.querySelector<HTMLElement>('#glass')?.dataset['glassTier'])).toBeUndefined()
})

test('a user who asks for more contrast gets no backdrop canvas', async ({ page }) => {
  await page.emulateMedia({ contrast: 'more' })
  await mount(page)
  expect(await create(page, '#scene')).toBe('css')
  expect(await page.locator('#glass > canvas[data-glass-canvas]').count()).toBe(0)
})
