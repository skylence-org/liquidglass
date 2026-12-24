import { readFileSync } from 'node:fs'

import { expect, test, type Page } from '@playwright/test'

// createSlider against Liquid Glass UI's own RangeSlider (reference/README.md): its pictures and
// the Lens block its shader is given on every frame, recorded from their harness with
// tools/reference/slider.mjs; then its behaviour, a native range input's, and what it does where
// their slider fails.
const ORIGIN = 'https://liquidglass.test'
const UNIT = 12 / 32
const LENGTH = 320
/** The slider's canvas: 80 units beside the track, 80 above its middle and 220 below, at 40, 40 in the page. */
const CANVAS = { x: 40, y: 40, width: LENGTH + 160 * UNIT, height: 300 * UNIT }
/** The track's element: the strip the thumb sits in (68 units and 4 px above and below). */
const STRIP = { x: CANVAS.x + 80 * UNIT, y: CANVAS.y + 80 * UNIT - (68 * UNIT + 8) / 2 }
/** The thumb at 50 of 0 to 100, and the track's middle line. */
const THUMB = { x: STRIP.x + LENGTH / 2, y: CANVAS.y + 80 * UNIT }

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

/** Serves `body` (with glass.css, and createSlider at `/core.mjs`) and opens it. */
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

/** A slider (its input's attributes `attrs`) with its canvas at 40, 40, made with `options`. */
const page = (attrs = 'value="50"', scheme = 'light', options = '{}'): string =>
  `<form id="form" style="position:absolute;left:${STRIP.x}px;top:${STRIP.y}px;width:${LENGTH}px;margin:0" data-theme="${scheme}">
<span id="slider" data-glass-slider style="width:${LENGTH}px"><input type="range" name="volume" ${attrs}></span></form>
<script type="module">
  import { createSlider } from '/core.mjs'
  window.glassSlider = createSlider(document.getElementById('slider'), ${options})
</script>`

/** Opens a slider on a stopped clock once it has drawn, at rest. */
async function open(p: Page, { scheme = 'light', attrs = 'value="50"', options = '{}' } = {}): Promise<void> {
  await p.clock.install()
  await p.addInitScript(record)
  await serve(p, page(attrs, scheme, options))
  await p.waitForFunction(() => document.querySelector<HTMLElement>('#slider')?.dataset['glassTier'] === 'webgl2')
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

/** Pressed on the thumb, dragged 60 px right over 19 frames and held 13 (slider.mjs `drag`). */
async function drag(p: Page): Promise<void> {
  await p.mouse.move(THUMB.x, THUMB.y)
  await p.mouse.down()
  for (let i = 1; i <= 19; i++) {
    // One step of the mouse a frame, in order.
    // oxlint-disable-next-line no-await-in-loop
    await p.mouse.move(THUMB.x + 60 * (i / 19), THUMB.y)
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
      const name = (state: string): string => `slider-${state}-${scheme}${dpr === 2 ? '@2x' : ''}.png`
      test(`slider looks as Liquid Glass UI's does, at rest: ${scheme}`, async ({ page: p, browserName }) => {
        test.skip(browserName !== 'chromium', 'The reference pictures were taken in Chromium.')
        await open(p, { scheme })
        await run(p, 160)
        expect(await difference(p, name('rest'))).toEqual({ max: 0, mean: 0 })
      })

      test(`slider looks as Liquid Glass UI's does, thumb pressed: ${scheme}`, async ({ page: p, browserName }) => {
        test.skip(browserName !== 'chromium', 'The reference pictures were taken in Chromium.')
        await open(p, { scheme })
        // Held down on the thumb until it rests: the clear lens.
        await p.mouse.move(THUMB.x, THUMB.y)
        await p.mouse.down()
        await run(p, 1200)
        expect((await difference(p, name('pressed'))).max).toBeLessThanOrEqual(1)
      })

      test(`slider looks as Liquid Glass UI's does, mid-drag: ${scheme}`, async ({ page: p, browserName }) => {
        test.skip(browserName !== 'chromium', 'The reference pictures were taken in Chromium.')
        await open(p, { scheme })
        await drag(p)
        expect((await difference(p, name('dragged'))).max).toBeLessThanOrEqual(1)
      })
    }
  })
}

