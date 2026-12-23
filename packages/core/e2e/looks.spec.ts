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
