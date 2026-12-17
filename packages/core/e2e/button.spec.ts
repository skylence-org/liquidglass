import { expect, test, type Page } from '@playwright/test'

import { skipDraws } from './skip-draws.ts'

// The button: a <button data-glass-button> that is the glass itself, as GlassButton renders it.
// Its look comes from glass.css alone (no Tailwind on this page), its press from createGlass on the
// button. Clock-driven like interactive.spec.ts: once the glass has drawn, the page's clock stands
// still and each test moves it on (`run`).
const ORIGIN = 'https://liquidglass.test'

type Lg = typeof import('../src/index.ts')
type TestWindow = Window & {
  lg: Lg
  /** What the glass shader was last given, by name. */
  glass: Record<string, number[]>
}

/** Keeps what the glass shader is given, by uniform name. */
function instrument(): void {
  const w = window as unknown as TestWindow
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
 * The four-colour scene and an xl button on a page of this colour. `disables`: the button's click
 * disables it, as a button that starts something and waits for it does.
 */
async function mount(page: Page, { background = '#fff', disables = false, head = '' } = {}): Promise<void> {
  await page.clock.install()
  await skipDraws(page)
  await page.addInitScript(instrument)
  await page.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await page.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await page.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html style="background:${background}"><head><link rel="stylesheet" href="/glass.css">${head}</head>
<body style="margin:0;background:${background};font-family:Arial,sans-serif">
<canvas id="scene" width="400" height="400" style="position:absolute;left:0;top:0;width:400px;height:400px"></canvas>
<button id="b" type="button" data-glass data-glass-button data-glass-size="xl" style="position:absolute;left:80px;top:160px">Play</button>
<script type="module">
  import * as lg from '/core.mjs'
  const ctx = document.getElementById('scene').getContext('2d')
  for (const [x, y, c] of [[0, 0, '#ff0000'], [200, 0, '#00ff00'], [0, 200, '#0000ff'], [200, 200, '#ffff00']]) {
    ctx.fillStyle = c
    ctx.fillRect(x, y, 200, 200)
  }
  window.lg = lg
  const b = document.getElementById('b')
  if (${disables}) b.addEventListener('click', () => { b.disabled = true })
  document.body.dataset.ready = ''
</script></body></html>`,
    }),
  )
  await page.setViewportSize({ width: 800, height: 600 })
  await page.goto(`${ORIGIN}/`)
  await page.waitForSelector('body[data-ready]', { state: 'attached' })
}

/** Puts interactive glass on the button over the scene, waits until it draws, then stops the clock. */
async function glass(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as TestWindow
    const b = document.querySelector<HTMLElement>('#b')
    const scene = document.querySelector<HTMLCanvasElement>('#scene')
    if (b === null || scene === null) throw new Error('setup')
    w.lg.createGlass(b, { backdrop: scene, interactive: true })
  })
  await page.waitForFunction(() => document.querySelector<HTMLElement>('#b')?.dataset['glassTier'] === 'webgl2')
  const now = await page.evaluate(() => Date.now())
  await page.clock.pauseAt(now + 1000)
}

const run = (page: Page, ms: number): Promise<void> => page.clock.runFor(ms)
const scaleOf = (page: Page): Promise<number> =>
  page.evaluate(() => Number(document.querySelector<HTMLElement>('#b')?.style.scale ?? '') || 1)
const uniform = (page: Page, name: string): Promise<number[]> =>
  page.evaluate((n) => ((window as unknown as TestWindow).glass[n] ?? []).map((v) => Math.round(v * 1e4) / 1e4), name)
/** Computed style of the button, by property. */
const css = (page: Page, ...names: string[]): Promise<Record<string, string>> =>
  page.evaluate((list) => {
    const s = getComputedStyle(document.querySelector('#b') ?? document.body)
    return Object.fromEntries(list.map((n) => [n, s.getPropertyValue(n)]))
  }, names)

/** The middle of the button, on the page. */
async function middle(page: Page): Promise<{ x: number; y: number }> {
  const box = await page.locator('#b').boundingBox()
  if (box === null) throw new Error('no box')
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

test('the button swells under a hover and a press, and comes back to rest', async ({ page }) => {
  await mount(page)
  await glass(page)
  const { x, y } = await middle(page)
  await page.mouse.move(x, y)
  await run(page, 2500)
  expect(await scaleOf(page)).toBe(1.04)
  await page.mouse.down()
  await run(page, 2500)
  // A press grows glass to 1.08, or less on glass wider than 150 px (6 px each side at most), as
  // Liquid Glass UI does: this button is about 133 px wide.
  expect(await scaleOf(page)).toBe(1.08)
  expect((await uniform(page, 'uLight'))[3]).toBeCloseTo(0.3, 2)
  await page.mouse.up()
  await page.mouse.move(600, 500)
  await run(page, 3000)
  expect(await scaleOf(page)).toBe(1)
  expect(await uniform(page, 'uGlow')).toEqual([0, 0, 0, 0])
})

for (const [key, name] of [
  [' ', 'Space'],
  ['Enter', 'Enter'],
] as const) {
  test(`${name} held on the focused button lights it as a press does, without a swell, until it is up`, async ({
    page,
  }) => {
    await mount(page)
    await glass(page)
    await page.focus('#b')
    await page.keyboard.down(key)
    await run(page, 1000)
    expect((await uniform(page, 'uLight'))[3]).toBeCloseTo(0.3, 2)
    expect((await uniform(page, 'uGlow'))[3]).toBeGreaterThan(0)
    expect(await scaleOf(page)).toBe(1)
    await page.keyboard.up(key)
    await run(page, 3000)
    expect(await uniform(page, 'uLight')).toEqual([0, 0, 1, 0])
    expect(await uniform(page, 'uGlow')).toEqual([0, 0, 0, 0])
  })
}

test('a button its own click disables lets go of the hover and the press', async ({ page }) => {
  await mount(page, { disables: true })
  await glass(page)
  const { x, y } = await middle(page)
  await page.mouse.move(x, y)
  await run(page, 1000)
  await page.mouse.down()
  await run(page, 500)
  await page.mouse.up()
  expect(await page.evaluate(() => document.querySelector<HTMLButtonElement>('#b')?.disabled)).toBe(true)
  await run(page, 3000)
  expect(await scaleOf(page)).toBe(1)
  expect(await uniform(page, 'uGlow')).toEqual([0, 0, 0, 0])
  expect(await uniform(page, 'uLight')).toEqual([0, 0, 1, 0])
})

test('a button Enter disables lets go of the light when the key is up', async ({ page }) => {
  await mount(page, { disables: true })
  await glass(page)
  await page.focus('#b')
  await page.keyboard.down('Enter')
  await run(page, 500)
  await page.keyboard.up('Enter')
  expect(await page.evaluate(() => document.querySelector<HTMLButtonElement>('#b')?.disabled)).toBe(true)
  await run(page, 3000)
  expect(await uniform(page, 'uGlow')).toEqual([0, 0, 0, 0])
  expect(await uniform(page, 'uLight')).toEqual([0, 0, 1, 0])
})

test('the button has a pointer cursor, its size and no UA look; disabled, it fades and says not-allowed', async ({
  page,
}) => {
  await mount(page)
  expect(
    // (Placed absolutely, its inline-flex computes as flex.)
    await css(page, 'cursor', 'height', 'padding-left', 'font-size', 'font-weight', 'font-family', 'display'),
  ).toEqual({
    cursor: 'pointer',
    height: '64px',
    'padding-left': '32px',
    'font-size': '18px',
    'font-weight': '600',
    'font-family': 'Arial, sans-serif',
    display: 'flex',
  })
  await page.evaluate(() => {
    document.querySelector<HTMLButtonElement>('#b')?.setAttribute('disabled', '')
  })
  expect(await css(page, 'cursor', 'opacity')).toEqual({ cursor: 'not-allowed', opacity: '0.4' })
})

for (const tier of ['css', undefined] as const) {
  test(`without a backdrop (tier ${tier ?? 'default'}) the button has Liquid Glass UI's fallback look`, async ({
    page,
  }) => {
    await mount(page)
    await page.evaluate((t) => {
      const b = document.querySelector<HTMLElement>('#b')
      if (b !== null) (window as unknown as TestWindow).lg.createGlass(b, t === undefined ? {} : { tier: t })
    }, tier)
    const look = await css(page, 'border-top-width', 'border-top-color', 'background-color', 'border-top-left-radius')
    expect(look).toEqual({
      'border-top-width': '1px',
      'border-top-color': 'rgba(0, 0, 0, 0.1)',
      'background-color': 'rgba(255, 255, 255, 0.6)',
      'border-top-left-radius': '9999px',
    })
    const { 'box-shadow': shadow, 'backdrop-filter': filter } = await css(page, 'box-shadow', 'backdrop-filter')
    expect(shadow).toContain('rgba(0, 0, 0, 0.1) 0px 1px 3px 0px')
    expect(filter).toContain('blur(12px)')
  })
}