type Trace = { first: Block; changing: string[]; frames: ((number | number[])[] | null)[]; state: string }
const traces = JSON.parse(readFileSync(new URL('reference/slider-traces.json', import.meta.url), 'utf8')) as Record<
  'release' | 'key',
  Trace
>

/** Our frames against theirs: each frame drawn as theirs was, with the same block (to a float32's last bit). */
async function compare(p: Page, trace: Trace): Promise<void> {
  const ours = await p.evaluate(() => (window as unknown as LensWindow).lens.frames)
  expect(ours.length).toBe(trace.frames.length)
  // (Before anything moved, a redraw at rest shows the block it was opened with.)
  let last: (number | number[])[] | null = trace.changing.map((k) => trace.first[k] ?? Number.NaN)
  for (const [i, theirs] of trace.frames.entries()) {
    const block = ours[i] ?? null
    // (-0 as 0: the trace is JSON, which keeps no sign of a zero.)
    const values =
      block === null
        ? null
        : trace.changing.map((k) => {
            const v = block[k] ?? Number.NaN
            return Array.isArray(v) ? v.map((x) => x + 0) : v + 0
          })
    // A slider at rest is drawn once more into a new drawing buffer (pictures.ts, Kept): the same frame again.
    const expected = theirs ?? (values === null ? null : last)
    expect([i, values]).toEqual([i, expected])
    if (theirs !== null) last = theirs
  }
  expect(await p.locator('#slider input').inputValue()).toBe(trace.state)
}

test("a drag and its release move as Liquid Glass UI's do, frame by frame", async ({ page: p, browserName }) => {
  test.skip(browserName !== 'chromium', 'The trace was recorded in Chromium.')
  await open(p)
  await p.evaluate(() => ((window as unknown as LensWindow).lens.frames = []))
  await drag(p)
  await p.mouse.up()
  await run(p, 1500)
  await compare(p, traces.release)
})

test("a key's step moves as Liquid Glass UI's does, frame by frame", async ({ page: p, browserName }) => {
  test.skip(browserName !== 'chromium', 'The trace was recorded in Chromium.')
  await open(p)
  await p.evaluate(() => ((window as unknown as LensWindow).lens.frames = []))
  await p.locator('#slider input').focus()
  await run(p, 160)
  await p.keyboard.press('PageUp')
  await run(p, 16)
  await run(p, 1500)
  await compare(p, traces.key)
})

test('a press on the track focuses the slider with no ring, and the arrow keys step it next (their review 12)', async ({
  page: p,
}) => {
  await open(p)
  const input = p.locator('#slider input')
  // On the track, away from the thumb: the value jumps there.
  await p.mouse.click(STRIP.x + LENGTH * 0.2, THUMB.y)
  await run(p, 32)
  await expect(input).toBeFocused()
  expect(await input.evaluate((e) => e.matches(':focus-visible'))).toBe(false)
  await expect(input).toHaveValue('20')
  await p.keyboard.press('ArrowRight')
  await expect(input).toHaveValue('21')
})

// The browser snaps what the slider sets to the input's own grid (from min), so this one stays green
// if the slider's own mapping ignores min (mutation run: value = f * max): "a negative min" below is
// the test that pins that mapping. This one pins the grid, the clamp at max, and the 0.1 residue.
test('a drag puts the value on the step grid from min, never past max, with no float residue (their review 23)', async ({
  page: p,
}) => {
  await open(p, { attrs: 'min="1" max="10" step="2" value="5"' })
  const input = p.locator('#slider input')
  const seen = new Set<string>()
  await p.mouse.move(STRIP.x + LENGTH * (4 / 9), THUMB.y)
  await p.mouse.down()
  for (let x = 0; x <= LENGTH; x += 8) {
    // oxlint-disable-next-line no-await-in-loop
    await p.mouse.move(STRIP.x + x, THUMB.y)
    // oxlint-disable-next-line no-await-in-loop
    seen.add(await input.inputValue())
  }
  await p.mouse.up()
  // The keyboard's values (1, 3, 5, 7, 9): odd, and 9 at most.
  expect([...seen].toSorted((a, b) => Number(a) - Number(b))).toEqual(['1', '3', '5', '7', '9'])
  await input.evaluate((e: HTMLInputElement) => {
    e.min = '0'
    e.max = '1'
    e.step = '0.1'
    e.value = '0'
  })
  await p.mouse.move(STRIP.x + 2, THUMB.y)
  await p.mouse.down()
  const decimals = new Set<string>()
  for (let x = 0; x <= LENGTH; x += 4) {
    // oxlint-disable-next-line no-await-in-loop
    await p.mouse.move(STRIP.x + x, THUMB.y)
    // oxlint-disable-next-line no-await-in-loop
    decimals.add(await input.inputValue())
  }
  await p.mouse.up()
  expect([...decimals].every((v) => /^(?:0(?:\.\d)?|1)$/u.test(v))).toBe(true)
  expect(decimals.has('0.3')).toBe(true)
})

