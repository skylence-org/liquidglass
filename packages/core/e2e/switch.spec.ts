import { readFileSync } from 'node:fs'

import { expect, test, type Page } from '@playwright/test'

// createSwitch against Liquid Glass UI's own Switch (reference/README.md): its pictures and the
// Lens block its shader is given on every frame, recorded from their harness with
// tools/reference/switch.mjs; then what it does where their switch fails.
const ORIGIN = 'https://liquidglass.test'
const UNIT = 28 / 60
/** The switch's canvas: 60 units beside the track, 50 above and 130 below, at 40, 40 in the page. */
const CANVAS = { x: 40, y: 40, width: 257 * UNIT, height: 240 * UNIT }
const KNOB_OFF = { x: CANVAS.x + 105 * UNIT, y: CANVAS.y + 80 * UNIT }
const TRAVEL = 47 * UNIT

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

/** Serves a switch (from packages/core/dist) at 40, 40 and opens it on a stopped clock once it has drawn, at rest. */
async function open(p: Page, { scheme = 'light', checked = false, options = '{}' } = {}): Promise<void> {
  await p.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await p.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  const body = `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"></head><body style="margin:0">
<span data-theme="${scheme}" style="position:absolute;left:${CANVAS.x + 60 * UNIT}px;top:${CANVAS.y + 50 * UNIT}px">
<span id="switch" data-glass-switch><input type="checkbox" role="switch"${checked ? ' checked' : ''}></span></span>
<script type="module">
  import { createSwitch } from '/core.mjs'
  window.glassSwitch = createSwitch(document.getElementById('switch'), ${options})
</script></body></html>`
  await p.route(`${ORIGIN}/`, (route) => route.fulfill({ contentType: 'text/html', body }))
  await p.clock.install()
  await p.addInitScript(record)
  await p.goto(`${ORIGIN}/`)
  await p.waitForFunction(() => document.querySelector<HTMLElement>('#switch')?.dataset['glassTier'] === 'webgl2')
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

/** Pressed on the knob (off), dragged half its travel right over 19 frames and held 13 (switch.mjs `drag`). */
async function drag(p: Page): Promise<void> {
  await p.mouse.move(KNOB_OFF.x, KNOB_OFF.y)
  await p.mouse.down()
  for (let i = 1; i <= 19; i++) {
    // One step of the mouse a frame, in order.
    // oxlint-disable-next-line no-await-in-loop
    await p.mouse.move(KNOB_OFF.x + (TRAVEL / 2) * (i / 19), KNOB_OFF.y)
    // oxlint-disable-next-line no-await-in-loop
    await run(p, 16)
  }
  await run(p, 208)
}

/** How far a picture of our canvas is from theirs: the largest and the mean difference of a channel. */
async function difference(p: Page, reference: string): Promise<{ max: number; mean: number }> {
  const shot = await p.screenshot({ clip: CANVAS })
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
      const name = (state: string): string => `switch-${state}-${scheme}${dpr === 2 ? '@2x' : ''}.png`
      test(`switch looks as Liquid Glass UI's does, off and on: ${scheme}`, async ({ page: p, browserName }) => {
        test.skip(browserName !== 'chromium', 'The reference pictures were taken in Chromium.')
        await open(p, { scheme })
        await run(p, 160)
        expect(await difference(p, name('off'))).toEqual({ max: 0, mean: 0 })
        await p.evaluate(() => {
          const input = document.querySelector('input')
          if (input !== null) input.checked = true
        })
        // The knob goes over on its spring and rests (switch.mjs CHECKED=1 starts there).
        await run(p, 1500)
        expect((await difference(p, name('on'))).max).toBeLessThanOrEqual(1)
      })

      test(`switch looks as Liquid Glass UI's does, pressed: ${scheme}`, async ({ page: p, browserName }) => {
        test.skip(browserName !== 'chromium', 'The reference pictures were taken in Chromium.')
        await open(p, { scheme })
        // Held down on the knob until it rests: the clear lens.
        await p.mouse.move(KNOB_OFF.x, KNOB_OFF.y)
        await p.mouse.down()
        await run(p, 1200)
        expect((await difference(p, name('pressed'))).max).toBeLessThanOrEqual(1)
      })

      test(`switch looks as Liquid Glass UI's does, dragged half way: ${scheme}`, async ({ page: p, browserName }) => {
        test.skip(browserName !== 'chromium', 'The reference pictures were taken in Chromium.')
        await open(p, { scheme })
        await drag(p)
        expect((await difference(p, name('dragged'))).max).toBeLessThanOrEqual(1)
      })
    }
  })
}

