import { expect, test, type Page } from '@playwright/test'

// createTabs' behaviour: the WAI-ARIA tabs pattern (roving tabindex, arrows, Home and End, automatic and
// manual activation, orientation, panels a tab controls), a value that is the page's (controlled) or the
// tabs', and a hidden input a form can submit. On the css tier, so that no glass is involved: the same
// elements, with the lens drawn over them, are the webgl2 tier's (see below).
const ORIGIN = 'https://liquidglass.test'

/** Serves `body` and the script that makes the tabs (core from packages/core/dist, glass.css). */
async function open(p: Page, body: string, script: string, style = ''): Promise<void> {
  await p.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await p.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await p.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"><style>${style}</style></head><body style="margin:0">
<input id="before" aria-label="before">${body}<input id="after" aria-label="after">
<script type="module">
  import { createTabs } from '/core.mjs'
  window.heard = []
  const list = document.getElementById('tabs')
  ${script}
</script></body></html>`,
    }),
  )
  await p.goto(`${ORIGIN}/`)
}

const TABS = `
<div id="tabs" data-glass-tabs aria-label="Range">
  <button type="button" role="tab" data-value="day" aria-controls="p-day">Day</button>
  <button type="button" role="tab" data-value="week" aria-controls="p-week">Week</button>
  <button type="button" role="tab" data-value="month" aria-controls="p-month">Month</button>
</div>
<div id="p-day">Days</div><div id="p-week">Weeks</div><div id="p-month">Months</div>`
const MAKE = (options = '') =>
  `window.tabs = createTabs(list, { tier: 'css', onValueChange: (v) => window.heard.push(v), ${options} })`

const selected = (p: Page): Promise<string | null> =>
  p.evaluate(() => document.querySelector<HTMLElement>('[role=tab][aria-selected=true]')?.dataset['value'] ?? null)
const heard = (p: Page): Promise<string[]> => p.evaluate(() => (window as unknown as { heard: string[] }).heard)
const focused = (p: Page): Promise<string | null> =>
  p.evaluate(
    () => (document.activeElement as HTMLElement | null)?.dataset['value'] ?? document.activeElement?.id ?? null,
  )

test.describe('tabs behaviour', () => {
  test('marks the list, the tabs and the panels as the pattern asks', async ({ page }) => {
    await open(page, TABS, MAKE())
    const state = await page.evaluate(() => {
      const list = document.querySelector<HTMLElement>('#tabs')!
      return {
        role: list.getAttribute('role'),
        orientation: list.getAttribute('aria-orientation'),
        tabs: [...list.querySelectorAll('[role=tab]')].map((t) => ({
          selected: t.getAttribute('aria-selected'),
          tabindex: t.getAttribute('tabindex'),
          hasId: t.id !== '',
          controls: t.getAttribute('aria-controls'),
        })),
        panels: ['p-day', 'p-week', 'p-month'].map((id) => {
          const p = document.querySelector<HTMLElement>(`#${id}`)!
          return {
            role: p.getAttribute('role'),
            hidden: p.hidden,
            by: p.getAttribute('aria-labelledby') === document.querySelector(`[aria-controls=${id}]`)!.id,
          }
        }),
      }
    })
    expect(state.role).toBe('tablist')
    expect(state.orientation).toBe('horizontal')
    // The first tab that can be reached is selected, and the one tab stop.
    expect(state.tabs.map((t) => [t.selected, t.tabindex, t.hasId])).toEqual([
      ['true', '0', true],
      ['false', '-1', true],
      ['false', '-1', true],
    ])
    expect(state.panels).toEqual([
      { role: 'tabpanel', hidden: false, by: true },
      { role: 'tabpanel', hidden: true, by: true },
      { role: 'tabpanel', hidden: true, by: true },
    ])
  })

  test('marks the list data-glass-tabs for glass.css itself, and takes off only a mark it put there', async ({
    page,
  }) => {
    await open(page, TABS.replace(' data-glass-tabs', ''), MAKE())
    const list = page.locator('#tabs')
    await expect(list).toHaveAttribute('data-glass-tabs', '')
    expect(await list.evaluate((e) => getComputedStyle(e).display)).toBe('inline-flex')
    await page.evaluate(() => {
      ;(window as unknown as { tabs: { destroy(): void } }).tabs.destroy()
    })
    await expect(list).not.toHaveAttribute('data-glass-tabs')
    await open(page, TABS, MAKE())
    await page.evaluate(() => {
      ;(window as unknown as { tabs: { destroy(): void } }).tabs.destroy()
    })
    await expect(list).toHaveAttribute('data-glass-tabs', '')
  })

  test('a value given selects it, and null selects none (the first tab is then the tab stop)', async ({ page }) => {
    await open(page, TABS, MAKE("value: 'month'"))
    expect(await selected(page)).toBe('month')
    expect(await page.evaluate(() => document.querySelector<HTMLElement>('#p-month')!.hidden)).toBe(false)
    const none = await page.context().newPage()
    await open(none, TABS, MAKE('value: null'))
    expect(await selected(none)).toBeNull()
    expect(await none.evaluate(() => document.querySelector('[role=tab]')!.getAttribute('tabindex'))).toBe('0')
  })

  test('is one tab stop: Tab goes to the selected tab, then past the list to its panel', async ({ page }) => {
    await open(page, TABS, MAKE("value: 'week'"))
    await page.locator('#before').focus()
    await page.keyboard.press('Tab')
    expect(await focused(page)).toBe('week')
    await page.keyboard.press('Tab')
    expect(await focused(page)).toBe('p-week')
    await page.keyboard.press('Tab')
    expect(await focused(page)).toBe('after')
  })

  test('a focused tab shows its ring as an outline, which forced colours keep', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' })
    await open(page, TABS, MAKE("value: 'week'"))
    await page.locator('#before').focus()
    await page.keyboard.press('Tab')
    expect(await focused(page)).toBe('week')
    // (Forced colours take every box-shadow away, so a ring drawn as one is gone there.)
    const ring = await page.evaluate(() => {
      const style = getComputedStyle(document.activeElement ?? document.body)
      return [style.outlineStyle, style.outlineWidth]
    })
    expect(ring).toEqual(['solid', '2px'])
  })

  test('a click selects, calls onValueChange once, and a click on the selected tab calls nothing', async ({ page }) => {
    await open(page, TABS, MAKE())
    await page.locator('[data-value=month]').click()
    expect(await selected(page)).toBe('month')
    await page.locator('[data-value=month]').click()
    expect(await heard(page)).toEqual(['month'])
    expect(await page.evaluate(() => (window as unknown as { tabs: { value: string } }).tabs.value)).toBe('month')
  })

  test('a disabled tab is skipped by the keys and does not take a click', async ({ page }) => {
    await open(page, TABS.replace('data-value="week"', 'data-value="week" disabled'), MAKE())
    await page.locator('[data-value=day]').focus()
    await page.keyboard.press('ArrowRight')
    expect(await selected(page)).toBe('month')
    expect(await focused(page)).toBe('month')
    await page.locator('[data-value=week]').click({ force: true })
    expect(await selected(page)).toBe('month')
    expect(await heard(page)).toEqual(['month'])
  })

  test('arrows, Home and End move focus and select (automatic activation), and wrap', async ({ page }) => {
    await open(page, TABS, MAKE())
    await page.locator('[data-value=day]').focus()
    await page.keyboard.press('ArrowLeft')
    expect([await focused(page), await selected(page)]).toEqual(['month', 'month'])
    await page.keyboard.press('ArrowRight')
    expect([await focused(page), await selected(page)]).toEqual(['day', 'day'])
    await page.keyboard.press('End')
    expect(await selected(page)).toBe('month')
    await page.keyboard.press('Home')
    expect(await selected(page)).toBe('day')
    // The roving tab stop followed.
    expect(
      await page.evaluate(() => [...document.querySelectorAll('[role=tab]')].map((t) => t.getAttribute('tabindex'))),
    ).toEqual(['0', '-1', '-1'])
  })

  test('manual activation: arrows only move focus; Enter and Space select', async ({ page }) => {
    await open(page, TABS, MAKE("activation: 'manual'"))
    await page.locator('[data-value=day]').focus()
    await page.keyboard.press('ArrowRight')
    expect([await focused(page), await selected(page)]).toEqual(['week', 'day'])
    expect(await heard(page)).toEqual([])
    await page.keyboard.press('Enter')
    expect(await selected(page)).toBe('week')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Space')
    expect(await selected(page)).toBe('month')
    expect(await heard(page)).toEqual(['week', 'month'])
  })

  test('a tab that is not a button is chosen with Enter and Space', async ({ page }) => {
    const divs = TABS.replaceAll('<button type="button"', '<div tabindex="-1"').replaceAll('</button>', '</div>')
    await open(page, divs, MAKE("activation: 'manual'"))
    await page.locator('[data-value=day]').focus()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Space')
    expect(await selected(page)).toBe('week')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Enter')
    expect(await selected(page)).toBe('month')
  })

  test('vertical: up and down move, left and right do not', async ({ page }) => {
    await open(page, TABS, MAKE("orientation: 'vertical'"))
    expect(
      await page.evaluate(() => document.querySelector<HTMLElement>('#tabs')!.getAttribute('aria-orientation')),
    ).toBe('vertical')
    await page.locator('[data-value=day]').focus()
    await page.keyboard.press('ArrowRight')
    expect(await selected(page)).toBe('day')
    await page.keyboard.press('ArrowDown')
    expect(await selected(page)).toBe('week')
    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('ArrowUp')
    expect(await selected(page)).toBe('month')
  })

  test('right to left: the arrows swap', async ({ page }) => {
    await open(page, TABS.replace('id="tabs"', 'id="tabs" dir="rtl"'), MAKE())
    await page.locator('[data-value=day]').focus()
    await page.keyboard.press('ArrowLeft')
    expect(await selected(page)).toBe('week')
  })

  test('controlled: a choice calls onValueChange and selects nothing until select() says so', async ({ page }) => {
    await open(page, TABS, MAKE('controlled: true'))
    await page.locator('[data-value=month]').click()
    expect(await selected(page)).toBe('day')
    expect(await heard(page)).toEqual(['month'])
    await page.keyboard.press('ArrowLeft')
    expect(await selected(page)).toBe('day')
    await page.evaluate(() => {
      ;(window as unknown as { tabs: { select(v: string): void } }).tabs.select('month')
    })
    expect(await selected(page)).toBe('month')
    // select() is the page's: it is not a choice.
    expect(await heard(page)).toEqual(['month', 'week'])
  })

  test('a hidden input of the name holds the value, for a form', async ({ page }) => {
    await open(page, `<form id="f">${TABS}</form>`, MAKE("name: 'range'"))
    const data = (): Promise<string> =>
      page.evaluate(() =>
        new URLSearchParams(
          new FormData(document.querySelector<HTMLFormElement>('#f')!) as unknown as Record<string, string>,
        ).toString(),
      )
    expect(await data()).toBe('range=day')
    await page.locator('[data-value=week]').click()
    expect(await data()).toBe('range=week')
    await page.evaluate(() => {
      ;(window as unknown as { tabs: { select(v: string | null): void } }).tabs.select(null)
    })
    expect(await data()).toBe('range=')
  })

  test('tabs added or disabled later are marked too', async ({ page }) => {
    await open(page, TABS, MAKE())
    await page.evaluate(() => {
      const t = document.createElement('button')
      t.setAttribute('role', 'tab')
      t.dataset['value'] = 'year'
      t.textContent = 'Year'
      document.querySelector<HTMLElement>('#tabs')!.append(t)
    })
    await expect(page.locator('[data-value=year]')).toHaveAttribute('tabindex', '-1')
    await expect(page.locator('[data-value=year]')).toHaveAttribute('aria-selected', 'false')
    await page.locator('[data-value=day]').focus()
    await page.keyboard.press('End')
    expect(await selected(page)).toBe('year')
  })

  test('destroy takes the listeners off, twice over', async ({ page }) => {
    await open(page, TABS, MAKE())
    await page.evaluate(() => {
      const t = (window as unknown as { tabs: { destroy(): void } }).tabs
      t.destroy()
      t.destroy()
    })
    await page.locator('[data-value=month]').click()
    expect(await selected(page)).toBe('day')
    expect(await heard(page)).toEqual([])
  })

  test('one tabs per element: a second call returns the first', async ({ page }) => {
    await open(page, TABS, MAKE() + '; window.same = createTabs(list) === window.tabs')
    expect(await page.evaluate(() => (window as unknown as { same: boolean }).same)).toBe(true)
  })
})