test('a negative min: the thumb, a jump and the keys all on the same grid', async ({ page: p }) => {
  await open(p, { attrs: 'min="-50" max="50" step="5" value="0"' })
  const input = p.locator('#slider input')
  // 0 of -50 to 50 is the middle: the thumb is where it is at 50 of 0 to 100.
  await p.mouse.move(THUMB.x, THUMB.y)
  await p.mouse.down()
  await p.mouse.up()
  await expect(input).toHaveValue('0')
  await p.mouse.click(STRIP.x + LENGTH * 0.12, THUMB.y)
  await expect(input).toHaveValue('-40')
  await p.keyboard.press('ArrowLeft')
  await expect(input).toHaveValue('-45')
  await p.keyboard.press('Home')
  await expect(input).toHaveValue('-50')
  await p.keyboard.press('End')
  await expect(input).toHaveValue('50')
  const last = await p.evaluate(() => (window as unknown as LensWindow).lens.last)
  await run(p, 1000)
  expect(last).not.toBeNull()
})

test('input on every new value, one change on release, the form submits it, and the slider is a slider', async ({
  page: p,
}) => {
  await open(p)
  const input = p.locator('#slider input')
  await input.evaluate((e) => {
    const w = window as unknown as { events: string[] }
    w.events = []
    e.addEventListener('input', () => {
      w.events.push('input ' + (e as HTMLInputElement).value)
    })
    e.addEventListener('change', () => {
      w.events.push('change ' + (e as HTMLInputElement).value)
    })
  })
  await p.mouse.move(THUMB.x, THUMB.y)
  await p.mouse.down()
  await p.mouse.move(THUMB.x + 16, THUMB.y)
  await p.mouse.move(THUMB.x + 32, THUMB.y)
  await p.mouse.up()
  const events = await p.evaluate(() => (window as unknown as { events: string[] }).events)
  expect(events).toEqual(['input 55', 'input 60', 'change 60'])
  expect(await p.evaluate(() => new FormData(document.querySelector('form') ?? undefined).get('volume'))).toBe('60')
  await expect(p.getByRole('slider')).toHaveAttribute('type', 'range')
  expect(await p.getByRole('slider').evaluate((e) => (e as HTMLInputElement).valueAsNumber)).toBe(60)
})

test('a touch the page takes for a scroll before it moved leaves the value as it was', async ({ page: p }) => {
  await open(p)
  const input = p.locator('#slider input')
  await p.evaluate(
    ({ x, y }) => {
      const strip = document.querySelector('#slider')
      const at = {
        clientX: x,
        clientY: y,
        pointerId: 7,
        pointerType: 'touch',
        bubbles: true,
        isPrimary: true,
        button: 0,
      }
      strip?.dispatchEvent(new PointerEvent('pointerdown', at))
      strip?.dispatchEvent(new PointerEvent('pointercancel', at))
    },
    { x: STRIP.x + LENGTH * 0.9, y: THUMB.y },
  )
  await expect(input).toHaveValue('50')
})

