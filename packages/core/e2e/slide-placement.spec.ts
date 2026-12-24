import { expect, test, type Page } from '@playwright/test'

// Where a slide to confirm's glass canvas sits before and after its first draw: the page must not move
// or grow with it (Liquid Glass UI's docs measure a layout shift of 0.013 at 1280 and 0.039 at 390 over
// five slides, and the canvas reaching 1 px past the viewport at 390).
const ORIGIN = 'https://liquidglass.test'
const FONT = 'ui-sans-serif,system-ui,sans-serif'
test.describe.configure({ timeout: (process.env['CI'] ?? '') === '' ? 30_000 : 120_000 })

type Shifts = Window & { shifts: { value: number; hadRecentInput: boolean }[] }

/** Records every layout shift from the first frame on. */
function watch(): void {
  const w = window as unknown as Shifts
  w.shifts = []
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) {
      const shift = e as PerformanceEntry & { value: number; hadRecentInput: boolean }
      w.shifts.push({ value: shift.value, hadRecentInput: shift.hadRecentInput })
    }
  }).observe({ type: 'layout-shift', buffered: true })
}

/** Five slides in a column with the docs page's gutter, the way its slide page lays them out. */
async function open(p: Page, width: number): Promise<void> {
  await p.setViewportSize({ width, height: 800 })
  await p.addInitScript(watch)
  await p.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await p.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await p.route(`${ORIGIN}/dom-snapshot-*.mjs`, (route) =>
    route.fulfill({
      path: `packages/core/dist/${new URL(route.request().url()).pathname.slice(1)}`,
      contentType: 'text/javascript',
    }),
  )
  const slides = ['sm', 'md', 'lg', 'xl', 'md']
    // (The markup the React component renders: its box is the css's from the first paint.)
    .map(
      (size, i) =>
        `<div class="s" id="s${i}" data-size="${size}" data-glass-slide-confirm="" data-glass-size="${size}">Slide to send $240</div>`,
    )
    .join('')
  await p.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"></head><body style="margin:0;background:#fff;font-family:${FONT}">
<main style="display:flex;flex-direction:column;gap:32px;padding:24px 16px">${slides}</main>
<script type="module">
  import { createSlideToConfirm } from '/core.mjs'
  for (const el of document.querySelectorAll('.s'))
    createSlideToConfirm(el, { size: el.dataset.size, hint: false, shimmer: false, onConfirm: () => {} })
</script></body></html>`,
    }),
  )
  await p.goto(`${ORIGIN}/`)
}

for (const width of [1280, 390]) {
  test(`at ${width} px the glass draws without moving the page or widening it`, async ({ page }) => {
    await open(page, width)
    // The end state: every slide's glass has drawn (the css disc is out).
    await expect(page.locator('.s[data-glass-tier="webgl2"]')).toHaveCount(5, { timeout: 15_000 })
    // One more rendered frame, so that a shift of the last draw is in the record.
    await page.evaluate(
      () =>
        new Promise<void>((done) => {
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              done()
            })
          })
        }),
    )
    const shifts = await page.evaluate(() => (window as unknown as Shifts).shifts)
    expect(shifts.reduce((sum, s) => sum + s.value, 0)).toBe(0)
    const [scroll, inner] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth])
    expect(scroll).toBe(inner)
  })
}
