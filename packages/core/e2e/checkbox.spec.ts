import { readFileSync } from 'node:fs'

import { expect, test, type Page } from '@playwright/test'

// createCheckbox against Liquid Glass UI's own Checkbox (reference/README.md): its pictures and the
// Lens block its shader is given on every frame, recorded from their harness with
// tools/reference/checkbox.mjs; then what a native checkbox does, which theirs only partly does.
const ORIGIN = 'https://liquidglass.test'
const UNITS = { sm: 0.18, md: 0.22, lg: 0.28 }
const UNIT = UNITS.md
/** The checkbox's canvas: 40 units beside and above the 100-unit box, 120 below, at 40, 40 in the page. */
const canvasOf = (unit: number): { x: number; y: number; width: number; height: number } => ({
  x: 40,
  y: 40,
  width: 180 * unit,
  height: 260 * unit,
})
const BOX = { x: 40 + 90 * UNIT, y: 40 + 90 * UNIT }
/** The block's half size at rest: the cap, 1.2 times the 100-unit box. */
const REST_HALF = [60, 60]

type Block = Record<string, number | number[]>
type LensWindow = Window & { lens: { frames: (Block | null)[]; last: Block | null; draws: number } }

/** Keeps the Lens block each draw of the controls' program is given (std140, read back by its members' offsets). */
function record(): void {
  const w = window as unknown as LensWindow
  w.lens = { frames: [], last: null, draws: 0 }
  const sizes: Record<string, number> = { uSurface: 3, uFrostCenter: 3, uFrostEdge: 3, uLight: 4 }
  const layouts = new WeakMap<WebGLProgram, [string, number, number][]>()
  let current: WebGLProgram | null = null
  let block: Float32Array | null = null
  const P = WebGL2RenderingContext.prototype
  // Kept to be called with the context as `this` below.
  // oxlint-disable-next-line typescript/unbound-method
  const indices = P.getUniformIndices
  const vec2 = new Set(['uSize', 'uCenter', 'uStretch', 'uHalf', 'uShift', 'uLightDir'])
  P.getUniformIndices = function (this: WebGL2RenderingContext, program: WebGLProgram, given: Iterable<string>) {
    const names = [...given]
    const found = indices.call(this, program, names)
    if (found !== null && names.includes('uHalf')) {
      const offsets = this.getActiveUniforms(program, found, this.UNIFORM_OFFSET) as number[]
      layouts.set(
        program,
        names.map((name, i) => [name, (offsets[i] ?? 0) / 4, sizes[name] ?? (vec2.has(name) ? 2 : 1)]),
      )
    }
    return found
  }
  // oxlint-disable-next-line typescript/unbound-method
  const use = P.useProgram
  P.useProgram = function (this: WebGL2RenderingContext, program) {
    current = program
    use.call(this, program)
  }
  // oxlint-disable-next-line typescript/unbound-method
  const sub = P.bufferSubData
  P.bufferSubData = function (this: WebGL2RenderingContext, ...args: unknown[]) {
    if (args[0] === this.UNIFORM_BUFFER && args[2] instanceof Float32Array) block = Float32Array.from(args[2])
    Reflect.apply(sub, this, args)
  }
  // oxlint-disable-next-line typescript/unbound-method
  const draw = P.drawArrays
  P.drawArrays = function (this: WebGL2RenderingContext, ...args) {
    const layout = current === null ? undefined : layouts.get(current)
    if (layout !== undefined && block !== null) {
      const b = block
      w.lens.last = Object.fromEntries(
        layout.map(([name, at, n]) => [name, n === 1 ? (b[at] ?? 0) : [...b.subarray(at, at + n)]]),
      )
      w.lens.draws++
    }
    draw.apply(this, args)
  }
}

/** Serves `body` (with glass.css, and the core at `/core.mjs`). */
async function serve(p: Page, body: string): Promise<void> {
  await p.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await p.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await p.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"></head><body style="margin:0">${body}</body></html>`,
    }),
  )
  await p.goto(`${ORIGIN}/`)
}