test('inside a disabled fieldset a press neither moves the value nor swells the thumb', async ({ page: p }) => {
  await p.clock.install()
  await p.addInitScript(record)
  await serve(p, `<fieldset disabled style="margin:0;padding:0;border:0">${page()}</fieldset>`)
  await p.waitForFunction(() => document.querySelector<HTMLElement>('#slider')?.dataset['glassTier'] === 'webgl2')
  await p.clock.pauseAt((await p.evaluate(() => Date.now())) + 1000)
  await p.mouse.move(STRIP.x + LENGTH * 0.9, THUMB.y)
  await p.mouse.down()
  await run(p, 400)
  const last = await p.evaluate(() => (window as unknown as LensWindow).lens.last)
  expect(last?.['uHalf']).toEqual([66, 34])
  await p.mouse.up()
  await expect(p.locator('#slider input')).toHaveValue('50')
})

test('without WebGL2 the slider still shows, drags and steps (their #112)', async ({ page: p }) => {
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
  await serve(p, page())
  const slider = p.locator('#slider')
  const input = p.locator('#slider input')
  await expect(slider).toHaveAttribute('data-glass-tier', 'css')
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
  // The fill before the thumb, the white thumb, the track after it.
  expect(await pixel(STRIP.x + 10, THUMB.y)).toEqual([50, 145, 255])
  expect(await pixel(THUMB.x, THUMB.y)).toEqual([255, 255, 255])
  expect(await pixel(STRIP.x + LENGTH - 10, THUMB.y)).toEqual([198, 197, 201])
  await p.mouse.move(THUMB.x, THUMB.y)
  await p.mouse.down()
  await p.mouse.move(THUMB.x + 64, THUMB.y)
  await p.mouse.up()
  await expect(input).toHaveValue('70')
  expect(await pixel(THUMB.x + 30, THUMB.y)).toEqual([50, 145, 255])
  await p.keyboard.press('ArrowLeft')
  await expect(input).toHaveValue('69')
  await expect(slider).toHaveCSS('--glass-slider-fill', '0.69')
})

// Their 3.4.35: without its context it showed nothing until the context came back, which it may never do.
test('a slider whose context is lost is the css tier, and drawn again once it is back', async ({ page: p }) => {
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
  await serve(p, page())
  const slider = p.locator('#slider')
  await expect(slider).toHaveAttribute('data-glass-tier', 'webgl2')
  await p.evaluate(() => (window as unknown as { lose: WEBGL_lose_context | null }).lose?.loseContext())
  await expect(slider).toHaveAttribute('data-glass-tier', 'css')
  await p.evaluate(() => (window as unknown as { lose: WEBGL_lose_context | null }).lose?.restoreContext())
  await expect(slider).toHaveAttribute('data-glass-tier', 'webgl2')
})

test('on the css tier a press on the thumb picks it up where it is now, not where it was made (their #112)', async ({
  page: p,
}) => {
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await serve(p, page('value="50"', 'light', "{ tier: 'css' }"))
  const input = p.locator('#slider input')
  await expect(p.locator('#slider')).toHaveAttribute('data-glass-tier', 'css')
  await p.mouse.click(STRIP.x + LENGTH * 0.9, THUMB.y)
  await expect(input).toHaveValue('90')
  // The thumb is at 90 now: a press at 50 is a press beside it, and jumps there.
  await p.mouse.click(THUMB.x, THUMB.y)
  await expect(input).toHaveValue('50')
  // A press on the thumb where it is (at 50 now) picks it up: nothing jumps, and a drag moves it by the pointer.
  await p.mouse.move(THUMB.x, THUMB.y)
  await p.mouse.down()
  await p.mouse.move(THUMB.x + 32, THUMB.y)
  await p.mouse.up()
  await expect(input).toHaveValue('60')
})

test('on the webgl2 tier the same sequence of presses lands on the same values', async ({ page: p }) => {
  await open(p)
  const input = p.locator('#slider input')
  await p.mouse.click(STRIP.x + LENGTH * 0.9, THUMB.y)
  await run(p, 800)
  await expect(input).toHaveValue('90')
  await p.mouse.click(THUMB.x, THUMB.y)
  await run(p, 800)
  await expect(input).toHaveValue('50')
  await p.mouse.move(THUMB.x, THUMB.y)
  await p.mouse.down()
  await p.mouse.move(THUMB.x + 32, THUMB.y)
  await p.mouse.up()
  await expect(input).toHaveValue('60')
})