test('a reset in a base layer that loads after glass.css (as Tailwind preflight does) leaves the button alone', async ({
  page,
}) => {
  const preflight =
    '<style>@layer theme, base, components, utilities; @layer base { *, button { margin: 0; padding: 0; border: 0 solid; border-radius: 0; background-color: transparent; font: inherit; color: inherit } }</style>'
  await mount(page, { head: preflight })
  expect(await css(page, 'padding-left', 'border-top-width', 'border-top-left-radius', 'background-color')).toEqual({
    'padding-left': '32px',
    'border-top-width': '1px',
    'border-top-left-radius': '9999px',
    'background-color': 'rgba(255, 255, 255, 0.6)',
  })
})

test('in the dark the fallback is a 10% white fill with white text', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await mount(page, { background: '#1c1c1e' })
  expect(await css(page, 'border-top-color', 'background-color', 'color')).toEqual({
    'border-top-color': 'rgba(255, 255, 255, 0.15)',
    'background-color': 'rgba(255, 255, 255, 0.1)',
    color: 'rgb(255, 255, 255)',
  })
})

test('drawn, its border goes clear and its text follows the glass', async ({ page }) => {
  await mount(page)
  await glass(page)
  expect(await css(page, 'border-top-color', 'background-color', 'color')).toEqual({
    'border-top-color': 'rgba(0, 0, 0, 0)',
    'background-color': 'rgba(0, 0, 0, 0)',
    color: 'oklch(0.205 0 0)',
  })
})
