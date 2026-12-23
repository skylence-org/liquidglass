import { expect, test, type Page } from '@playwright/test'

// createToaster (toast.ts) as it looks without a backdrop, the css tier: the measures of Liquid Glass UI's GlassToast.
const ORIGIN = 'https://liquidglass.test'

async function serve(p: Page, theme: 'light' | 'dark'): Promise<void> {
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
  window.toaster = createToaster({ expanded: true, gather: false })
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