type Options = {
  size?: 'sm' | 'md' | 'lg'
  shape?: 'circle'
  color?: string
  pressSpeed?: number
  pressBounce?: number
}

/** Serves a checkbox (from packages/core/dist) at 40, 40 and opens it on a stopped clock once it has drawn, at rest. */
async function open(
  p: Page,
  { scheme = 'light', checked = false, options = {} }: { scheme?: string; checked?: boolean; options?: Options } = {},
): Promise<void> {
  const unit = UNITS[options.size ?? 'md']
  await p.clock.install()
  await p.addInitScript(record)
  await serve(
    p,
    `<span data-theme="${scheme}" style="display:flex;position:absolute;left:${40 + 40 * unit}px;top:${40 + 40 * unit}px">
<span id="checkbox" data-glass-checkbox><input type="checkbox"${checked ? ' checked' : ''}></span></span>
<script type="module">
  import { createCheckbox } from '/core.mjs'
  createCheckbox(document.getElementById('checkbox'), ${JSON.stringify(options)})
</script>`,
  )
  await p.waitForFunction(() => document.querySelector<HTMLElement>('#checkbox')?.dataset['glassTier'] === 'webgl2')
  await p.clock.pauseAt((await p.evaluate(() => Date.now())) + 1000)
  await p.clock.runFor(500)
}

/** Steps `ms` of 16 ms frames, keeping the last block drawn on each (null: none). */
async function run(p: Page, ms: number): Promise<void> {
  for (let at = 0; at < ms; at += 16) {
    // One frame after the other, in order.
    // oxlint-disable-next-line no-await-in-loop
    await p.clock.runFor(16)
    // oxlint-disable-next-line no-await-in-loop
    await p.evaluate(() => {
      const w = window as unknown as LensWindow
      w.lens.frames.push(w.lens.draws > 0 ? w.lens.last : null)
      w.lens.draws = 0
    })
  }
}

const lastBlock = (p: Page): Promise<Block | null> => p.evaluate(() => (window as unknown as LensWindow).lens.last)

/** How far a picture of our canvas is from theirs: the largest and the mean difference of a channel. */
async function difference(p: Page, reference: string, unit = UNIT): Promise<{ max: number; mean: number }> {
  const shot = await p.screenshot({ clip: canvasOf(unit) })
  const expected = readFileSync(new URL(`reference/${reference}`, import.meta.url))
  return p.evaluate(
    async ([a, b]) => {
      // It runs in the page, so it is written inside what page.evaluate sends there.
      // oxlint-disable-next-line unicorn/consistent-function-scoping
      const load = async (bytes: readonly number[]): Promise<ImageData> => {
        const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
        const canvas = new OffscreenCanvas(image.width, image.height)
        const ctx = canvas.getContext('2d')
        ctx?.drawImage(image, 0, 0)
        return ctx?.getImageData(0, 0, image.width, image.height) ?? new ImageData(1, 1)
      }
      const [ours, theirs] = await Promise.all([load(a), load(b)])
      let max = ours.width === theirs.width && ours.height === theirs.height ? 0 : 255
      let sum = 0
      for (let i = 0; i < ours.data.length; i++) {
        const d = Math.abs((ours.data[i] ?? 0) - (theirs.data[i] ?? 0))
        max = Math.max(max, d)
        sum += d
      }
      return { max, mean: sum / ours.data.length }
    },
    [[...shot], [...expected]] as const,
  )
}

