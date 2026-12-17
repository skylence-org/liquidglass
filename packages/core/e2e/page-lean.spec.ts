import { expect, test } from '@playwright/test'

import { pixel } from './backdrop-page.ts'
import { mountLean, type LeanWindow } from './page-lean.ts'

// The page lean demo (page-lean.ts): a page picture as a glass's backdrop, end to end.

for (const scale of [1, 2]) {
  test.describe(`at device scale ${scale}`, () => {
    test.use({ deviceScaleFactor: scale })

    test('a pane leans over the page and shows the page through it', async ({ page }) => {
      await mountLean(page)
      await page.evaluate(async () => {
        const w = window as unknown as LeanWindow
        w.end = await w.lean()
      })
      await page.waitForSelector('[data-lean][data-glass-tier="webgl2"]')
      // The red box goes from the page: what the pane shows of it now comes from the picture.
      await page.evaluate(() => {
        const red = document.querySelector<HTMLElement>('#red')
        if (red !== null) red.style.visibility = 'hidden'
      })
      // The red box (24 to 324 across, 61 to 261 down) under the pane (24 to 424 across, 40 to 340
      // down once leaned), through its light tint: red stays ahead of green.
      const [r = 0, g = 0] = await pixel(page, 200, 160)
      expect(r - g).toBeGreaterThan(25)
      // Past the red box, the white page.
      expect(Math.min(...(await pixel(page, 380, 160)))).toBeGreaterThan(180)
      await page.evaluate(() => {
        ;(window as unknown as LeanWindow).end?.()
      })
      expect(await page.locator('[data-lean], [data-page-picture]').count()).toBe(0)
      // Without the pane, the page itself: white where the hidden red box was.
      expect(Math.min(...(await pixel(page, 200, 160)))).toBeGreaterThan(240)
    })
  })
}
