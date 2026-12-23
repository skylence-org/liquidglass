import { expect, test, type Locator, type Page } from '@playwright/test'

// Every demo page of an example app loads from its production build, server-renders the CSS
// tier, and draws its glass on the webgl2 tier in the browser; moving between pages by the app's
// own links is a client-side navigation that leaves no glass canvas behind.
//
// The glass of a page: every element with data-glass (Glass, GlassButton, GlassCard and what is made of them) and
// the controls. Each draws into one canvas of its own: `canvas[data-glass-canvas]`, or the only canvas of a control.
// (Tabs are not counted: their lens is glass only while it moves.)
const CONTROLS = ['switch', 'slider', 'checkbox', 'slide-confirm'].map((name) => `[data-glass-${name}]`)
const GLASS = ['[data-glass]', ...CONTROLS].map((element) => `${element}:visible`).join(', ')
const CANVASES = ['canvas[data-glass-canvas]', ...CONTROLS.map((control) => `${control} > canvas`)].join(', ')

type Demo = { path: string; link: string; glass: number }

const demos: Demo[] = [
  { path: '/glass', link: 'Glass', glass: 3 },
  { path: '/button', link: 'Button', glass: 5 },
  { path: '/card', link: 'Card', glass: 2 },
  { path: '/switch', link: 'Switch', glass: 3 },
  { path: '/components', link: 'Components', glass: 17 },
  { path: '/lean', link: 'Lean', glass: 1 },
  { path: '/sweep', link: 'Sweep', glass: 1 },
]

/** Chromium's own remark on a software GPU, which is no fault of the page. */
const GPU = 'GL Driver Message'

/** Console errors, console warnings (a hydration mismatch is one in some frameworks) and uncaught errors of the page, collected from now on. */
function errorsOf(page: Page): string[] {
  const errors: string[] = []
  page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type()) && !message.text().includes(GPU)) errors.push(message.text())
  })
  page.on('pageerror', (error) => errors.push(error.message))
  return errors
}

/**
 * Waits until the page has `glass` glass elements, all of them drawn on the webgl2 tier, each in its own canvas.
 * A slide to confirm starts its glass once it is in view, so the first element that has not drawn is scrolled to.
 */