for (const dpr of [1, 2]) {
  test.describe(`at ${dpr} device px per CSS px`, () => {
    test.use({ deviceScaleFactor: dpr })
    for (const scheme of ['light', 'dark']) {
      const name = (state: string): string => `checkbox-${state}-${scheme}${dpr === 2 ? '@2x' : ''}.png`
      test(`checkbox looks as Liquid Glass UI's does, unchecked and checked: ${scheme}`, async ({
        page: p,
        browserName,
      }) => {
        test.skip(browserName !== 'chromium', 'The reference pictures were taken in Chromium.')
        await open(p, { scheme })
        await run(p, 160)
        expect((await difference(p, name('off'))).max).toBeLessThanOrEqual(1)
      })

      // (Checked from the start, as checkbox.mjs CHECKED=1: a fill that springs in stops drawing a
      // hair short of full, as theirs does, and the check's round end shows it. The toggle tests
      // compare that end with theirs.)
      test(`checkbox looks as Liquid Glass UI's does, checked: ${scheme}`, async ({ page: p, browserName }) => {
        test.skip(browserName !== 'chromium', 'The reference pictures were taken in Chromium.')
        await open(p, { scheme, checked: true })
        await run(p, 160)
        expect((await difference(p, name('on'))).max).toBeLessThanOrEqual(1)
      })

      for (const checked of [false, true]) {
        test(`checkbox looks as Liquid Glass UI's does, pressed${checked ? ' while checked' : ''}: ${scheme}`, async ({
          page: p,
          browserName,
        }) => {
          test.skip(browserName !== 'chromium', 'The reference pictures were taken in Chromium.')
          await open(p, { scheme, checked })
          // Held down on the box until it rests: the swollen cap.
          await p.mouse.move(BOX.x, BOX.y)
          await p.mouse.down()
          await run(p, 1200)
          expect((await difference(p, name(checked ? 'pressed-on' : 'pressed'))).max).toBeLessThanOrEqual(1)
        })
      }
    }
  })
}

test.describe('at 2 device px per CSS px, its shapes and sizes', () => {
  test.use({ deviceScaleFactor: 2 })
  const cases: [string, Options, string][] = [
    ['round', { shape: 'circle' }, 'checkbox-circle-light@2x.png'],
    ['small', { size: 'sm' }, 'checkbox-sm-light@2x.png'],
    ['large', { size: 'lg' }, 'checkbox-lg-light@2x.png'],
  ]
  for (const [label, options, reference] of cases) {
    test(`a ${label} checkbox looks as Liquid Glass UI's does`, async ({ page: p, browserName }) => {
      test.skip(browserName !== 'chromium', 'The reference pictures were taken in Chromium.')
      await open(p, { checked: true, options })
      await run(p, 160)
      expect((await difference(p, reference, UNITS[options.size ?? 'md'])).max).toBeLessThanOrEqual(1)
    })
  }

  test("a round checkbox looks as Liquid Glass UI's does, pressed", async ({ page: p, browserName }) => {
    test.skip(browserName !== 'chromium', 'The reference pictures were taken in Chromium.')
    await open(p, { options: { shape: 'circle' } })
    await p.mouse.move(BOX.x, BOX.y)
    await p.mouse.down()
    await run(p, 1200)
    expect((await difference(p, 'checkbox-circle-pressed-light@2x.png')).max).toBeLessThanOrEqual(1)
  })
})

test("a checkbox in a colour of its own looks as Liquid Glass UI's does", async ({ page: p, browserName }) => {
  test.skip(browserName !== 'chromium', 'The reference pictures were taken in Chromium.')
  await open(p, { checked: true, options: { color: '#ff0000' } })
  await run(p, 160)
  expect((await difference(p, 'checkbox-red-light.png')).max).toBeLessThanOrEqual(1)
})

type Trace = { first: Block; changing: string[]; frames: ((number | number[])[] | null)[]; state: string }
const traces = JSON.parse(readFileSync(new URL('reference/checkbox-traces.json', import.meta.url), 'utf8')) as Record<
  'toggle' | 'untoggle' | 'key',
  Trace
>

