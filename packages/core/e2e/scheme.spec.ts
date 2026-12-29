import { expect, test, type Page } from '@playwright/test'

// `--glass-scheme: dark` (or `light`), set by the page on any element around the glass: how a site that marks its dark
// theme with a class of its own (here `scheme-dark` on <html>) says so. glass.css reads it with style queries, the
// controls that paint their own theme read it from the computed style (#218).
const ORIGIN = 'https://liquidglass.test'

const HOOK = '<style>html.scheme-dark { --glass-scheme: dark } html.scheme-light { --glass-scheme: light }</style>'

/** One element for every part of glass.css that has a dark look. */
const PARTS = `<div data-glass></div>
<button data-glass data-glass-button></button>
<div data-glass data-glass-button-group></div>
<div data-glass data-glass-card></div>
<div data-glass data-glass-field></div>
<div data-glass-search><span data-glass-fallback></span></div>
<div data-glass data-glass-card data-glass-toast></div>
<button data-glass-toaster-less></button>
<dialog data-glass data-glass-card data-glass-dialog></dialog>
<div data-glass data-glass-card data-glass-popup></div>
<label data-glass-select-name></label>
<div data-glass-select-option data-highlighted></div>
<span data-glass-switch></span>
<span data-glass-slider></span>
<span data-glass-checkbox></span>
<div data-glass-date-reel></div>
<div data-glass data-glass-field data-glass-input></div>
<span data-glass-error-pill></span>
<div data-glass-tabs></div>
<div data-glass-accordion></div>
<div data-glass-slide-confirm></div>`

/** Serves `body` with glass.css and the core as `window.lg`. `html`: attributes of the `<html>`. */
async function serve(p: Page, body: string, html = ''): Promise<void> {
  await p.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await p.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await p.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html ${html}><head><link rel="stylesheet" href="/glass.css"></head><body style="margin:0;background:#fff">${body}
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

/**
 * What each part of the page looks like: its colours, and every `--glass-*` property glass.css has (but for those that
 * only say where a control's colour comes from).
 */
async function looks(p: Page, body: string, html = ''): Promise<Record<string, string>[]> {
  await serve(p, body, html)
  return p.evaluate(() => {
    const css = [...(document.styleSheets[0]?.cssRules ?? [])].map((rule) => rule.cssText).join('')
    const names = new Set(css.match(/--glass-(?!scheme|control-)[\w-]+/gu))
    const all = [...names, 'color', 'background-color', 'border-top-color', 'box-shadow']
    return [...document.querySelectorAll('[data-parts] :not(:has(*))')].map((part) => {
      const style = getComputedStyle(part)
      const look = Object.fromEntries(all.map((name) => [name, style.getPropertyValue(name)]))
      look['part'] = part.outerHTML.slice(0, 80)
      return look
    })
  })
}

const parts = (attributes = ''): string => `<div data-parts ${attributes}>${PARTS}</div>`

test('a class glass.css does not know is light glass; with --glass-scheme on it, every part is dark', async ({
  page: p,
}) => {
  const light = await looks(p, parts())
  const dark = await looks(p, parts(), 'data-theme="dark"')
  for (const [i, part] of dark.entries()) expect(part, 'has a dark look').not.toEqual(light[i])
  expect(await looks(p, parts(), 'class="scheme-dark"')).toEqual(light)
  expect(await looks(p, HOOK + parts(), 'class="scheme-dark"')).toEqual(dark)
})

test('--glass-scheme: light is light glass under a dark system', async ({ page: p }) => {
  const light = await looks(p, parts())
  await p.emulateMedia({ colorScheme: 'dark' })
  expect(await looks(p, HOOK + parts(), 'class="scheme-light"')).toEqual(light)
})

test('the nearest --glass-scheme counts, and a data-theme wins over it', async ({ page: p }) => {
  const light = await looks(p, parts())
  const dark = await looks(p, parts(), 'data-theme="dark"')
  expect(await looks(p, HOOK + parts('style="--glass-scheme: light"'), 'class="scheme-dark"')).toEqual(light)
  expect(await looks(p, HOOK + parts('style="--glass-scheme: dark"'), 'class="scheme-light"')).toEqual(dark)
  expect(await looks(p, HOOK + parts('data-theme="light"'), 'class="scheme-dark"')).toEqual(light)
})

test('a drawn switch, slider and checkbox turn dark with the page that sets --glass-scheme', async ({ page: p }) => {
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await serve(
    p,
    `${HOOK}<div id="all" style="padding:40px;width:300px"><span id="switch"><input type="checkbox"></span>
<span id="slider" style="width:200px"><input type="range" value="0"></span><span id="checkbox"><input type="checkbox"></span></div>`,
  )
  await p.evaluate(() => {
    const { lg } = window as unknown as { lg: typeof import('../src/index.ts') }
    const [toggle, range, box] = ['#switch', '#slider', '#checkbox'].map((s) => document.querySelector<HTMLElement>(s))
    if (!toggle || !range || !box) throw new Error('setup')
    lg.createSwitch(toggle)
    lg.createSlider(range)
    lg.createCheckbox(box)
  })
  await expect(p.locator('#all > [data-glass-tier="webgl2"]')).toHaveCount(3)
  const turn = (name: string, value: string): Promise<void> =>
    p.evaluate(
      ([n, v]) => {
        document.documentElement.setAttribute(n, v)
      },
      [name, value] as const,
    )
  for (const id of ['switch', 'slider', 'checkbox']) {
    const shot = async (): Promise<string> => (await p.locator(`#${id}`).screenshot()).toString('base64')
    // One control at a time, each through the themes.
    /* oxlint-disable no-await-in-loop */
    const light = await shot()
    await turn('data-theme', 'dark')
    await expect.poll(shot, id).not.toBe(light)
    const dark = await shot()
    await turn('data-theme', '')
    await expect.poll(shot, id).toBe(light)
    await turn('class', 'scheme-dark')
    await expect.poll(shot, `${id} by --glass-scheme`).toBe(dark)
    await turn('class', '')
    await expect.poll(shot, id).toBe(light)
    /* oxlint-enable no-await-in-loop */
  }
})