async function expectDrawn(page: Page, glass: number): Promise<void> {
  await expect(page.locator(GLASS)).toHaveCount(glass)
  const undrawn = (): Promise<string[]> =>
    page.locator(GLASS).evaluateAll((all) => {
      const left = all.filter((element) => !element.matches('[data-glass-tier="webgl2"]'))
      left[0]?.scrollIntoView({ block: 'nearest' })
      return left.map((element) => element.outerHTML.slice(0, 120))
    })
  await expect.poll(undrawn, { timeout: 15_000 }).toEqual([])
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

test('every demo page loads, server-renders the css tier and draws its glass on webgl2', async ({ page, request }) => {
  for (const demo of demos) {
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

test('moving between pages by link keeps the glass working and leaves no canvas behind', async ({ page }) => {
  // Seven pages with real draws, on a software GPU: 7 to 30 s on CI, by the runner. (The whole test's time: no expectation waits longer.)
  test.setTimeout(90_000)
  const errors = errorsOf(page)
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

test('the dialog, the menu and the select open and close, and a link leaves no popup or toast behind', async ({
  page,
}) => {
  test.setTimeout(90_000)
  const errors = errorsOf(page)
  await page.goto('/components')
  await expectDrawn(page, 17)
  // By the keys: a click waits for the page to hold still between two frames, and a popup's glass takes a second a
  // frame on a software GPU.
  const button = (name: string): Locator => page.getByRole('button', { name })

  const dialog = page.getByRole('dialog', { name: 'Rename board' })
  await button('Open dialog').press('Enter')
  await expect(dialog).toBeVisible()
  await button('Cancel').press('Enter')
  await expect(dialog).toBeHidden({ timeout: 15_000 })

  const menu = page.getByRole('menu')
  await button('Open menu').press('Enter')
  await expect(menu).toBeVisible()
  await page.getByRole('menuitem', { name: 'Copy' }).press('Enter')
  await expect(menu).toBeHidden({ timeout: 15_000 })

  const role = page.getByRole('combobox', { name: 'Role' })
  const admin = page.getByRole('option', { name: 'Admin' })
  await role.press('Enter')
  await expect(admin).toBeVisible()
  await admin.press('Enter')
  await expect(admin).toBeHidden({ timeout: 15_000 })
  await expect(role).toHaveText('Admin')

  // Left with a toast and a popover on the page. (The click is the link's alone: a press outside shuts the popover.)
  await button('Show toast').press('Enter')
  await expect(page.locator('[data-glass-toast]')).toHaveCount(1)
  await button('Open popover').press('Enter')
  await expect(page.getByRole('dialog', { name: 'Remind me' })).toBeVisible()
  await page.getByRole('navigation', { name: 'Demos' }).getByRole('link', { name: 'Glass' }).dispatchEvent('click')
  await expect(page).toHaveURL('/glass')
  await expectDrawn(page, 3)
  // (Next keeps the page you left in the document, hidden and with its glass taken off.)
  await expect(page.locator('[data-glass-popup]:visible, dialog:visible')).toHaveCount(0)
  await expect(page.locator('[data-glass-toaster], [data-glass-toast]')).toHaveCount(0)
  await expect(page.locator('canvas:not([data-glass-canvas], .backdrop)')).toHaveCount(0)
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

// The theme toggle in the header turns the theme behind a wave (`turnTheme`); the Sweep page changes a route behind one.
const WAVE = 'canvas[data-sweep-band]'
const ROOT = 'html'
const TOGGLE = 'Toggle theme'

test('the header toggle turns the theme behind a wave and leaves no wave, context or layer behind', async ({
  page,
}) => {
  test.setTimeout(90_000)
  const errors = errorsOf(page)
  await page.goto('/glass')
  await expectDrawn(page, 3)
  const root = page.locator(ROOT)
  await expect(root).not.toHaveAttribute('data-theme', /.+/u)
  await page.getByRole('button', { name: TOGGLE }).click()
  // The wave is on the page while the theme turns behind it.
  await expect(page.locator(WAVE)).toHaveCount(1, { timeout: 15_000 })
  await expect(root).toHaveAttribute('data-theme', 'dark', { timeout: 15_000 })
  await expect(page.locator(WAVE)).toHaveCount(0, { timeout: 30_000 })
  await expect(root).not.toHaveAttribute('data-sweep', /.*/u)
  // The glass is still drawn, one canvas each, and the turn left no canvas, layer or context of its own.
  await expectDrawn(page, 3)
  await expect(page.locator('canvas[data-page-lean], style[data-sweep-cut]')).toHaveCount(0)
  expect(await page.locator('canvas:not([data-glass-canvas]):not(.backdrop)').count()).toBe(0)
  // And back.
  await page.getByRole('button', { name: TOGGLE }).click()
  await expect(root).toHaveAttribute('data-theme', 'light', { timeout: 15_000 })
  await expect(page.locator(WAVE)).toHaveCount(0, { timeout: 30_000 })
  await expectDrawn(page, 3)
  expect(errors).toEqual([])
})

test('under reduced motion the theme turns in a cross-fade, with no wave', async ({ page }) => {
  const errors = errorsOf(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/glass')
  await expectDrawn(page, 3)
  await page.getByRole('button', { name: TOGGLE }).click()
  await expect(page.locator(ROOT)).toHaveAttribute('data-theme', 'dark', { timeout: 15_000 })
  await expect(page.locator(WAVE)).toHaveCount(0)
  expect(errors).toEqual([])
})

test('the toggle works from every page, the home page too', async ({ page }) => {
  test.setTimeout(90_000)
  const errors = errorsOf(page)
  await page.goto('/')
  await page.getByRole('button', { name: TOGGLE }).click()
  await expect(page.locator(ROOT)).toHaveAttribute('data-theme', 'dark', { timeout: 15_000 })
  await expect(page.locator(WAVE)).toHaveCount(0, { timeout: 30_000 })
  await expect(page.locator(CANVASES)).toHaveCount(0)
  expect(errors).toEqual([])
})

// The header toggle stores the theme (localStorage `liquidglass-theme`) and an inline script in the head
// puts it back on <html data-theme> before first paint, so a reload shows no flash of the other theme.
/** The theme on <html> right now, read without waiting for anything. */
const themeNow = (page: Page): Promise<string | null> =>
  page.evaluate(() => document.documentElement.dataset['theme'] ?? null)

test('the theme stays after a reload, on <html> before the page hydrates', async ({ page }) => {
  test.setTimeout(120_000)
  const errors = errorsOf(page)
  await page.goto('/glass')
  await expectDrawn(page, 3)
  await page.getByRole('button', { name: TOGGLE }).click()
  await expect(page.locator(ROOT)).toHaveAttribute('data-theme', 'dark', { timeout: 15_000 })
  await expect(page.locator(WAVE)).toHaveCount(0, { timeout: 30_000 })
  expect(await page.evaluate(() => localStorage.getItem('liquidglass-theme'))).toBe('dark')
  // The document has only been parsed: no hydration yet, and the theme is already there.
  await page.reload({ waitUntil: 'domcontentloaded' })
  expect(await themeNow(page)).toBe('dark')
  await expectDrawn(page, 3)
  // The toggle turns the restored theme into the other one, and that one stays too.
  await page.getByRole('button', { name: TOGGLE }).click()
  await expect(page.locator(ROOT)).toHaveAttribute('data-theme', 'light', { timeout: 15_000 })
  await expect(page.locator(WAVE)).toHaveCount(0, { timeout: 30_000 })
  expect(await page.evaluate(() => localStorage.getItem('liquidglass-theme'))).toBe('light')
  await page.reload({ waitUntil: 'domcontentloaded' })
  expect(await themeNow(page)).toBe('light')
  expect(errors).toEqual([])
})

test('a page that was never toggled has no theme, and a blocked storage does not break the toggle', async ({
  page,
}) => {
  test.setTimeout(90_000)
  const errors = errorsOf(page)
  await page.addInitScript(() => {
    // Private mode and blocked storage throw on both reads and writes.
    Storage.prototype.getItem = () => {
      throw new DOMException('blocked', 'SecurityError')
    }
    Storage.prototype.setItem = () => {
      throw new DOMException('blocked', 'SecurityError')
    }
  })
  await page.goto('/glass')
  await expectDrawn(page, 3)
  expect(await themeNow(page)).toBeNull()
  await page.getByRole('button', { name: TOGGLE }).click()
  await expect(page.locator(ROOT)).toHaveAttribute('data-theme', 'dark', { timeout: 15_000 })
  await expect(page.locator(WAVE)).toHaveCount(0, { timeout: 30_000 })
  expect(errors).toEqual([])
})

test('a route changes behind a wave: a client-side navigation with the new page behind it', async ({ page }) => {
  test.setTimeout(90_000)
  const errors = errorsOf(page)
  await page.goto('/sweep')
  await expectDrawn(page, 1)
  await page.evaluate(() => {
    Reflect.set(window, 'stayed', true)
  })
  await page.getByRole('button', { name: 'Sweep to Card' }).click()
  // The wave is on the page while the route changes behind it (a navigation that only fell back would show none).
  await expect(page.locator(WAVE)).toHaveCount(1, { timeout: 15_000 })
  await expect(page).toHaveURL('/card', { timeout: 20_000 })
  await expect(page.locator(WAVE)).toHaveCount(0, { timeout: 30_000 })
  await expect(page.locator(ROOT)).not.toHaveAttribute('data-sweep', /.*/u)
  await expectDrawn(page, 2)
  expect(
    await page.evaluate(() => Reflect.get(window, 'stayed') === true),
    'a page load, not a client-side navigation',
  ).toBe(true)
  expect(errors).toEqual([])
})