/** Our frames against theirs: each frame drawn as theirs was, with the same block (to a float32's last bit). */
async function compare(p: Page, trace: Trace): Promise<void> {
  const ours = await p.evaluate(() => (window as unknown as LensWindow).lens.frames)
  expect(ours.length).toBe(trace.frames.length)
  let last: (number | number[])[] | null = null
  for (const [i, theirs] of trace.frames.entries()) {
    const block = ours[i] ?? null
    const values = block === null ? null : trace.changing.map((k) => block[k] ?? Number.NaN)
    // A checkbox at rest is drawn once more into a new drawing buffer (pictures.ts, Kept): the same frame again.
    const expected = theirs ?? (values === null ? null : last)
    expect([i, values]).toEqual([i, expected])
    if (theirs !== null) last = theirs
  }
  expect(await p.locator('#checkbox input').isChecked()).toBe(trace.state === 'true')
}

for (const [label, checked, sequence] of [
  ['a click checks it', false, 'toggle'],
  ['a click unchecks it', true, 'untoggle'],
] as const) {
  test(`${label} as Liquid Glass UI's does, frame by frame`, async ({ page: p, browserName }) => {
    test.skip(browserName !== 'chromium', 'The trace was recorded in Chromium.')
    await open(p, { checked })
    await p.evaluate(() => ((window as unknown as LensWindow).lens.frames = []))
    await p.mouse.move(BOX.x, BOX.y)
    await p.mouse.down()
    await run(p, 16)
    await p.mouse.up()
    await run(p, 1500)
    await compare(p, traces[sequence])
    // Their picture at the end: the box filled or emptied on its spring, the cursor light on it.
    expect((await difference(p, `checkbox-${sequence}d-light.png`)).max).toBeLessThanOrEqual(1)
  })
}

test("Space checks it as Liquid Glass UI's does, frame by frame", async ({ page: p, browserName }) => {
  test.skip(browserName !== 'chromium', 'The trace was recorded in Chromium.')
  await open(p)
  await p.focus('#checkbox input')
  await p.evaluate(() => ((window as unknown as LensWindow).lens.frames = []))
  await p.keyboard.down(' ')
  await run(p, 16)
  await p.keyboard.up(' ')
  await run(p, 1500)
  await compare(p, traces.key)
})

/** A 1 x 1 CSS px picture of the page at x, y: its red, green and blue. */
async function pixel(p: Page, x: number, y: number): Promise<number[]> {
  const png = await p.screenshot({ clip: { x, y, width: 1, height: 1 }, scale: 'css' })
  return p.evaluate(
    async (bytes) => {
      const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
      // (A canvas in the page: a page without WebGL2 here has no OffscreenCanvas.)
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d')
      ctx?.drawImage(image, 0, 0)
      return [...(ctx?.getImageData(0, 0, 1, 1).data ?? [])].slice(0, 3)
    },
    [...png],
  )
}

test('without WebGL2 the checkbox still shows and checks (their #112)', async ({ page: p }) => {
  await p.addInitScript(() => {
    Reflect.deleteProperty(window, 'OffscreenCanvas')
    const proto = HTMLCanvasElement.prototype
    // oxlint-disable-next-line typescript/unbound-method
    const getContext = proto.getContext
    Object.defineProperty(proto, 'getContext', {
      value(this: HTMLCanvasElement, kind: string, ...rest: unknown[]): unknown {
        return kind === 'webgl2' ? null : Reflect.apply(getContext, this, [kind, ...rest])
      },
    })
  })
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await serve(
    p,
    `<span id="checkbox" data-glass-checkbox style="position:absolute;left:100px;top:100px"><input type="checkbox"></span>
<script type="module">
  import { createCheckbox } from '/core.mjs'
  createCheckbox(document.getElementById('checkbox'))
</script>`,
  )
  const c = p.locator('#checkbox')
  await expect(c).toHaveAttribute('data-glass-tier', 'css')
  // The box's edge is seen on a white page, its inside a light recess.
  expect(Math.max(...(await pixel(p, 111, 100)))).toBeLessThan(220)
  expect(await pixel(p, 111, 111)).toEqual([241, 241, 241])
  await c.click()
  await expect(p.locator('#checkbox input')).toBeChecked()
  // Checked: the accent, and the white check across it.
  expect(await pixel(p, 104, 104)).toEqual([50, 145, 255])
  // (The edge of the stroke is anti-aliased differently in Firefox and WebKit: near white, not exactly.)
  expect(Math.min(...(await pixel(p, 113, 107)))).toBeGreaterThanOrEqual(220)
})