type Trace = { first: Block; changing: string[]; frames: ((number | number[])[] | null)[]; state: [string, string] }
const traces = JSON.parse(readFileSync(new URL('reference/switch-traces.json', import.meta.url), 'utf8')) as Record<
  'toggle' | 'release',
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
    // A switch at rest is drawn once more into a new drawing buffer (pictures.ts, Kept): the same frame again.
    const expected = theirs ?? (values === null ? null : last)
    expect([i, values]).toEqual([i, expected])
    if (theirs !== null) last = theirs
  }
}

test("a toggle moves as Liquid Glass UI's does, frame by frame", async ({ page: p, browserName }) => {
  test.skip(browserName !== 'chromium', 'The trace was recorded in Chromium.')
  await open(p)
  await p.evaluate(() => ((window as unknown as LensWindow).lens.frames = []))
  await p.mouse.move(KNOB_OFF.x, KNOB_OFF.y)
  await p.mouse.down()
  await run(p, 16)
  await p.mouse.up()
  await run(p, 1500)
  await compare(p, traces.toggle)
  expect(await p.locator('#switch input').isChecked()).toBe(true)
})

test("a drag and its release move as Liquid Glass UI's do, frame by frame", async ({ page: p, browserName }) => {
  test.skip(browserName !== 'chromium', 'The trace was recorded in Chromium.')
  await open(p)
  await p.evaluate(() => ((window as unknown as LensWindow).lens.frames = []))
  await drag(p)
  await p.mouse.up()
  await run(p, 1500)
  await compare(p, traces.release)
  expect(await p.locator('#switch input').isChecked()).toBe(true)
})

