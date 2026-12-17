import { expect, test, type Page } from '@playwright/test'

import { skipDraws } from '../../core/e2e/skip-draws.ts'
import { bundle } from './bundle.ts'

// The Svelte GlassButton from the built package, over a canvas, in the three engines. Clock-driven
// like packages/core/e2e/button.spec.ts: once the glass has drawn, the page's clock stands still and
// each test moves it on.
const ORIGIN = 'https://liquidglass.test'

// The binding's button logic does not differ by engine, and core/e2e/button.spec.ts runs in all three:
// these run in Chromium only, which saves the CI minutes of two more engines.
test.skip(({ browserName }) => browserName !== 'chromium', 'Chromium only: core/e2e/button.spec.ts covers the engines')

/** The page: the scene canvas, glass.css, and the script from `bundle`. */
async function mount(page: Page): Promise<void> {
  const script = await bundle()
  await page.clock.install()
  await skipDraws(page)
  await page.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await page.route(`${ORIGIN}/page.mjs`, (route) => route.fulfill({ body: script, contentType: 'text/javascript' }))
  await page.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html style="background:#fff"><head><link rel="stylesheet" href="/glass.css"></head>
<body style="margin:0;background:#fff;font-family:Arial,sans-serif">
<canvas id="scene" width="400" height="400" style="position:absolute;left:0;top:0;width:400px;height:400px"></canvas>
<script type="module" src="/page.mjs"></script></body></html>`,
    }),
  )
  await page.setViewportSize({ width: 800, height: 600 })
  await page.goto(`${ORIGIN}/`)
  await page.waitForSelector('body[data-ready]', { state: 'attached' })
}

/** Waits until the button draws, then stops the page's clock. */
async function drawn(page: Page): Promise<void> {
  await page.waitForFunction(() => document.querySelector<HTMLElement>('#b')?.dataset['glassTier'] === 'webgl2')
  const now = await page.evaluate(() => Date.now())
  await page.clock.pauseAt(now + 1000)
}

const run = (page: Page, ms: number): Promise<void> => page.clock.runFor(ms)
const scaleOf = (page: Page): Promise<number> =>
  page.evaluate(() => Number(document.querySelector<HTMLElement>('#b')?.style.scale ?? '') || 1)

test('the button draws on the webgl2 tier over its canvas, with its attributes and label', async ({ page }) => {
  await mount(page)
  await drawn(page)
  const button = page.locator('#b')
  await expect(button).toHaveAttribute('data-glass-tier', 'webgl2')
  await expect(button).toHaveAttribute('data-glass-button', '')
  await expect(button).toHaveAttribute('data-glass-size', 'xl')
  await expect(button).toHaveAttribute('type', 'button')
  await expect(button.locator('canvas')).toHaveCount(1)
  await expect(button).toHaveText('Play')
})

test('the button swells under a hover, and comes back to rest', async ({ page }) => {
  await mount(page)
  await drawn(page)
  const box = await page.locator('#b').boundingBox()
  if (box === null) throw new Error('no box')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await run(page, 2500)
  expect(await scaleOf(page)).toBe(1.04)
  await page.mouse.move(600, 500)
  await run(page, 3000)
  expect(await scaleOf(page)).toBe(1)
})
