import { expect, test, type Page } from '@playwright/test'

// createToaster (toast.ts) as it looks without a backdrop, the css tier: the measures of Liquid Glass UI's GlassToast.
const ORIGIN = 'https://liquidglass.test'

async function serve(p: Page, theme: 'light' | 'dark', options = ''): Promise<void> {
  await p.route(ORIGIN + '/glass.css', (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await p.route(ORIGIN + '/core.mjs', (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await p.route(ORIGIN + '/', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html data-theme="${theme}"><head><link rel="stylesheet" href="/glass.css"></head>
<body style="margin:0;font-family:system-ui"><script type="module">
  import { createToaster } from '/core.mjs'
  window.toaster = createToaster({ expanded: true, gather: false, ${options} })
  for (const title of ['One', 'Two']) window.toaster.show({ title, description: 'Friday at 20:00', duration: 0 })
  document.body.dataset.ready = ''
</script></body></html>`,
    }),
  )
  await p.goto(ORIGIN + '/')
  await p.waitForSelector('body[data-ready]', { state: 'attached' })
}

const css = (p: Page, selector: string, name: string): Promise<string> =>
  p.evaluate(([s, n]) => getComputedStyle(document.querySelector(s!)!).getPropertyValue(n!), [selector, name])

test('a toast is as tall as theirs, with the faint line of glass that opens over the page', async ({ page: p }) => {
  await serve(p, 'dark')
  // A line of 14 px text is 19.25: two of them, 2 apart, 2 + 12 round them, and the line itself.
  await expect
    .poll(() => p.evaluate(() => document.querySelector<HTMLElement>('[data-glass-toast]')!.offsetHeight))
    .toBeGreaterThanOrEqual(70)
  expect(await css(p, '[data-glass-toast]', 'border-top-color')).toBe('rgba(255, 255, 255, 0.24)')
  await p.evaluate(() => {
    document.documentElement.dataset['theme'] = 'light'
  })
  expect(await css(p, '[data-glass-toast]', 'border-top-color')).toBe('rgba(0, 0, 0, 0.024)')
})

test('the key that leads to the toasts shows the ring of every other control round them', async ({ page: p }) => {
  await serve(p, 'light')
  await p.keyboard.press('F6')
  await expect(p.locator('[data-glass-toaster]')).toBeFocused()
  expect(await css(p, '[data-glass-toaster]', 'outline')).toContain('2px')
  expect(await css(p, '[data-glass-toaster]', 'outline-color')).toBe('rgb(50, 145, 255)')
  expect(await css(p, '[data-glass-toaster]', 'border-top-left-radius')).toBe('22px')
})

test("the list's buttons are dark on a dark page and light on a light one", async ({ page: p }) => {
  await serve(p, 'dark')
  const [less, clear] = ['[data-glass-toaster-less]', '[data-glass-toaster-clear]']
  expect(await css(p, less, 'background-color')).toBe('rgba(0, 0, 0, 0.9)')
  expect(await css(p, less, 'color')).toBe('rgb(255, 255, 255)')
  expect(await css(p, clear, 'background-color')).toBe('rgba(0, 0, 0, 0.9)')
  await p.evaluate(() => {
    document.documentElement.dataset['theme'] = 'light'
  })
  expect(await css(p, '[data-glass-toaster-clear]', 'background-color')).toBe('rgba(255, 255, 255, 0.9)')
})

const LESS = '[data-glass-toaster-less]'
const CLEAR = '[data-glass-toaster-clear]'
/** The two buttons of the header: how wide each is (`more`: over 50 px), and how much of its word and of its icon is seen. */
const buttons = (p: Page): Promise<{ width: number | 'more'; word: number; icon: number }[]> =>
  p.evaluate(
    (all) =>
      all.map((selector) => {
        const button = document.querySelector<HTMLElement>(selector)!
        const seen = (part: string): number => Number(getComputedStyle(button.querySelector(part)!).opacity)
        return {
          width: button.offsetWidth > 50 ? 'more' : button.offsetWidth,
          word: seen('[data-glass-word]'),
          icon: seen('svg'),
        }
      }),
    [LESS, CLEAR],
  )
/** An icon alone: 12 px, 10 px on either side of it. */
const ICON = { width: 32, word: 0, icon: 1 }
const WORD = { width: 'more', word: 1, icon: 0 }

test('the cross opens into its word under the pointer, and Show less folds into an arrow', async ({ page: p }) => {
  await serve(p, 'light')
  await expect.poll(() => buttons(p)).toEqual([WORD, ICON])
  await p.locator(CLEAR).hover()
  await expect.poll(() => buttons(p)).toEqual([ICON, WORD])
  await p.mouse.move(10, 590)
  await expect.poll(() => buttons(p)).toEqual([WORD, ICON])
})

test('so it does with the focus of the keyboard', async ({ page: p }) => {
  await serve(p, 'light')
  await p.locator(LESS).focus()
  await p.keyboard.press('Shift')
  await expect.poll(() => buttons(p)).toEqual([WORD, ICON])
  await p.locator(CLEAR).focus()
  await expect.poll(() => buttons(p)).toEqual([ICON, WORD])
})

test('both have their name, whatever they show, and the arrow points at the pile', async ({ page: p }) => {
  await serve(p, 'light', "labels: { less: 'Minder', clear: 'Alles weg' }")
  const arrow = (): Promise<string | null> => p.locator(`${LESS} path`).getAttribute('d')
  await expect(p.getByRole('button', { name: 'Minder', exact: true })).toHaveCount(1)
  await expect(p.getByRole('button', { name: 'Alles weg', exact: true })).toHaveCount(1)
  expect(await arrow()).toBe('M6 15l6-6 6 6')
  await p.evaluate(() => {
    ;(window as unknown as { toaster: { configure(settings: object): void } }).toaster.configure({ side: 'bottom' })
  })
  expect(await arrow()).toBe('M6 9l6 6 6-6')
})

test('under reduced motion they change at once', async ({ page: p }) => {
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await serve(p, 'light')
  await expect.poll(() => buttons(p)).toEqual([WORD, ICON])
  await p.locator(CLEAR).hover()
  expect(await p.evaluate(() => document.getAnimations().length)).toBe(0)
  expect(await buttons(p)).toEqual([ICON, WORD])
})

test('a list that was cleared under the pointer opens with the cross the next time', async ({ page: p }) => {
  await serve(p, 'light', 'expanded: undefined')
  await p.locator('[data-glass-toast][data-front]').click()
  await p.locator(CLEAR).click()
  await expect(p.locator('[data-glass-toast]')).toHaveCount(0)
  expect(await p.locator(CLEAR).getAttribute('data-glass-open')).toBeNull()
})

test('a finger, which has no hover, sees both words', async ({ browser, browserName }) => {
  test.skip(browserName !== 'chromium', 'the emulation of a touch screen turns hover off in Chromium')
  const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 700 } })
  const p = await context.newPage()
  await serve(p, 'light')
  expect(await p.evaluate(() => matchMedia('(hover: none)').matches)).toBe(true)
  await expect.poll(() => buttons(p)).toEqual([WORD, WORD])
  await context.close()
})
