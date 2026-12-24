import { expect, test, type Locator, type Page } from '@playwright/test'

// What only the Astro app has, on top of the smoke tests it shares with the other apps (smoke.spec.ts): islands that
// hydrate late, and a router that swaps the document's body, its head and the attributes of <html>.

const DRAWN = '[data-glass-tier="webgl2"]'

/** Console errors, console warnings and uncaught errors of the page, but Chromium's own remark on a software GPU. */
function errorsOf(page: Page): string[] {
  const errors: string[] = []
  page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type()) && !message.text().includes('GL Driver Message'))
      errors.push(message.text())
  })
  page.on('pageerror', (error) => errors.push(error.message))
  return errors
}

const island = (page: Page, title: string): Locator => page.locator('astro-island', { hasText: title })
const link = (page: Page, name: string): Locator =>
  page.getByRole('navigation', { name: 'Demos' }).getByRole('link', { name })

test('a late island is the css material until it hydrates, and draws its glass then', async ({ page }) => {
  const errors = errorsOf(page)
  await page.goto('/islands')
  const idle = island(page, 'Idle')
  const visible = island(page, 'Visible')
  await expect(idle.locator(DRAWN)).toHaveCount(2, { timeout: 15_000 })
  // Below the fold, the server's markup: the island has not hydrated, and its glass has no tier.
  await expect(visible).toHaveAttribute('ssr', /.*/u)
  await expect(visible.locator('[data-glass]')).toHaveCount(2)
  await expect(visible.locator('[data-glass-tier]')).toHaveCount(0)

  await visible.getByRole('button').scrollIntoViewIfNeeded()
  await expect(visible.locator(DRAWN)).toHaveCount(2, { timeout: 15_000 })
  await visible.getByRole('button').press('Enter')
  await expect(visible.getByRole('button')).toHaveText('Visible: 1')
  expect(errors).toEqual([])
})

test('a page left before its late island hydrated leaves nothing behind, and is whole on the way back', async ({
  page,
}) => {
  const errors = errorsOf(page)
  await page.goto('/islands')
  await expect(island(page, 'Idle').locator(DRAWN)).toHaveCount(2, { timeout: 15_000 })
  await link(page, 'Glass').click()
  await expect(page).toHaveURL('/glass')
  await expect(page.locator(DRAWN)).toHaveCount(3, { timeout: 15_000 })
  await expect(page.locator('canvas[data-glass-canvas]')).toHaveCount(3)

  await page.goBack()
  await expect(page).toHaveURL('/islands')
  await expect(island(page, 'Idle').locator(DRAWN)).toHaveCount(2, { timeout: 15_000 })
  await island(page, 'Visible').getByRole('button').scrollIntoViewIfNeeded()
  await expect(island(page, 'Visible').locator(DRAWN)).toHaveCount(2, { timeout: 15_000 })
  await expect(page.locator('canvas[data-glass-canvas]')).toHaveCount(4)
  expect(errors).toEqual([])
})

test('the theme goes along to the next page, also where nothing can be stored', async ({ page }) => {
  test.setTimeout(90_000)
  const errors = errorsOf(page)
  await page.addInitScript(() => {
    Storage.prototype.getItem = () => {
      throw new DOMException('blocked', 'SecurityError')
    }
    Storage.prototype.setItem = () => {
      throw new DOMException('blocked', 'SecurityError')
    }
  })
  await page.goto('/switch')
  await page.getByRole('button', { name: 'Toggle theme' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark', { timeout: 15_000 })
  await expect(page.locator('canvas[data-sweep-band]')).toHaveCount(0, { timeout: 30_000 })
  await link(page, 'Card').click()
  await expect(page).toHaveURL('/card')
  await expect(page.locator(DRAWN)).toHaveCount(2, { timeout: 15_000 })
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  expect(errors).toEqual([])
})

test('the wave of a route change crosses the page the router brought in', async ({ page }) => {
  test.setTimeout(90_000)
  const errors = errorsOf(page)
  await page.goto('/sweep')
  await expect(page.locator(DRAWN)).toHaveCount(1, { timeout: 15_000 })
  await page.getByRole('button', { name: 'Sweep to Card' }).click()
  // The router has swapped the body the wave's canvas was in: the wave is on the page that came.
  await page.waitForFunction(
    () => location.pathname === '/card' && document.querySelector('canvas[data-sweep-band]') !== null,
    undefined,
    { timeout: 20_000 },
  )
  await expect(page.locator('canvas[data-sweep-band]')).toHaveCount(0, { timeout: 30_000 })
  await expect(page.locator(DRAWN)).toHaveCount(2, { timeout: 15_000 })
  expect(errors).toEqual([])
})
