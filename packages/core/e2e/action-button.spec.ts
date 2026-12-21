import { expect, test, type Page } from '@playwright/test'

import { skipDraws } from './skip-draws.ts'

// The action button: a <button data-glass-action-button> that runs an action, shows it is pending,
// and says it is done with a pulse of light at its centre. Clock-driven like button.spec.ts: once
// the glass has drawn (or, in the CSS tier, the button is made) the page's clock stands still and
// each test moves it on (`run`).
const ORIGIN = 'https://liquidglass.test'

type Lg = typeof import('../src/index.ts')
type TestWindow = Window & {
  lg: Lg
  /** What the glass shader was last given, by name. */
  glass: Record<string, number[]>
  actions: number
  submits: number
  /** Makes the action fail from now on. */
  fail: boolean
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

/** The scene, a form with an action button (it runs 300 ms), and a button after it to move the focus to. */
async function mount(page: Page, { webgl2 = true } = {}): Promise<void> {
  await page.clock.install()
  await skipDraws(page)
  await page.addInitScript(instrument)
  if (!webgl2) {
    await page.addInitScript(() => {
      // Kept to be called with the canvas as `this` below.
      // oxlint-disable-next-line typescript/unbound-method
      const get = HTMLCanvasElement.prototype.getContext as (this: HTMLCanvasElement, kind: string) => unknown
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
        return kind === 'webgl2' || kind === 'webgl'
          ? null
          : (get as (...a: unknown[]) => unknown).call(this, kind, ...rest)
      } as typeof HTMLCanvasElement.prototype.getContext
      Object.defineProperty(window, 'OffscreenCanvas', { value: undefined })
    })
  }
  await page.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await page.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await page.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html style="background:#fff"><head><link rel="stylesheet" href="/glass.css"></head>
<body style="margin:0;background:#fff;font-family:Arial,sans-serif">
<canvas id="scene" width="400" height="400" style="position:absolute;left:0;top:0;width:400px;height:400px"></canvas>
<form id="f" style="position:absolute;left:80px;top:160px"><button id="b" type="submit">Save</button></form>
<script type="module">
  import * as lg from '/core.mjs'
  const ctx = document.getElementById('scene').getContext('2d')
  for (const [x, y, c] of [[0, 0, '#ff0000'], [200, 0, '#00ff00'], [0, 200, '#0000ff'], [200, 200, '#ffff00']]) {
    ctx.fillStyle = c
    ctx.fillRect(x, y, 200, 200)
  }
  window.lg = lg
  window.actions = 0
  window.submits = 0
  window.fail = false
  document.getElementById('f').addEventListener('submit', (e) => { e.preventDefault(); window.submits++ })
  document.body.dataset.ready = ''
</script></body></html>`,
    }),
  )
  await page.setViewportSize({ width: 800, height: 600 })
  await page.goto(`${ORIGIN}/`)
  await page.waitForSelector('body[data-ready]', { state: 'attached' })
}

/** Makes the button an action button over the scene and stops the clock once it is ready. */
async function make(page: Page, tier?: 'css'): Promise<void> {
  await page.evaluate((t) => {
    const w = window as unknown as TestWindow
    const b = document.querySelector<HTMLButtonElement>('#b')
    const scene = document.querySelector<HTMLCanvasElement>('#scene')
    if (b === null || scene === null) throw new Error('setup')
    w.lg.createActionButton(b, {
      ...(t === undefined ? { backdrop: scene } : { tier: t }),
      pendingLabel: 'Saving',
      successLabel: 'Saved',
      errorLabel: 'Try again',
      onAction: () => {
        w.actions++
        return new Promise<void>((resolve, reject) => {
          // page-clock: the page's clock stands still (installed before the page, paused once ready); only `run` moves it
          setTimeout(() => {
            if (w.fail) reject(new Error('no'))
            else resolve()
          }, 300)
        })
      },
    })
  }, tier)
  await page.waitForFunction(
    (t) => document.querySelector<HTMLElement>('#b')?.dataset['glassTier'] === (t ?? 'webgl2'),
    tier,
  )
  const now = await page.evaluate(() => Date.now())
  await page.clock.pauseAt(now + 1000)
}

const run = (page: Page, ms: number): Promise<void> => page.clock.runFor(ms)
const uniform = (page: Page, name: string): Promise<number[]> =>
  page.evaluate((n) => ((window as unknown as TestWindow).glass[n] ?? []).map((v) => Math.round(v * 1e4) / 1e4), name)
const count = (page: Page, name: 'actions' | 'submits'): Promise<number> =>
  page.evaluate((n) => (window as unknown as TestWindow)[n], name)
/** The button's state, its aria and its spoken status. */
const look = (page: Page): Promise<Record<string, string | null>> =>
  page.evaluate(() => {
    const b = document.querySelector<HTMLElement>('#b')
    return {
      state: b?.dataset['state'] ?? null,
      busy: b?.getAttribute('aria-busy') ?? null,
      disabled: b?.getAttribute('aria-disabled') ?? null,
      status: b?.querySelector('[data-glass-status]')?.textContent ?? null,
    }
  })
const scaleOf = (page: Page): Promise<number> =>
  page.evaluate(() => Number(document.querySelector<HTMLElement>('#b')?.style.scale ?? '') || 1)

for (const [key, name] of [
  [' ', 'Space'],
  ['Enter', 'Enter'],
] as const) {
  test(`${name} on the focused button runs the action once and submits its form once`, async ({ page }) => {
    await mount(page)
    await make(page)
    await page.focus('#b')
    await page.keyboard.press(key)
    expect(await look(page)).toMatchObject({ state: 'pending', busy: 'true', disabled: 'true', status: 'Saving' })
    // Pressed again while it waits: nothing runs, nothing is submitted.
    await page.keyboard.press(key)
    await run(page, 400)
    expect(await look(page)).toMatchObject({ state: 'success', busy: null, status: 'Saved' })
    expect([await count(page, 'actions'), await count(page, 'submits')]).toEqual([1, 1])
  })
}

test('a failed action returns to idle with its error label, and the next press runs it again', async ({ page }) => {
  await mount(page)
  await make(page)
  await page.evaluate(() => {
    ;(window as unknown as TestWindow).fail = true
  })
  await page.click('#b')
  await run(page, 400)
  expect(await look(page)).toMatchObject({ state: 'idle', busy: null, disabled: null, status: 'Try again' })
  await page.evaluate(() => {
    ;(window as unknown as TestWindow).fail = false
  })
  await page.click('#b')
  await run(page, 400)
  expect(await look(page)).toMatchObject({ state: 'success', status: 'Saved' })
  expect(await count(page, 'actions')).toBe(2)
})

test('the success pulse: light at the centre, a swell and a bend of the content, all gone once it has rested', async ({
  page,
}) => {
  await mount(page)
  await make(page)
  await page.focus('#b')
  await page.keyboard.press('Enter')
  await run(page, 300)
  // The action is done and the pulse has begun.
  await run(page, 100)
  const glow = await uniform(page, 'uGlow')
  expect(glow[0]).toBeCloseTo(0, 1)
  expect(glow[1]).toBeCloseTo(0, 1)
  expect(glow[3]).toBeGreaterThan(0)
  expect(await scaleOf(page)).toBeGreaterThan(1)
  expect(
    await page.evaluate(() => document.querySelector<HTMLElement>('#b')?.style.getPropertyValue('--glass-bend')),
  ).toMatch(/\d/u)
  await run(page, 5000)
  expect(await scaleOf(page)).toBe(1)
  expect(await uniform(page, 'uGlow')).toEqual([0, 0, 0, 0])
  expect(
    await page.evaluate(() => document.querySelector<HTMLElement>('#b')?.style.getPropertyValue('--glass-bend')),
  ).toBe('')
})

test('with no WebGL2 the button works the same, and the success swells it with a CSS animation', async ({ page }) => {
  await mount(page, { webgl2: false })
  await make(page, 'css')
  await page.evaluate(() => {
    const b = document.querySelector<HTMLButtonElement>('#b')
    const w = window as unknown as { swells: string[][] }
    if (b === null) throw new Error('setup')
    w.swells = []
    const animate = b.animate.bind(b)
    b.animate = (frames, options) => {
      w.swells.push((frames as Keyframe[]).map((f) => String(f['scale'])))
      return animate(frames, options)
    }
  })
  await page.focus('#b')
  await page.keyboard.press('Enter')
  expect(await look(page)).toMatchObject({ state: 'pending', status: 'Saving' })
  await run(page, 400)
  expect(await look(page)).toMatchObject({ state: 'success', status: 'Saved' })
  expect(await page.evaluate(() => (window as unknown as { swells: string[][] }).swells)).toEqual([
    ['1', '1.06', '1.06', '1'],
  ])
  expect([await count(page, 'actions'), await count(page, 'submits')]).toEqual([1, 1])
})