test('a min, max or step set after the slider was made moves its fill and its thumb', async ({ page: p }) => {
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await serve(p, page('value="50"', 'light', "{ tier: 'css' }"))
  const slider = p.locator('#slider')
  const input = p.locator('#slider input')
  await expect(slider).toHaveCSS('--glass-slider-fill', '0.5')
  // The browser clamps the value to the new max (and WebKit takes it back from the value attribute
  // unless the value was set: so it is set); the slider hears the attribute, not an event.
  await input.evaluate((e: HTMLInputElement) => {
    e.max = '25'
    e.value = '25'
  })
  await expect(input).toHaveValue('25')
  await expect(slider).toHaveCSS('--glass-slider-fill', '1')
  await input.evaluate((e: HTMLInputElement) => {
    e.min = '10'
    e.max = '110'
  })
  await expect(slider).toHaveCSS('--glass-slider-fill', '0.15')
})

test('on the webgl2 tier a max set later puts the thumb at the end of the track, where a press on it is a press on it', async ({
  page: p,
}) => {
  await open(p)
  const input = p.locator('#slider input')
  await input.evaluate((e: HTMLInputElement) => {
    e.max = '25'
  })
  await run(p, 800)
  await expect(input).toHaveValue('25')
  // The thumb is at the end now: a press at the middle is a press beside it, and jumps there.
  await p.mouse.click(THUMB.x, THUMB.y)
  await run(p, 800)
  expect(Number(await input.inputValue())).toBeLessThan(20)
})

test('destroy leaves the element as it was: no canvas, no marks, and no pointer heard any more', async ({
  page: p,
}) => {
  const html = (): Promise<string> => p.locator('#form').evaluate((e) => e.outerHTML)
  await serve(
    p,
    `<form id="form" style="position: absolute; left: ${STRIP.x}px; top: ${STRIP.y}px; width: ${LENGTH}px; margin: 0;" data-theme="light">
<span id="slider" data-glass-slider style="width: ${LENGTH}px;"><input type="range" name="volume" value="50"></span></form>`,
  )
  const before = await html()
  const made = await p.evaluate(async () => {
    const url = '/core.mjs'
    const core = (await import(url)) as {
      createSlider(element: Element, options: object): { tier: string }
    }
    const w = window as unknown as { made: { tier: string } }
    w.made = core.createSlider(document.querySelector('#slider') as Element, { color: '#ff0000' })
    return w.made.tier
  })
  expect(made).toBe('css')
  await expect(p.locator('#slider')).toHaveAttribute('data-glass-tier', 'webgl2')
  expect(await html()).not.toBe(before)
  await p.evaluate(() => {
    ;(window as unknown as { made: { destroy(): void } }).made.destroy()
  })
  expect(await html()).toBe(before)
  await p.mouse.click(STRIP.x + LENGTH * 0.9, THUMB.y)
  await expect(p.locator('#slider input')).toHaveValue('50')
})

test('the css tier takes the color option, and a data-theme on the slider itself', async ({ page: p }) => {
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await serve(
    p,
    `<span id="red" data-glass-slider style="width:200px"><input type="range" value="100"></span>
<span id="dark" data-glass-slider data-theme="dark" style="width:200px"><input type="range" value="0"></span>
<script type="module">
  import { createSlider } from '/core.mjs'
  createSlider(document.getElementById('red'), { color: '#ff0000', tier: 'css' })
  createSlider(document.getElementById('dark'), { tier: 'css' })
</script>`,
  )
  await expect(p.locator('#dark')).toHaveAttribute('data-glass-tier', 'css')
  const track = (id: string): Promise<string> =>
    p.locator(id).evaluate((e) => getComputedStyle(e, '::before').backgroundImage)
  expect(await track('#red')).toContain('rgb(255, 0, 0)')
  expect(await track('#dark')).toContain('rgb(52, 53, 59)')
})

// Their #87: pressSpeed and pressBounce set the press spring of the slider (16 and 0.4 by default).
// The lens's half width, a frame at a time, from a press held on the thumb.
const settled = (v: number[]): number => v.at(-1) ?? 0
async function swell(p: Page, options: string, ms: number): Promise<number[]> {
  await open(p, { options })
  await p.evaluate(() => ((window as unknown as LensWindow).lens.frames = []))
  await p.mouse.move(THUMB.x, THUMB.y)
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