test('a press focuses the checkbox with no ring, as a native press does, and Space unchecks it next', async ({
  page: p,
}) => {
  await open(p)
  const input = p.locator('#checkbox input')
  await p.mouse.click(BOX.x, BOX.y)
  await run(p, 32)
  await expect(input).toBeFocused()
  await expect(input).toBeChecked()
  expect(await input.evaluate((e) => e.matches(':focus-visible'))).toBe(false)
  await p.keyboard.press(' ')
  await expect(input).not.toBeChecked()
})

test('a press taken off the box swells it and lets go, and checks nothing (as theirs)', async ({ page: p }) => {
  await open(p)
  await p.mouse.move(BOX.x, BOX.y)
  await p.mouse.down()
  await run(p, 400)
  expect((await lastBlock(p))?.['uHalf']).not.toEqual(REST_HALF)
  await p.mouse.move(400, 400)
  await run(p, 1500)
  await p.mouse.up()
  await run(p, 100)
  const half = ((await lastBlock(p))?.['uHalf'] ?? []) as number[]
  expect(half.map((v, i) => Math.abs(v - (REST_HALF[i] ?? 0)) < 0.01)).toEqual([true, true])
  await expect(p.locator('#checkbox input')).not.toBeChecked()
})

test('inside a disabled fieldset a press neither swells the cap nor checks it', async ({ page: p }) => {
  await p.clock.install()
  await p.addInitScript(record)
  await serve(
    p,
    `<fieldset disabled style="display:flex;position:absolute;left:${40 + 40 * UNIT}px;top:${40 + 40 * UNIT}px;margin:0;padding:0;border:0">
<span id="checkbox" data-glass-checkbox><input type="checkbox"></span></fieldset>
<script type="module">
  import { createCheckbox } from '/core.mjs'
  createCheckbox(document.getElementById('checkbox'))
</script>`,
  )
  await p.waitForFunction(() => document.querySelector<HTMLElement>('#checkbox')?.dataset['glassTier'] === 'webgl2')
  await p.clock.pauseAt((await p.evaluate(() => Date.now())) + 1000)
  await p.mouse.move(BOX.x, BOX.y)
  await p.mouse.down()
  await run(p, 400)
  expect((await lastBlock(p))?.['uHalf']).toEqual(REST_HALF)
  await p.mouse.up()
  await run(p, 32)
  await expect(p.locator('#checkbox input')).not.toBeChecked()
  await expect(p.locator('#checkbox input')).toBeDisabled()
})

test("is the page's checkbox: a label checks it once, a form sends it and resets it", async ({ page: p }) => {
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await serve(
    p,
    `<form id="form"><label id="label" style="display:inline-flex;gap:8px;align-items:center;margin:40px">
<span id="checkbox" data-glass-checkbox><input type="checkbox" name="remember" value="yes"></span> Remember me</label></form>
<script type="module">
  import { createCheckbox } from '/core.mjs'
  createCheckbox(document.getElementById('checkbox'))
</script>`,
  )
  const input = p.locator('#checkbox input')
  await expect(p.locator('#checkbox')).toHaveAttribute('data-glass-tier', 'webgl2')
  await p.getByText('Remember me').click()
  await expect(input).toBeChecked()
  // The box itself, in its label, toggles once.
  await p.locator('#checkbox').click()
  await expect(input).not.toBeChecked()
  await p.getByText('Remember me').click()
  const sent = await p.evaluate(() => {
    const form = document.querySelector('form')
    return form === null
      ? []
      : [...new FormData(form).entries()].map(([k, v]) => [k, typeof v === 'string' ? v : v.name])
  })
  expect(sent).toEqual([['remember', 'yes']])
  await expect(p.getByRole('checkbox', { name: 'Remember me' })).toBeChecked()
  await p.evaluate(() => document.querySelector('form')?.reset())
  await expect(input).not.toBeChecked()
})