test('without WebGL2 the switch still shows and toggles (their #112)', async ({ page: p }) => {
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
  await p.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await p.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await p.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"></head><body style="margin:0">
<span id="switch" data-glass-switch style="position:absolute;left:100px;top:100px"><input type="checkbox"></span>
<script type="module">
  import { createSwitch } from '/core.mjs'
  window.glassSwitch = createSwitch(document.getElementById('switch'))
</script></body></html>`,
    }),
  )
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await p.goto(`${ORIGIN}/`)
  const s = p.locator('#switch')
  await expect(s).toHaveAttribute('data-glass-tier', 'css')
  const pixel = async (x: number, y: number): Promise<number[]> => {
    const png = await p.screenshot({ clip: { x, y, width: 1, height: 1 }, scale: 'css' })
    return p.evaluate(
      async (bytes) => {
        const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
        // (A canvas in the page: this one has no OffscreenCanvas.)
        const canvas = document.createElement('canvas')
        const ctx = canvas.getContext('2d')
        ctx?.drawImage(image, 0, 0)
        return [...(ctx?.getImageData(0, 0, 1, 1).data ?? [])].slice(0, 3)
      },
      [...png],
    )
  }
  // The track at its right end, the white knob at its left: the switch is seen.
  expect(await pixel(158, 114)).toEqual([198, 197, 201])
  expect(await pixel(110, 114)).toEqual([255, 255, 255])
  await s.click()
  await expect(p.locator('#switch input')).toBeChecked()
  expect(await pixel(106, 114)).toEqual([50, 145, 255])
})

test('a press focuses the switch with no ring, as a native press does, and Space toggles it next (their review 12)', async ({
  page: p,
}) => {
  await open(p)
  const input = p.locator('#switch input')
  await p.mouse.click(KNOB_OFF.x, KNOB_OFF.y)
  await run(p, 32)
  await expect(input).toBeFocused()
  await expect(input).toBeChecked()
  expect(await input.evaluate((e) => e.matches(':focus-visible'))).toBe(false)
  await p.keyboard.press(' ')
  await expect(input).not.toBeChecked()
})

/** Serves `body` (with glass.css, and createSwitch at `/core.mjs`) and opens it on a running clock. */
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

const REST_HALF = [40.5, 25.5]

test('capture lost mid-drag and let go off the switch: the knob rests and the next press toggles (review F1)', async ({
  page: p,
}) => {
  await open(p)
  await p.mouse.move(KNOB_OFF.x, KNOB_OFF.y)
  await p.mouse.down()
  await p.mouse.move(KNOB_OFF.x + 12, KNOB_OFF.y)
  await run(p, 32)
  // A re-render moves the switch in the page: the pointer it captured is let go.
  await p.evaluate(() => {
    const element = document.querySelector('#switch')?.parentElement
    element?.parentElement?.append(element)
  })
  await run(p, 32)
  await p.mouse.move(700, 500)
  await p.mouse.up()
  await run(p, 1500)
  const input = p.locator('#switch input')
  await expect(input).not.toBeChecked()
  // At rest where it began (the last frame drawn is the last its press spring moved on: within a hair of it).
  const last = await p.evaluate(() => (window as unknown as LensWindow).lens.last)
  const half = (last?.['uHalf'] ?? []) as number[]
  expect(half.map((v, i) => Math.abs(v - (REST_HALF[i] ?? 0)) < 0.01)).toEqual([true, true])
  expect(last?.['uCenter']).toEqual([105, 80])
  await p.mouse.click(KNOB_OFF.x, KNOB_OFF.y)
  await run(p, 32)
  await expect(input).toBeChecked()
})

test('disabled during a drag it keeps its value, and once enabled again it answers the first Space (their 3.4.28)', async ({
  page: p,
}) => {
  await open(p)
  const input = p.locator('#switch input')
  const disable = (on: boolean): Promise<void> =>
    input.evaluate((e, off) => {
      ;(e as HTMLInputElement).disabled = off
    }, on)
  await p.mouse.move(KNOB_OFF.x, KNOB_OFF.y)
  await p.mouse.down()
  await p.mouse.move(KNOB_OFF.x + TRAVEL, KNOB_OFF.y)
  await run(p, 32)
  await disable(true)
  await p.mouse.up()
  await run(p, 1500)
  await expect(input).not.toBeChecked()
  // The knob is back where the value says.
  const last = await p.evaluate(() => (window as unknown as LensWindow).lens.last)
  expect(last?.['uCenter']).toEqual([105, 80])
  await disable(false)
  await input.focus()
  await p.keyboard.press(' ')
  await expect(input).toBeChecked()
})

test('inside a disabled fieldset a press neither swells the knob nor moves it (review F3)', async ({ page: p }) => {
  await p.clock.install()
  await p.addInitScript(record)
  await serve(
    p,
    `<fieldset disabled style="position:absolute;left:${CANVAS.x + 60 * UNIT}px;top:${CANVAS.y + 50 * UNIT}px;margin:0;padding:0;border:0">
<span id="switch" data-glass-switch><input type="checkbox"></span></fieldset>
<script type="module">
  import { createSwitch } from '/core.mjs'
  createSwitch(document.getElementById('switch'))
</script>`,
  )
  await p.waitForFunction(() => document.querySelector<HTMLElement>('#switch')?.dataset['glassTier'] === 'webgl2')
  await p.clock.pauseAt((await p.evaluate(() => Date.now())) + 1000)
  await p.mouse.move(KNOB_OFF.x, KNOB_OFF.y)
  await p.mouse.down()
  await p.mouse.move(KNOB_OFF.x + 20, KNOB_OFF.y)
  await run(p, 400)
  const last = await p.evaluate(() => (window as unknown as LensWindow).lens.last)
  expect([last?.['uHalf'], last?.['uCenter']]).toEqual([REST_HALF, [105, 80]])
  await p.mouse.up()
  await expect(p.locator('#switch input')).not.toBeChecked()
})

test('the css tier takes the color option, and a data-theme on the switch itself (review F2, F5)', async ({
  page: p,
}) => {
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await serve(
    p,
    `<span id="red" data-glass-switch><input type="checkbox" checked></span>
<span id="dark" data-glass-switch data-theme="dark"><input type="checkbox"></span>
<script type="module">
  import { createSwitch } from '/core.mjs'
  createSwitch(document.getElementById('red'), { color: '#ff0000', tier: 'css' })
  createSwitch(document.getElementById('dark'), { tier: 'css' })
</script>`,
  )
  await expect(p.locator('#dark')).toHaveAttribute('data-glass-tier', 'css')
  const background = (id: string): Promise<string> => p.locator(id).evaluate((e) => getComputedStyle(e).backgroundColor)
  expect(await background('#red')).toBe('rgb(255, 0, 0)')
  expect(await background('#dark')).toBe('rgb(52, 53, 59)')
})

// Their #87: pressSpeed and pressBounce set the press spring, on the switch as on the slider (16 and 0.4 by default).
// The lens's half width, a frame at a time, from a press held on the knob.
const settled = (v: number[]): number => v.at(-1) ?? 0
async function swell(p: Page, options: string, ms: number): Promise<number[]> {
  await open(p, { options })
  await p.evaluate(() => ((window as unknown as LensWindow).lens.frames = []))
  await p.mouse.move(KNOB_OFF.x, KNOB_OFF.y)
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
