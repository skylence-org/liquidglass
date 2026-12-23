import { expect, test, type Page } from '@playwright/test'

// What a component leaves on a page beside its picture: the line height its content inherits, the room its canvas takes,
// the theme it follows without glass, the elements and attributes it writes. (What each looks like is in its own spec.)
const ORIGIN = 'https://liquidglass.test'

type Lg = typeof import('../src/index.ts')
type W = Window & { lg: Lg; writes: number; canvases: HTMLCanvasElement[]; textures: number }

/** Serves `body` with glass.css and the core as `window.lg`. `html`: attributes of the `<html>`. */
async function serve(p: Page, body: string, html = ''): Promise<void> {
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
  await p.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html ${html}><head><link rel="stylesheet" href="/glass.css"></head><body style="margin:0;background:#fff;font-family:Arial,sans-serif">${body}
<script type="module">
  import * as lg from '/core.mjs'
  window.lg = lg
  document.body.dataset.ready = ''
</script></body></html>`,
    }),
  )
  await p.goto(`${ORIGIN}/`)
  await p.waitForSelector('body[data-ready]', { state: 'attached' })
}

/** The `property` of each of these elements, as computed. */
const styles = (p: Page, property: string, selectors: string[]): Promise<string[]> =>
  p.evaluate(
    ([name, all]) => all.map((s) => getComputedStyle(document.querySelector(s) as Element).getPropertyValue(name)),
    [property, selectors] as const,
  )

test('text of another size in a button or a group has a line height of its own size (#115)', async ({ page: p }) => {
  const sizes = ['sm', 'md', 'lg']
  await serve(
    p,
    sizes
      .map(
        (
          size,
        ) => `<button id="b-${size}" data-glass data-glass-button data-glass-size="${size}">A <span style="font-size:20px">B</span></button>
<div data-glass data-glass-button-group data-glass-size="${size}"><button id="i-${size}" data-glass-item>A <span style="font-size:20px">B</span></button></div>`,
      )
      .join(''),
  )
  // Their classes: text-sm (1.25 / 0.875), and text-[13px] and text-[15px] on the page's 1.5.
  const heights = async (suffix: string): Promise<string[]> => {
    const all = ['b', 'i'].flatMap((kind) => sizes.map((size) => `#${kind}-${size}${suffix}`))
    return (await styles(p, 'line-height', all)).map((v) => Number(v.replace('px', '')).toFixed(1))
  }
  expect(await heights('')).toEqual(['19.5', '20.0', '22.5', '19.5', '20.0', '22.5'])
  expect(await heights(' span')).toEqual(['30.0', '28.6', '30.0', '30.0', '28.6', '30.0'])
})

test.describe('the css tier takes the theme its glass takes: the nearest data-theme, else the class of the page (#59 R2)', () => {
  const CONTROLS = `<span id="switch"><input type="checkbox"></span><span id="slider"><input type="range"></span><span id="checkbox"><input type="checkbox"></span>`
  const LIGHT = ['#c6c5c9', '#c6c5c9', 'rgb(0 0 0 / 0.055)']
  const DARK = ['#34353b', '#34353b', 'rgb(255 255 255 / 0.06)']
  for (const [name, html, body, want] of [
    ['light in dark', 'data-theme="dark"', `<div data-theme="light">${CONTROLS}</div>`, LIGHT],
    ['dark in light', 'data-theme="light"', `<div data-theme="dark">${CONTROLS}</div>`, DARK],
    ['dark by the class of the page', 'class="dark"', CONTROLS, DARK],
    ['a data-theme over the class of the page', 'class="dark"', `<div data-theme="light">${CONTROLS}</div>`, LIGHT],
    ['a theme of another name is light', 'class="dark"', `<div data-theme="sepia">${CONTROLS}</div>`, LIGHT],
  ] as const) {
    test(name, async ({ page: p }) => {
      await serve(p, body, html)
      const seen = await p.evaluate(() => {
        const { lg } = window as unknown as W
        const [toggle, range, box] = ['#switch', '#slider', '#checkbox'].map(
          (s) => document.querySelector(s) as HTMLElement,
        )
        if (toggle === undefined || range === undefined || box === undefined) throw new Error('setup')
        lg.createSwitch(toggle, { tier: 'css' })
        lg.createSlider(range, { tier: 'css' })
        lg.createCheckbox(box, { tier: 'css' })
        return [
          getComputedStyle(toggle).getPropertyValue('--glass-switch-track'),
          getComputedStyle(range).getPropertyValue('--glass-slider-track'),
          getComputedStyle(box).getPropertyValue('--glass-checkbox-well'),
        ].map((v) => v.trim())
      })
      expect(seen).toEqual(want)
    })
  }
})

test('a select on the svg tier makes no filter for a button that draws none (#115)', async ({ page: p }) => {
  await serve(p, '<select id="s" aria-label="Role"><option>One</option><option>Two</option></select>')
  const filters = await p.evaluate(() => {
    const { lg } = window as unknown as W
    lg.createSelect(document.querySelector('#s') as HTMLSelectElement)
    return document.querySelectorAll('filter').length
  })
  expect(filters).toBe(0)
})