test('the css tier takes the color option, its size, its shape and a data-theme on the checkbox itself', async ({
  page: p,
}) => {
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await serve(
    p,
    `<span id="red" data-glass-checkbox><input type="checkbox" checked></span>
<span id="dark" data-glass-checkbox data-theme="dark"><input type="checkbox"></span>
<span id="round" data-glass-checkbox><input type="checkbox"></span>
<script type="module">
  import { createCheckbox } from '/core.mjs'
  createCheckbox(document.getElementById('red'), { color: '#ff0000', size: 'lg', tier: 'css' })
  createCheckbox(document.getElementById('dark'), { tier: 'css' })
  createCheckbox(document.getElementById('round'), { shape: 'circle', size: 'sm', tier: 'css' })
</script>`,
  )
  await expect(p.locator('#round')).toHaveAttribute('data-glass-tier', 'css')
  const style = (id: string, name: string): Promise<string> =>
    p.locator(id).evaluate((e, n) => getComputedStyle(e).getPropertyValue(n), name)
  expect(await style('#red', 'background-color')).toBe('rgb(255, 0, 0)')
  expect(await style('#red', 'width')).toBe('28px')
  expect(await style('#dark', 'background-color')).toBe('rgba(255, 255, 255, 0.06)')
  expect(await style('#round', 'width')).toBe('18px')
  expect(await style('#round', 'border-radius')).toBe('50%')
})

test('a checkbox lives through a lost context: css while it is gone, drawn again once it is back', async ({
  page: p,
}) => {
  await p.addInitScript(() => {
    const w = window as unknown as { lose: WEBGL_lose_context | null }
    w.lose = null
    for (const proto of [globalThis.OffscreenCanvas?.prototype, HTMLCanvasElement.prototype]) {
      if (proto === undefined) continue
      // Kept to be called with the canvas as `this` below.
      // oxlint-disable-next-line typescript/unbound-method
      const get = proto.getContext as (this: unknown, ...args: unknown[]) => unknown
      Object.defineProperty(proto, 'getContext', {
        configurable: true,
        value(this: unknown, ...args: unknown[]): unknown {
          const context = Reflect.apply(get, this, args)
          if (args[0] === 'webgl2' && context instanceof WebGL2RenderingContext)
            w.lose ??= context.getExtension('WEBGL_lose_context')
          return context
        },
      })
    }
  })
  await serve(
    p,
    `<span id="checkbox" data-glass-checkbox style="position:absolute;left:100px;top:100px"><input type="checkbox"></span>
<script type="module">
  import { createCheckbox } from '/core.mjs'
  createCheckbox(document.getElementById('checkbox'))
</script>`,
  )
  const c = p.locator('#checkbox')
  await expect(c).toHaveAttribute('data-glass-tier', 'webgl2')
  await p.evaluate(() => (window as unknown as { lose: WEBGL_lose_context | null }).lose?.loseContext())
  await expect(c).toHaveAttribute('data-glass-tier', 'css')
  await p.evaluate(() => (window as unknown as { lose: WEBGL_lose_context | null }).lose?.restoreContext())
  await expect(c).toHaveAttribute('data-glass-tier', 'webgl2')
  await c.click()
  await expect(p.locator('#checkbox input')).toBeChecked()
})

/** The red channel inside the painted box, off its middle: the white well is bright, the accent fill is not. */
const redInBox = async (p: Page): Promise<number> =>
  (await pixel(p, Math.round(BOX.x) - 5, Math.round(BOX.y) - 5))[0] ?? -1

