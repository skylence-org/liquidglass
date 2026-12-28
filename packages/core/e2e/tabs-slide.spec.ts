import { expect, test, type Page } from '@playwright/test'

// The flat pill of tabs without glass (the css tier) sliding to the chosen tab. The animation is paused as it
// starts and set to the time a test asks about, so nothing here waits.
const ORIGIN = 'https://liquidglass.test'
type W = Window & { tabs: { select(value: string | null): void }; way: Animation[] }

async function open(p: Page, options = ''): Promise<void> {
  await p.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await p.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await p.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"></head><body style="margin:0;background:#fff">
<div id="tabs" data-glass-tabs aria-label="Range">${['day', 'week', 'month']
        .map(
          (v, i) =>
            `<button type="button" role="tab" data-value="${v}"><span style="display:inline-block;width:${24 + 16 * i}px"></span></button>`,
        )
        .join('')}</div>
<script type="module">
  import { createTabs } from '/core.mjs'
  window.way = []
  const animate = Element.prototype.animate
  Element.prototype.animate = function (...args) {
    const animation = animate.apply(this, args)
    animation.pause()
    window.way.push(animation)
    return animation
  }
  window.tabs = createTabs(document.getElementById('tabs'), { tier: 'css', value: 'day', ${options} })
</script></body></html>`,
    }),
  )
  await p.goto(`${ORIGIN}/`)
}

/** Puts the last slide `ms` on its way, and says where the pill is drawn: its left edge and width in the page. */
const at = (p: Page, ms: number): Promise<{ left: number; width: number }> =>
  p.evaluate((time) => {
    const last = (window as unknown as W).way.at(-1)
    if (last !== undefined) last.currentTime = time
    const tab = document.querySelector('[aria-selected="true"]')
    if (tab === null) throw new Error('no tab is selected')
    const pill = getComputedStyle(tab, '::before')
    const moved = new DOMMatrix(pill.transform).e
    return { left: tab.getBoundingClientRect().left + moved, width: Number(pill.width.replace('px', '')) }
  }, ms)

const box = (p: Page, value: string): Promise<{ left: number; width: number }> =>
  p.evaluate((v) => {
    const { left, width } = document.querySelector(`[data-value="${v}"]`)!.getBoundingClientRect()
    return { left, width }
  }, value)

const select = (p: Page, value: string | null): Promise<void> =>
  p.evaluate((v) => {
    ;(window as unknown as W).tabs.select(v)
  }, value)

const slides = (p: Page): Promise<number> => p.evaluate(() => (window as unknown as W).way.length)
const sliding = (p: Page): Promise<boolean> =>
  p.evaluate(() => Object.hasOwn(document.querySelector<HTMLElement>('#tabs')!.dataset, 'glassSliding'))

test.describe('the pill of tabs without glass', () => {
  test('slides to the tab clicked, on the spring of the lens', async ({ page }) => {
    await open(page)
    const [day, month] = [await box(page, 'day'), await box(page, 'month')]
    await page.click('[data-value=month]')
    expect(await sliding(page)).toBe(true)
    const start = await at(page, 0)
    expect(start.left).toBeCloseTo(day.left, 1)
    expect(start.width).toBeCloseTo(day.width, 1)
    // The spring (omega 14, zeta 0.75) in closed form, 100 ms on: x(t) = 1 - e^(-zeta w t) (cos wd t + (zeta w / wd) sin wd t).
    const [decay, wd] = [14 * 0.75, 14 * Math.sqrt(1 - 0.75 ** 2)]
    const gone = 1 - Math.exp(-decay * 0.1) * (Math.cos(wd * 0.1) + (decay / wd) * Math.sin(wd * 0.1))
    const middle = await at(page, 100)
    expect(middle.width).toBeCloseTo(day.width + (month.width - day.width) * gone, 0)
    expect(middle.left).toBeCloseTo(day.left + (month.left - day.left) * gone, 0)
  })

  test('is the flat highlight again once it is there', async ({ page }) => {
    await open(page)
    const fill = (): Promise<string> =>
      page.evaluate(() => getComputedStyle(document.querySelector('[aria-selected="true"]')!).backgroundColor)
    const flat = await fill()
    await page.click('[data-value=month]')
    expect(await fill()).toBe('rgba(0, 0, 0, 0)')
    await page.evaluate(() => (window as unknown as W).way.at(-1)?.finish())
    await expect.poll(() => sliding(page)).toBe(false)
    expect(await fill()).toBe(flat)
  })

  test('turns round from where it is when another tab is chosen on its way', async ({ page }) => {
    await open(page)
    await page.click('[data-value=month]')
    const middle = await at(page, 100)
    await page.click('[data-value=day]')
    const turned = await at(page, 0)
    expect(turned.left).toBeCloseTo(middle.left, 0)
    expect(turned.width).toBeCloseTo(middle.width, 0)
    // It was going right, and still does for a moment.
    expect((await at(page, 1000 / 60)).left).toBeGreaterThan(turned.left)
  })

  test('slides when the page selects (controlled), and not when it selects the same tab or none', async ({ page }) => {
    await open(page, 'controlled: true')
    await page.click('[data-value=month]')
    expect(await slides(page)).toBe(0)
    await select(page, 'month')
    expect(await slides(page)).toBe(1)
    await select(page, 'month')
    expect([await slides(page), await sliding(page)]).toEqual([1, true])
    await select(page, null)
    expect([await slides(page), await sliding(page)]).toEqual([1, false])
  })

  test('is there at once when a key chose the tab, or under reduced motion', async ({ page }) => {
    await open(page)
    await page.focus('[data-value=day]')
    await page.keyboard.press('ArrowRight')
    expect([await slides(page), await sliding(page)]).toEqual([0, false])
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.click('[data-value=month]')
    expect([await slides(page), await sliding(page)]).toEqual([0, false])
  })
})
