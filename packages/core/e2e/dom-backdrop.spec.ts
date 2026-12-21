import { readdirSync } from 'node:fs'

import { expect, test, type Page } from '@playwright/test'

import { dominant, frames, mount, pixel, tierOf, type TestWindow } from './backdrop-page.ts'

// A CSS selector as the backdrop, as Liquid Glass UI's GlassLayer takes it: the glass pictures what its closest ancestor
// that matches holds behind it (the middle chip of their date reel shows the tinted chips beside it, #114).

/** A stage with a green block in it, and #glass over the block, after both in the document. */
async function stage(page: Page): Promise<void> {
  // The painter is a chunk of its own.
  const chunks = readdirSync('packages/core/dist').filter((file) => /^dom-snapshot-.*\.mjs$/u.test(file))
  await Promise.all(
    chunks.map((name) =>
      page.route(`https://liquidglass.test/${name}`, (route) =>
        route.fulfill({ path: `packages/core/dist/${name}`, contentType: 'text/javascript' }),
      ),
    ),
  )
  await mount(page)
  await page.evaluate(() => {
    document.querySelector('#scene')?.remove()
    document.querySelector('#foreign')?.remove()
    document.body.insertAdjacentHTML(
      'afterbegin',
      '<div id="stage" style="position:absolute;left:0;top:0;width:400px;height:400px;background:#fff">' +
        '<div id="block" style="position:absolute;left:80px;top:80px;width:240px;height:240px;background:#00ff00"></div></div>',
    )
    const glass = document.querySelector<HTMLElement>('#glass')
    if (glass === null) throw new Error('missing element')
    document.querySelector('#stage')?.append(glass)
  })
}

const glassOverStage = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const w = window as unknown as TestWindow
    const glass = document.querySelector<HTMLElement>('#glass')
    if (glass === null) throw new Error('missing element')
    w.glass = w.lg.createGlass(glass, { backdrop: '#stage' })
  })

/** What the middle of the glass shows. */
const middle = async (page: Page): Promise<string> => dominant(await pixel(page, 200, 200))

test('a selector backdrop shows what the DOM holds behind the glass, and follows it', async ({ page }) => {
  await stage(page)
  await glassOverStage(page)
  await expect.poll(() => tierOf(page)).toBe('webgl2')
  await expect.poll(() => middle(page)).toBe('green')
  await page.evaluate(() => {
    const block = document.querySelector<HTMLElement>('#block')
    if (block !== null) block.style.background = '#0000ff'
  })
  await expect.poll(() => middle(page)).toBe('blue')
})

test('a selector backdrop shows the glass beside it, drawn after it', async ({ page }) => {
  await stage(page)
  await glassOverStage(page)
  await expect.poll(() => tierOf(page)).toBe('webgl2')
  await expect.poll(() => middle(page)).toBe('green')
  // Tinted glass under the glass: its colour is on its canvas alone (its own fill is hidden once it draws).
  await page.evaluate(() => {
    const w = window as unknown as TestWindow
    const beside = document.createElement('div')
    beside.style.cssText =
      'position:absolute;left:120px;top:160px;width:160px;height:80px;border-radius:40px;background:#ff0000'
    document.querySelector('#block')?.after(beside)
    w.lg.createGlass(beside, { material: 'tinted' })
  })
  await expect.poll(() => middle(page)).toBe('red')
})

test('the picture leaves the glass itself out, and goes with the glass', async ({ page }) => {
  await stage(page)
  await page.evaluate(() => {
    document
      .querySelector('#glass')
      ?.insertAdjacentHTML('beforeend', '<span style="display:block;height:200px;background:#ff00ff"></span>')
  })
  await glassOverStage(page)
  /** The picture's own pixel at the middle of the glass. */
  const pictured = (): Promise<string> =>
    page.evaluate(() => {
      const picture = document.querySelector<HTMLCanvasElement>('canvas[data-glass-backdrop]')
      const ctx = picture?.getContext('2d')
      if (picture === null || ctx === null || ctx === undefined || picture.width === 0) return ''
      const box = picture.getBoundingClientRect()
      const scale = picture.width / box.width
      const [r, g, b] = ctx.getImageData((200 - box.x) * scale, (200 - box.y) * scale, 1, 1).data
      return [r, g, b].join()
    })
  await expect.poll(pictured).toBe('0,255,0')
  await page.evaluate(() => {
    ;(window as unknown as TestWindow).glass?.destroy()
  })
  expect(await page.locator('canvas[data-glass-backdrop]').count()).toBe(0)
})

test('two such glasses side by side come to rest: nothing is painted while the page is still', async ({ page }) => {
  await stage(page)
  await page.evaluate(() => {
    const w = window as unknown as TestWindow
    const glass = document.querySelector<HTMLElement>('#glass')
    if (glass === null) throw new Error('missing element')
    const beside = document.createElement('div')
    beside.style.cssText = 'position:absolute;left:100px;top:250px;width:200px;height:60px;border-radius:30px'
    glass.after(beside)
    w.lg.createGlass(glass, { backdrop: '#stage' })
    w.lg.createGlass(beside, { backdrop: '#stage' })
  })
  await expect.poll(() => middle(page)).toBe('green')
  // Counts what is painted into the pictures from here on.
  await page.evaluate(() => {
    for (const picture of document.querySelectorAll<HTMLCanvasElement>('canvas[data-glass-backdrop]')) {
      const ctx = picture.getContext('2d')
      if (ctx === null) continue
      const fill = ctx.fillRect.bind(ctx)
      ctx.fillRect = (...box) => {
        document.body.dataset['paints'] = String(Number(document.body.dataset['paints'] ?? 0) + 1)
        fill(...box)
      }
    }
  })
  // (A loop between the two would paint in every stretch of frames.)
  const painted = async (): Promise<number> => {
    const count = (): Promise<number> => page.evaluate(() => Number(document.body.dataset['paints'] ?? 0))
    const before = await count()
    await frames(page, 20)
    return (await count()) - before
  }
  await expect.poll(painted).toBe(0)
})
