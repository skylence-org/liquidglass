import { expect, test, type Page } from '@playwright/test'

import { skipDraws } from '../../core/e2e/skip-draws.ts'

// The Solid binding's button in real browsers, from the built package (dist, as a user's bundler
// would take it): a <GlassButton> over a canvas backdrop draws on the webgl2 tier and swells under
// a hover. Clock-driven like packages/core/e2e/button.spec.ts: once the glass has drawn, the page's
// clock stands still and each test moves it on (`run`).
const ORIGIN = 'https://liquidglass.test'

// The binding's button logic does not differ by engine, and core/e2e/button.spec.ts runs in all three:
// these run in Chromium only, which saves the CI minutes of two more engines.
test.skip(({ browserName }) => browserName !== 'chromium', 'Chromium only: core/e2e/button.spec.ts covers the engines')

/** Keeps what the glass shader is given, by uniform name. */
function instrument(): void {
  const w = window as unknown as Window & { glass: Record<string, number[]> }
  w.glass = {}
  const P = WebGL2RenderingContext.prototype
  const names = new WeakMap<WebGLUniformLocation, string>()
  // Kept to be called with the context as `this` below.
  // oxlint-disable-next-line typescript/unbound-method
  const locate = P.getUniformLocation
  P.getUniformLocation = function (this: WebGL2RenderingContext, program, name) {
    const at = locate.call(this, program, name)
    if (at !== null) names.set(at, name)
    return at
  }
  // Kept to be called with the context as `this` below.
  // oxlint-disable-next-line typescript/unbound-method
  const set = P.uniform4fv
  P.uniform4fv = function (this: WebGL2RenderingContext, at: WebGLUniformLocation | null, value: Float32List) {
    const name = at === null ? undefined : names.get(at)
    if (name !== undefined) w.glass[name] = [...value]
    set.call(this, at, value)
  }
}

/**
 * The four-colour scene and a GlassButton over it, rendered by Solid from the built packages. The
 * page's import map stands in for a bundler: the packages' bare imports go to the files they
 * would resolve to.
 */
async function mount(page: Page, props = "size: 'xl'"): Promise<void> {
  await page.clock.install()
  await skipDraws(page)
  await page.addInitScript(instrument)
  const files: Record<string, string> = {
    '/glass.css': 'packages/core/glass.css',
    '/core.mjs': 'packages/core/dist/index.mjs',
    '/solid.mjs': 'node_modules/solid-js/dist/solid.js',
    '/solid-web.mjs': 'node_modules/solid-js/web/dist/web.js',
    '/liquidglass-solid.mjs': 'packages/solid/dist/index.mjs',
  }
  await Promise.all(
    Object.entries(files).map(([url, path]) =>
      page.route(`${ORIGIN}${url}`, (route) =>
        route.fulfill({ path, contentType: url.endsWith('.css') ? 'text/css' : 'text/javascript' }),
      ),
    ),
  )
  await page.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html style="background:#fff"><head><link rel="stylesheet" href="/glass.css">
<script type="importmap">{"imports":{"solid-js":"/solid.mjs","solid-js/web":"/solid-web.mjs","@skylence-ai/liquidglass":"/core.mjs","@skylence-ai/liquidglass-solid":"/liquidglass-solid.mjs"}}</script></head>
<body style="margin:0;background:#fff;font-family:Arial,sans-serif">
<canvas id="scene" width="400" height="400" style="position:absolute;left:0;top:0;width:400px;height:400px"></canvas>
<div id="root"></div>
<script type="module">
  import { createComponent, render } from 'solid-js/web'
  import { GlassButton } from '@skylence-ai/liquidglass-solid'
  const scene = document.getElementById('scene')
  const ctx = scene.getContext('2d')
  for (const [x, y, c] of [[0, 0, '#ff0000'], [200, 0, '#00ff00'], [0, 200, '#0000ff'], [200, 200, '#ffff00']]) {
    ctx.fillStyle = c
    ctx.fillRect(x, y, 200, 200)
  }
  render(
    () => createComponent(GlassButton, { id: 'b', style: 'position:absolute;left:80px;top:160px', backdrop: scene, children: 'Play', ${props} }),
    document.getElementById('root'),
  )
  document.body.dataset.ready = ''
</script></body></html>`,
    }),
  )
  await page.setViewportSize({ width: 800, height: 600 })
  await page.goto(`${ORIGIN}/`)
  await page.waitForSelector('body[data-ready]', { state: 'attached' })
}

/** Waits until the button draws on the webgl2 tier, then stops the clock. */
async function drawn(page: Page): Promise<void> {
  await page.waitForFunction(() => document.querySelector<HTMLElement>('#b')?.dataset['glassTier'] === 'webgl2')
  const now = await page.evaluate(() => Date.now())
  await page.clock.pauseAt(now + 1000)
}

const run = (page: Page, ms: number): Promise<void> => page.clock.runFor(ms)
const scaleOf = (page: Page): Promise<number> =>
  page.evaluate(() => Number(document.querySelector<HTMLElement>('#b')?.style.scale ?? '') || 1)
const uniform = (page: Page, name: string): Promise<number[]> =>
  page.evaluate(
    (n) =>
      ((window as unknown as { glass: Record<string, number[]> }).glass[n] ?? []).map((v) => Math.round(v * 1e4) / 1e4),
    name,
  )

/** The middle of the button, on the page. */
async function middle(page: Page): Promise<{ x: number; y: number }> {
  const box = await page.locator('#b').boundingBox()
  if (box === null) throw new Error('no box')
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

test('a GlassButton draws on the webgl2 tier over its backdrop, as a real button of glass', async ({ page }) => {
  await mount(page)
  await drawn(page)
  const button = await page.evaluate(() => {
    const b = document.querySelector<HTMLButtonElement>('#b')
    return {
      tag: b?.tagName,
      type: b?.type,
      text: b?.textContent,
      size: b?.dataset['glassSize'],
      tone: b?.dataset['glassTone'],
      canvases: b?.querySelectorAll('canvas[data-glass-canvas]').length,
    }
  })
  expect(button).toEqual({ tag: 'BUTTON', type: 'button', text: 'Play', size: 'xl', tone: 'light', canvases: 1 })
})

test('the button swells under a hover and a press, and comes back to rest', async ({ page }) => {
  await mount(page)
  await drawn(page)
  const { x, y } = await middle(page)
  await page.mouse.move(x, y)
  await run(page, 2500)
  expect(await scaleOf(page)).toBe(1.04)
  await page.mouse.down()
  await run(page, 2500)
  // A press grows glass to 1.08, or less on glass wider than 150 px, as Liquid Glass UI does.
  expect(await scaleOf(page)).toBe(1.08)
  expect((await uniform(page, 'uLight'))[3]).toBeCloseTo(0.3, 2)
  await page.mouse.up()
  await page.mouse.move(600, 500)
  await run(page, 3000)
  expect(await scaleOf(page)).toBe(1)
  expect(await uniform(page, 'uGlow')).toEqual([0, 0, 0, 0])
})