test('the glass follows checked set by a script and a form reset, not only the input', async ({ page: p }) => {
  await p.clock.install()
  await p.addInitScript(record)
  await serve(
    p,
    `<form><span data-theme="light" style="display:flex;position:absolute;left:${40 + 40 * UNIT}px;top:${40 + 40 * UNIT}px">
<span id="checkbox" data-glass-checkbox><input type="checkbox"></span></span></form>
<script type="module">
  import { createCheckbox } from '/core.mjs'
  createCheckbox(document.getElementById('checkbox'))
</script>`,
  )
  await p.waitForFunction(() => document.querySelector<HTMLElement>('#checkbox')?.dataset['glassTier'] === 'webgl2')
  await p.clock.pauseAt((await p.evaluate(() => Date.now())) + 1000)
  await p.clock.runFor(500)
  const empty = await redInBox(p)
  // Set from a script: the box fills (the painted box, not only input.checked).
  await p.evaluate(() => {
    const input = document.querySelector<HTMLInputElement>('#checkbox input')
    if (input !== null) input.checked = true
  })
  await run(p, 800)
  const filled = await redInBox(p)
  expect(empty).toBeGreaterThan(filled + 100)
  // A reset puts it back to what the markup says (unchecked): the box empties.
  await p.evaluate(() => document.querySelector('form')?.reset())
  await run(p, 800)
  expect(await redInBox(p)).toBeGreaterThan(filled + 100)
})

test('a press cancelled by the browser lets the cap go back to rest', async ({ page: p }) => {
  await open(p)
  await p.mouse.move(BOX.x, BOX.y)
  await p.mouse.down()
  await run(p, 400)
  expect((await lastBlock(p))?.['uHalf']).not.toEqual(REST_HALF)
  await p.evaluate(() =>
    document
      .querySelector('#checkbox')
      ?.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: 1 })),
  )
  await run(p, 1500)
  const half = ((await lastBlock(p))?.['uHalf'] ?? []) as number[]
  expect(half.map((v, i) => Math.abs(v - (REST_HALF[i] ?? 0)) < 0.01)).toEqual([true, true])
})

// Their #87: pressSpeed and pressBounce set the press spring, on the checkbox as on the slider (16 and 0.4 by default).
// The lens's half width, a frame at a time, from a press held on the box.
const settled = (v: number[]): number => v.at(-1) ?? 0
async function swell(p: Page, options: string, ms: number): Promise<number[]> {
  await open(p, { options: JSON.parse(options) as Options })
  await p.evaluate(() => ((window as unknown as LensWindow).lens.frames = []))
  await p.mouse.move(BOX.x, BOX.y)
  await p.mouse.down()
  await run(p, ms)
  const frames = await p.evaluate(() => (window as unknown as LensWindow).lens.frames)
  return frames.flatMap((f) => (f === null ? [] : [(f['uHalf'] as number[])[0] ?? 0]))
}

test.describe('pressSpeed and pressBounce (their #87)', () => {
  test.beforeEach(({ browserName }) => {
    test.skip(browserName !== 'chromium', 'The lens block is read back from the GPU draws in Chromium.')
  })

  test('a higher pressSpeed swells the lens sooner, a lower one later', async ({ page: p, browser }) => {
    const quick = await swell(p, '{"pressSpeed":40}', 96)
    const usual = await swell(await browser.newPage(), '{}', 96)
    const slow = await swell(await browser.newPage(), '{"pressSpeed":6}', 96)
    expect(quick[3]).toBeGreaterThan(usual[3] ?? 0)
    expect(slow[3]).toBeLessThan(usual[3] ?? 0)
  })

  test('pressBounce makes the lens overshoot its size, and 0 does not', async ({ page: p, browser }) => {
    const bouncy = await swell(p, '{"pressBounce":0.9}', 1200)
    const usual = await swell(await browser.newPage(), '{}', 1200)
    const flat = await swell(await browser.newPage(), '{"pressBounce":0}', 1200)
    expect(Math.max(...bouncy) - settled(bouncy)).toBeGreaterThan(Math.max(...usual) - settled(usual))
    expect(Math.max(...flat)).toBeLessThanOrEqual(settled(flat) + 1e-6)
  })
})
