import { expect, test, type Page } from '@playwright/test'

// Every demo page of an example app loads from its production build, server-renders the CSS
// tier, and draws its glass on the webgl2 tier in the browser; moving between pages by the app's
// own links is a client-side navigation that leaves no glass canvas behind.
//
// The glass of a page: every element with data-glass (Glass, GlassButton, GlassCard) or
// data-glass-switch (GlassSwitch). Each draws into one canvas of its own, `canvas[data-glass-canvas]`.
const GLASS = '[data-glass]:visible, [data-glass-switch]:visible'
const CANVASES = 'canvas[data-glass-canvas], [data-glass-switch] > canvas'

type Demo = { path: string; link: string; glass: number }

const next: Demo[] = [
  { path: '/glass', link: 'Glass', glass: 3 },
  { path: '/button', link: 'Button', glass: 5 },
  { path: '/card', link: 'Card', glass: 2 },
  { path: '/switch', link: 'Switch', glass: 3 },
  { path: '/lean', link: 'Lean', glass: 1 },
]
// Vue has no GlassSwitch yet.
const nuxt: Demo[] = next.filter((demo) => demo.path !== '/switch')

const demosOf = (app: string): Demo[] => (app === 'next' ? next : nuxt)

/** Console errors and uncaught errors of the page, collected from now on. */
function errorsOf(page: Page): string[] {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('pageerror', (error) => errors.push(error.message))
  return errors
}

/** Waits until the page has `glass` glass elements, all of them drawn on the webgl2 tier, each in its own canvas. */
async function expectDrawn(page: Page, glass: number): Promise<void> {
  await expect(page.locator(GLASS)).toHaveCount(glass)
  await expect(page.locator('[data-glass-tier="webgl2"]:visible')).toHaveCount(glass, { timeout: 15_000 })
  await expect(page.locator(CANVASES)).toHaveCount(glass)
}

test('the home page loads, with no glass and no errors', async ({ page }) => {
  const errors = errorsOf(page)
  const response = await page.goto('/')
  expect(response?.status()).toBe(200)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.locator(GLASS)).toHaveCount(0)
  expect(errors).toEqual([])
})

test('every demo page loads, server-renders the css tier and draws its glass on webgl2', async ({
  page,
  request,
}, testInfo) => {
  for (const demo of demosOf(testInfo.project.name)) {
    // The server's markup: the glass elements are there, and none has a tier yet (that is the browser's).
    const html = await (await request.get(demo.path)).text()
    expect(html, `${demo.path} server markup`).toMatch(/data-glass(-switch)?[ =>]/u)
    expect(html, `${demo.path} server markup`).not.toContain('data-glass-tier')

    const errors = errorsOf(page)
    const response = await page.goto(demo.path)
    expect(response?.status(), demo.path).toBe(200)
    await expectDrawn(page, demo.glass)
    expect(errors, `${demo.path} console`).toEqual([])
  }
})

test('moving between pages by link keeps the glass working and leaves no canvas behind', async ({ page }, testInfo) => {
  const errors = errorsOf(page)
  const demos = demosOf(testInfo.project.name)
  await page.goto('/')
  // A property of the window survives a client-side navigation and is gone after a page load.
  await page.evaluate(() => {
    Reflect.set(window, 'stayed', true)
  })
  const stayed = (): Promise<boolean> => page.evaluate(() => Reflect.get(window, 'stayed') === true)

  const nav = page.getByRole('navigation', { name: 'Demos' })
  // Forward through every page, then once more through the first (a page left and entered again).
  for (const demo of [...demos, ...demos.slice(0, 1)]) {
    await nav.getByRole('link', { name: demo.link }).click()
    await expect(page).toHaveURL(demo.path)
    await expectDrawn(page, demo.glass)
    expect(await stayed(), `${demo.path} was a page load, not a client-side navigation`).toBe(true)
  }

  // Back to the home page, which has no glass: nothing of the last page is left.
  await page.getByRole('link', { name: 'liquidglass' }).click()
  await expect(page).toHaveURL('/')
  await expect(page.locator(CANVASES)).toHaveCount(0)

  // The browser's own back: the page before it is drawn again.
  await page.goBack()
  await expectDrawn(page, demos[0]?.glass ?? 0)
  expect(await stayed()).toBe(true)
  expect(errors).toEqual([])
})

test('the lean page leans on a click and leaves nothing behind', async ({ page }) => {
  const errors = errorsOf(page)
  await page.goto('/lean')
  await expectDrawn(page, 1)
  await page.getByRole('button', { name: 'Lean the page' }).click()
  // The lean's field is on the page once the picture of the page is in, and goes by itself after about 1.5 s.
  await expect(page.locator('canvas[data-page-lean]')).toHaveCount(1, { timeout: 15_000 })
  await expect(page.locator('canvas[data-page-lean]')).toHaveCount(0, { timeout: 15_000 })
  expect(errors).toEqual([])
})
