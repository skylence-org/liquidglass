import { expect, test, type Page } from '@playwright/test'

import { tabKey } from './tab-key.ts'

// The button group's behaviour, from a page of plain markup: the browser's own focus, keys and
// clicks on real buttons. No glass is drawn here (tier css): its look is button-group-glass.spec.ts.
const ORIGIN = 'https://liquidglass.test'

type Lg = typeof import('../src/index.ts')
type TestWindow = Window & {
  lg: Lg
  group: import('../src/index.ts').GlassButtonGroup
  log: string[]
}

/** A page with the markup and the script that makes the group of #g (with these options) once it has loaded. */
async function mount(page: Page, html: string, options = '{}', setup = ''): Promise<void> {
  await page.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await page.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await page.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"></head>
<body style="margin:0;font-family:Arial,sans-serif">
<button id="before" type="button">before</button>
${html}
<button id="after" type="button">after</button>
<script type="module">
  import * as lg from '/core.mjs'
  window.lg = lg
  window.log = []
  const g = document.querySelector('#g')
  window.group = lg.createButtonGroup(g, { tier: 'css', onValueChange: (v) => window.log.push(v.join(',')), ...${options} })
  ${setup}
  document.body.dataset.ready = ''
</script></body></html>`,
    }),
  )
  await page.goto(`${ORIGIN}/`)
  await page.waitForSelector('body[data-ready]', { state: 'attached' })
}

const row = `<div id="g"><button id="a" type="button" value="a">A</button><button id="b" type="button" value="b">B</button><button id="c" type="button" value="c">C</button></div>`
const focused = (page: Page): Promise<string> => page.evaluate(() => document.activeElement?.id ?? '')
const attr = (page: Page, id: string, name: string): Promise<string | null> =>
  page.evaluate(([i, n]) => document.querySelector(`#${i}`)?.getAttribute(n ?? '') ?? null, [id, name])
const tabindexes = (page: Page): Promise<string[]> =>
  page.evaluate(() => [...document.querySelectorAll('#g button')].map((b) => b.getAttribute('tabindex') ?? ''))

test('the group is a toolbar with one tab stop, and the arrow keys, Home and End move between its items', async ({
  page,
}) => {
  await mount(page, row)
  expect(await attr(page, 'g', 'role')).toBe('toolbar')
  expect(await attr(page, 'g', 'aria-orientation')).toBe('horizontal')
  expect(await tabindexes(page)).toEqual(['0', '-1', '-1'])
  await page.focus('#before')
  await page.keyboard.press(tabKey())
  expect(await focused(page)).toBe('a')
  await page.keyboard.press('ArrowRight')
  expect(await focused(page)).toBe('b')
  expect(await tabindexes(page)).toEqual(['-1', '0', '-1'])
  await page.keyboard.press('End')
  expect(await focused(page)).toBe('c')
  await page.keyboard.press('ArrowRight')
  expect(await focused(page)).toBe('a')
  await page.keyboard.press('ArrowLeft')
  expect(await focused(page)).toBe('c')
  await page.keyboard.press('Home')
  expect(await focused(page)).toBe('a')
  // The whole group is one stop: Tab leaves it, and Shift+Tab comes back to the item it left.
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press(tabKey())
  expect(await focused(page)).toBe('after')
  await page.keyboard.press(`Shift+${tabKey()}`)
  expect(await focused(page)).toBe('b')
})

test('the keys stop at the ends with loop off, and a column takes the up and down keys', async ({ page }) => {
  await mount(page, row, '{ loop: false }')
  await page.focus('#c')
  await page.keyboard.press('ArrowRight')
  expect(await focused(page)).toBe('c')
  await page.keyboard.press('ArrowLeft')
  expect(await focused(page)).toBe('b')
  const column = await page.context().newPage()
  await mount(column, row, "{ orientation: 'vertical' }")
  await column.focus('#a')
  await column.keyboard.press('ArrowRight')
  expect(await focused(column)).toBe('a')
  await column.keyboard.press('ArrowDown')
  expect(await focused(column)).toBe('b')
  await column.keyboard.press('ArrowUp')
  expect(await focused(column)).toBe('a')
  expect(await attr(column, 'g', 'aria-orientation')).toBe('vertical')
})

test('the arrow keys follow the text direction', async ({ page }) => {
  await mount(page, `<div dir="rtl">${row}</div>`)
  await page.focus('#a')
  await page.keyboard.press('ArrowLeft')
  expect(await focused(page)).toBe('b')
  await page.keyboard.press('ArrowRight')
  expect(await focused(page)).toBe('a')
})

test('a disabled button is skipped; a disabled group keeps its tab stop and takes no click', async ({ page }) => {
  await mount(
    page,
    `<div id="g"><button id="a" type="button">A</button><button id="b" type="button" disabled>B</button><button id="c" type="button">C</button></div>`,
    '{}',
    "for (const b of g.querySelectorAll('button')) b.addEventListener('click', () => window.log.push('click ' + b.id))",
  )
  await page.focus('#a')
  await page.keyboard.press('ArrowRight')
  expect(await focused(page)).toBe('c')
  await page.evaluate(() => {
    ;(window as unknown as TestWindow).group.setDisabled(true)
  })
  expect(await attr(page, 'c', 'aria-disabled')).toBe('true')
  expect(await attr(page, 'b', 'aria-disabled')).toBeNull()
  expect(await tabindexes(page)).toEqual(['-1', '-1', '0'])
  await page.keyboard.press('ArrowLeft')
  expect(await focused(page)).toBe('a')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Space')
  await page.locator('#c').dispatchEvent('click')
  expect(await page.evaluate(() => (window as unknown as TestWindow).log)).toEqual([])
  await page.evaluate(() => {
    ;(window as unknown as TestWindow).group.setDisabled(false)
  })
  expect(await attr(page, 'c', 'aria-disabled')).toBeNull()
  await page.keyboard.press('Enter')
  expect(await page.evaluate(() => (window as unknown as TestWindow).log)).toEqual(['click a'])
})

test('a single selection is a radio group: the arrow keys pick, a click picks, none can be put back', async ({
  page,
}) => {
  await mount(page, row, "{ selection: 'single', value: ['b'] }")
  expect(await attr(page, 'g', 'role')).toBe('radiogroup')
  expect(await attr(page, 'b', 'role')).toBe('radio')
  expect(await attr(page, 'b', 'aria-checked')).toBe('true')
  expect(await attr(page, 'a', 'aria-checked')).toBe('false')
  expect(await attr(page, 'b', 'data-state')).toBe('on')
  // The checked one holds the tab stop.
  expect(await tabindexes(page)).toEqual(['-1', '0', '-1'])
  await page.focus('#b')
  await page.keyboard.press('ArrowRight')
  expect(await focused(page)).toBe('c')
  expect(await attr(page, 'c', 'aria-checked')).toBe('true')
  expect(await attr(page, 'b', 'aria-checked')).toBe('false')
  await page.click('#a')
  expect(await attr(page, 'a', 'aria-checked')).toBe('true')
  await page.click('#a')
  expect(await attr(page, 'a', 'aria-checked')).toBe('true')
  expect(await page.evaluate(() => (window as unknown as TestWindow).log)).toEqual(['c', 'a'])
  expect(await page.evaluate(() => (window as unknown as TestWindow).group.value)).toEqual(['a'])
})

test('a multiple selection is toggle buttons; setValue sets them and says nothing', async ({ page }) => {
  await mount(
    page,
    `<div id="g"><button id="a" type="button" data-value="x" aria-pressed="true">A</button><button id="b" type="button" data-value="y">B</button></div>`,
    "{ selection: 'multiple' }",
    "g.addEventListener('change', () => window.log.push('change'))",
  )
  expect(await attr(page, 'g', 'role')).toBe('toolbar')
  expect(await attr(page, 'a', 'role')).toBeNull()
  expect(await attr(page, 'a', 'aria-pressed')).toBe('true')
  expect(await attr(page, 'b', 'aria-pressed')).toBe('false')
  await page.click('#b')
  expect(await attr(page, 'b', 'aria-pressed')).toBe('true')
  await page.click('#a')
  expect(await attr(page, 'a', 'aria-pressed')).toBe('false')
  expect(await page.evaluate(() => (window as unknown as TestWindow).log)).toEqual(['x,y', 'change', 'y', 'change'])
  await page.evaluate(() => {
    ;(window as unknown as TestWindow).group.setValue(['x'])
  })
  expect(await attr(page, 'a', 'aria-pressed')).toBe('true')
  expect(await attr(page, 'b', 'aria-pressed')).toBe('false')
  expect((await page.evaluate(() => (window as unknown as TestWindow).log)).length).toBe(4)
})

test('a group inside the toolbar is a group of it, and the toolbar keys reach its items', async ({ page }) => {
  await mount(
    page,
    `<div id="g"><div id="one" data-glass-button-group><button id="a" type="button">A</button></div><div id="two" data-glass-button-group><button id="b" type="button">B</button></div></div>`,
    '{}',
    "window.inner = [...g.querySelectorAll('[data-glass-button-group]')].map((e) => lg.createButtonGroup(e, { tier: 'css' }))",
  )
  expect(await attr(page, 'g', 'role')).toBe('toolbar')
  expect(await attr(page, 'one', 'role')).toBe('group')
  expect(await attr(page, 'two', 'role')).toBe('group')
  await page.focus('#a')
  await page.keyboard.press('ArrowRight')
  expect(await focused(page)).toBe('b')
  expect(await tabindexes(page)).toEqual(['-1', '0'])
})

test('taking the group off leaves the markup as it was found', async ({ page }) => {
  await mount(page, row)
  const before = await page.evaluate(() => {
    ;(window as unknown as TestWindow).group.destroy()
    return document.querySelector('#g')?.outerHTML ?? ''
  })
  expect(before).toBe(row)
  await page.focus('#a')
  await page.keyboard.press('ArrowRight')
  expect(await focused(page)).toBe('a')
})

test('a group is tinted glass unless it asks for clear, and takes the mark off with the group', async ({ page }) => {
  await mount(page, row)
  expect(await attr(page, 'g', 'data-glass-material')).toBe('tinted')
  await page.evaluate(() => {
    ;(window as unknown as TestWindow).group.destroy()
  })
  expect(await attr(page, 'g', 'data-glass-material')).toBeNull()
  await mount(page, row, "{ material: 'clear' }")
  expect(await attr(page, 'g', 'data-glass-material')).toBeNull()
})

test('an icon opens into its word under the pointer and with the keyboard focus', async ({ page }) => {
  await mount(
    page,
    `<div id="g" data-glass-size="md"><button id="a" type="button" data-glass-reveal aria-label="Back"><svg width="16" height="16"><circle cx="8" cy="8" r="6"/></svg><span data-glass-word><span>Back</span></span></button><button id="b" type="button">B</button></div>`,
  )
  const word = (): Promise<number> =>
    page.evaluate(
      () => document.querySelector<HTMLElement>('#a [data-glass-word]')?.getBoundingClientRect().width ?? -1,
    )
  const side = (): Promise<number> =>
    page.evaluate(() => document.querySelector('#a')?.getBoundingClientRect().width ?? -1)
  await expect.poll(word).toBe(0)
  const closed = await side()
  expect(closed).toBe(32)
  expect(
    await page.evaluate(() => document.querySelector<HTMLElement>('#a')?.style.getPropertyValue('--glass-word') ?? ''),
  ).toMatch(/^[\d.]+px$/u)
  await page.hover('#a')
  await expect.poll(word).toBeGreaterThan(20)
  expect(await side()).toBeGreaterThan(closed + 28)
  await page.mouse.move(700, 500)
  await expect.poll(word).toBe(0)
  expect(await side()).toBe(closed)
  // The keyboard: focus-visible opens it, blur shuts it.
  await page.focus('#before')
  await page.keyboard.press('Tab')
  expect(await focused(page)).toBe('a')
  await expect.poll(word).toBeGreaterThan(20)
  await page.keyboard.press('ArrowRight')
  await expect.poll(word).toBe(0)
})

test('in forced colours the focused item still shows its ring, an outline in the system colour', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' })
  await mount(page, row)
  await page.focus('#before')
  await page.keyboard.press('Tab')
  expect(await focused(page)).toBe('a')
  const ring = await page.evaluate(() => {
    const item = document.querySelector('#a')
    if (item === null) throw new Error('no item')
    const s = getComputedStyle(item)
    return [s.outlineStyle, s.outlineWidth]
  })
  expect(ring).toEqual(['solid', '2px'])
})
