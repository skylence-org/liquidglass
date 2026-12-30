import { readFileSync } from 'node:fs'

import { expect, test, type Page } from '@playwright/test'

// createSlideToConfirm's glass thumb against Liquid Glass UI's own GlassSlideToConfirm (reference/README.md): its
// pictures, and the uniforms its shader is given on every frame of a drag, a release and a held key, recorded from
// their harness with tools/reference/slide.mjs. Then what the glass does that a picture does not show.
const ORIGIN = 'https://liquidglass.test'
const WIDTH = 320
// CI's software GL steps a second of frames in many seconds and draws the label in Linux fonts: its pictures are not
// compared with the reference's (taken on a Mac GPU), where their traces, frame by frame, still are.
const CI = (process.env['CI'] ?? '') !== ''
test.describe.configure({ timeout: CI ? 120_000 : 30_000 })

type Values = Record<string, number | number[]>
type Draw = { viewport: number[]; values: Values }
type GlassWindow = Window & { lens: { draws: Draw[]; values: Values }; slideUnderTest: { tier: string; state: string } }

/** Keeps the uniforms of every draw of the glass shader (by name, as set on its program) and its viewport. */
function record(): void {
  const names = new WeakMap<WebGLUniformLocation, string>()
  const values: Values = {}
  const draws: Draw[] = []
  ;(window as unknown as GlassWindow).lens = { draws, values }
  const P = WebGL2RenderingContext.prototype
  // Kept to be called with the context as `this` below.
  // oxlint-disable-next-line typescript/unbound-method
  const locate = P.getUniformLocation
  P.getUniformLocation = function (this: WebGL2RenderingContext, program: WebGLProgram, name: string) {
    const location = locate.call(this, program, name)
    if (location !== null) names.set(location, name)
    return location
  }
  const setters = [
    'uniform1f',
    'uniform2f',
    'uniform3f',
    'uniform4f',
    'uniform1i',
    'uniform1fv',
    'uniform2fv',
    'uniform3fv',
    'uniform4fv',
  ] as const
  for (const fn of setters) {
    const original = P[fn] as (
      this: WebGL2RenderingContext,
      location: WebGLUniformLocation | null,
      ...v: unknown[]
    ) => void
    Object.defineProperty(P, fn, {
      configurable: true,
      value: function (this: WebGL2RenderingContext, location: WebGLUniformLocation | null, ...v: unknown[]) {
        const name = location === null ? undefined : names.get(location)
        const [first] = v
        if (name !== undefined)
          values[name] =
            v.length === 1 && (ArrayBuffer.isView(first) || Array.isArray(first))
              ? Array.from(first as ArrayLike<number>)
              : (v as number[])
        Reflect.apply(original, this, [location, ...v])
      },
    })
  }
  // oxlint-disable-next-line typescript/unbound-method
  const draw = P.drawArrays
  P.drawArrays = function (this: WebGL2RenderingContext, ...args) {
    if (values['uRefract'] !== undefined && values['uHalf'] !== undefined)
      draws.push({ viewport: [...(this.getParameter(this.VIEWPORT) as Int32Array)], values: structuredClone(values) })
    draw.apply(this, args)
  }
}

type Options = { size?: string; fill?: boolean; scheme?: string }

/** Serves the core, its painter and glass.css. */
async function serve(p: Page, body: string): Promise<void> {
  await p.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await p.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  // (The painter of the track's picture, a chunk beside the core.)
  await p.route(`${ORIGIN}/dom-snapshot-*.mjs`, (route) =>
    route.fulfill({
      path: `packages/core/dist/${new URL(route.request().url()).pathname.slice(1)}`,
      contentType: 'text/javascript',
    }),
  )
  await p.route(`${ORIGIN}/`, (route) => route.fulfill({ contentType: 'text/html', body }))
  await p.goto(`${ORIGIN}/`)
}

const FONT =
  "ui-sans-serif,system-ui,sans-serif,'Apple Color Emoji','Segoe UI Emoji','Segoe UI Symbol','Noto Color Emoji'"

/** Serves a slide (from packages/core/dist) at 40, 40 and opens it on a stopped clock once it has drawn, at rest. */
async function open(p: Page, { size = 'md', fill = true, scheme = 'light' }: Options = {}): Promise<void> {
  const background = scheme === 'dark' ? '000000' : 'ffffff'
  await p.clock.install()
  await p.addInitScript(record)
  await serve(
    p,
    `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"></head><body style="margin:0;background:#${background};font-family:${FONT};line-height:1.5">
<div id="s" style="position:absolute;left:40px;top:40px;width:${WIDTH}px">Slide to send $240</div>
<script type="module">
  import { createSlideToConfirm } from '/core.mjs'
  window.slideUnderTest = createSlideToConfirm(document.getElementById('s'), {
    size: '${size}', fill: ${String(fill)}, shimmer: false, hint: false, pendingLabel: 'Sending', successLabel: 'Sent',
    // page-clock: the page's clock is paused once the glass has drawn; the frames stepped by run() move it
    onConfirm: () => new Promise((done) => setTimeout(done, 600)),
  })
</script></body></html>`,
  )
  await p.waitForFunction(() => document.querySelector<HTMLElement>('#s')?.dataset['glassTier'] === 'webgl2')
  // Animations that run on the real clock (a swapped label's rise, the spinner's turn) end where they end.
  await p.addStyleTag({ content: '[data-glass-in], [data-glass-spin] { animation: none !important }' })
  // (Its first frames, the painter and the picture, take their time: real time, which still moves the clock here.
  // At rest it draws no more: none in ten frames, once the fonts are in.)
  await p.evaluate(async () => {
    await document.fonts.ready
    const { draws } = (window as unknown as GlassWindow).lens
    for (let last = -1, still = 0; still < 10;) {
      // One frame after the other.
      // oxlint-disable-next-line no-await-in-loop
      await new Promise<void>((done) => {
        requestAnimationFrame(() => {
          done()
        })
      })
      still = draws.length === last ? still + 1 : 0
      last = draws.length
    }
  })
  await p.clock.pauseAt((await p.evaluate(() => Date.now())) + 1000)
  await p.clock.runFor(500)
  await p.evaluate(() => {
    ;(window as unknown as GlassWindow).lens.draws.length = 0
  })
}

/** Steps 16 ms frames for `ms`, keeping the last draw of each (null: none). */
async function run(p: Page, ms: number): Promise<(Draw | null)[]> {
  const frames: (Draw | null)[] = []
  for (let at = 0; at < ms; at += 16) {
    // One frame after the other, in order.
    // oxlint-disable-next-line no-await-in-loop
    await p.clock.runFor(16)
    // oxlint-disable-next-line no-await-in-loop
    frames.push(await p.evaluate(() => (window as unknown as GlassWindow).lens.draws.splice(0).at(-1) ?? null))
  }
  return frames
}

/** The middle of the thumb. */
const thumbOf = (p: Page): Promise<{ x: number; y: number }> =>
  p.evaluate(() => {
    const r = document.querySelector<HTMLElement>('[data-glass-slide="thumb"]')?.getBoundingClientRect()
    return { x: (r?.left ?? 0) + (r?.width ?? 0) / 2, y: (r?.top ?? 0) + (r?.height ?? 0) / 2 }
  })

type Sequence = 'rest' | 'hover' | 'focus' | 'press' | 'drag' | 'release' | 'success' | 'confirm' | 'key'

/**
 * A sequence of the recorder's (tools/reference/slide.mjs), step by step: the frames of each stage. (`confirm` is ours: a
 * success up to where it has confirmed, without the 2 s in which its light fades, which are slow to draw on CI.)
 */
async function play(p: Page, sequence: Sequence): Promise<(Draw | null)[]> {
  const thumb = await thumbOf(p)
  const frames: (Draw | null)[] = []
  const add = async (ms: number): Promise<void> => {
    frames.push(...(await run(p, ms)))
  }
  const drag = async (to: number): Promise<void> => {
    for (let i = 1; i <= 12; i++) {
      // oxlint-disable-next-line no-await-in-loop
      await p.mouse.move(thumb.x + (to * i) / 12, thumb.y)
      // oxlint-disable-next-line no-await-in-loop
      await add(16)
    }
  }
  if (sequence === 'rest') await add(160)
  if (sequence === 'hover') {
    await p.mouse.move(thumb.x, thumb.y)
    await add(640)
  }
  if (sequence === 'focus' || sequence === 'key') {
    await p.keyboard.press('Tab')
    await add(sequence === 'focus' ? 640 : 160)
  }
  if (sequence === 'key') {
    await p.keyboard.down('Enter')
    await add(3200)
  }
  if (['press', 'drag', 'release', 'success', 'confirm'].includes(sequence)) {
    await p.mouse.move(thumb.x, thumb.y)
    await add(16)
    await p.mouse.down()
    await add(480)
  }
  if (sequence === 'drag' || sequence === 'release') {
    await drag(120)
    if (sequence === 'drag') await add(800)
    else {
      await p.mouse.up()
      await add(1000)
    }
  }
  if (sequence === 'success' || sequence === 'confirm') {
    await drag(400)
    await add(sequence === 'success' ? 3200 : 1200)
  }
  return frames
}

/** How far the page's top left (420 × 160 px) is from a reference picture: the largest difference of a channel, and how many are over 1. */
async function difference(p: Page, reference: string): Promise<{ max: number; over: number }> {
  // The thumb's colour is a CSS transition, which runs on the real clock: waited to its end.
  await p.evaluate(async () => {
    await Promise.allSettled(document.getAnimations().map((animation) => animation.finished))
  })
  const shot = await p.screenshot({ clip: { x: 0, y: 0, width: 420, height: 160 } })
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
      let over = 0
      for (let i = 0; i < ours.data.length; i++) {
        const d = Math.abs((ours.data[i] ?? 0) - (theirs.data[i] ?? 0))
        max = Math.max(max, d)
        if (d > 1) over++
      }
      return { max, over }
    },
    [[...shot], [...expected]] as const,
  )
}

// Ours against theirs, within 1 of 255 in each channel: but for the few pixels at the track's rounded end that a
// drag leaves 2 or 3 off (its fill's edge: the same with the glass's canvas hidden on both pages).
const expectSame = (d: { max: number; over: number }): void => {
  expect(d.over).toBeLessThanOrEqual(4)
  expect(d.max).toBeLessThanOrEqual(3)
}

for (const dpr of [1, 2]) {
  test.describe(`at ${dpr} device px per CSS px`, () => {
    test.use({ deviceScaleFactor: dpr })
    for (const scheme of ['light', 'dark'] as const) {
      test.describe(scheme, () => {
        test.use({ colorScheme: scheme })
        const states: Sequence[] =
          dpr === 1
            ? ['rest', 'hover', 'focus', 'press', 'drag', 'release', 'success']
            : ['rest', 'press', 'drag', 'success']
        for (const state of states) {
          test(`the thumb looks as Liquid Glass UI's does: ${state}`, async ({ page: p, browserName }) => {
            test.skip(browserName !== 'chromium', 'The reference pictures were taken in Chromium.')
            test.skip(
              CI,
              'The reference pictures were taken on a Mac GPU, with its fonts: compared where they were taken.',
            )
            await open(p, { scheme })
            await play(p, state)
            expectSame(await difference(p, `slide-${state}-${scheme}${dpr === 2 ? '@2x' : ''}.png`))
          })
        }
      })
    }
  })
}

test.describe('sizes and a bare track, at 1 device px per CSS px', () => {
  const cases: [string, Options, Sequence, string][] = [
    ['a bare track on success', { fill: false }, 'success', 'slide-bare-success-light.png'],
    ['a bare track pressed, dark', { fill: false, scheme: 'dark' }, 'press', 'slide-bare-press-dark.png'],
    ['an xl thumb pressed', { size: 'xl' }, 'press', 'slide-xl-press-light.png'],
    ['an sm thumb on success', { size: 'sm' }, 'success', 'slide-sm-success-light.png'],
  ]
  for (const [label, options, sequence, reference] of cases) {
    test.describe(label, () => {
      test.use({ colorScheme: options.scheme === 'dark' ? 'dark' : 'light' })
      test(`${label} looks as Liquid Glass UI's does`, async ({ page: p, browserName }) => {
        test.skip(browserName !== 'chromium', 'The reference pictures were taken in Chromium.')
        test.skip(CI, 'The reference pictures were taken on a Mac GPU, with its fonts: compared where they were taken.')
        await open(p, options)
        await play(p, sequence)
        expectSame(await difference(p, reference))
      })
    })
  }
})

type Trace = { first: Values; changing: string[]; frames: (number[] | null)[] }
const traces = JSON.parse(readFileSync(new URL('reference/slide-traces.json', import.meta.url), 'utf8')) as Record<
  'drag' | 'release' | 'key',
  Trace
>

for (const name of ['drag', 'release', 'key'] as const) {
  test(`a ${name} gives the shader the uniforms that Liquid Glass UI's does, frame by frame`, async ({
    page: p,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'The reference traces were recorded in Chromium.')
    const trace = traces[name]
    await open(p)
    const ours = await play(p, name)
    expect(ours.length).toBe(trace.frames.length)
    for (const [i, theirs] of trace.frames.entries()) {
      const draw = ours[i] ?? null
      // Once the thumb has settled, theirs draws the same values for 15 frames more, and ours may draw them again when
      // something on the real clock (a CSS transition ending) wakes it: a repeat is not a difference.
      const before = ours.slice(0, i).findLast((d) => d !== null)
      if (draw === null && theirs !== null) expect([i, theirs]).toEqual([i, trace.frames[i - 1]])
      if (draw !== null && theirs === null) expect([i, draw.values]).toEqual([i, before?.values])
      if (theirs !== null && draw !== null) {
        const values = trace.changing.flatMap((k) => [draw.values[k] ?? Number.NaN].flat())
        expect(values.length).toBe(theirs.length)
        for (const [j, v] of values.entries()) expect([i, j, v]).toEqual([i, j, expect.closeTo(theirs[j] ?? 0, 6)])
      }
    }
    // What does not change in a trace is the same where ours sets it too.
    const last = ours.findLast((d) => d !== null)
    for (const [k, v] of Object.entries(trace.first)) {
      const set = last?.values[k]
      if (set !== undefined) expect([k, set]).toEqual([k, v])
    }
  })
}

// A program is compiled as it is first drawn with, and the page waits: one made for the hold froze the thumb as it was pressed.
test('one program draws the thumb, at rest, held and confirmed', async ({ page: p }) => {
  await p.addInitScript(() => {
    const used = new Set<unknown>()
    ;(window as unknown as { used: Set<unknown> }).used = used
    const P = WebGL2RenderingContext.prototype
    // Kept to be called with the context as `this` below.
    // oxlint-disable-next-line typescript/unbound-method
    const draw = P.drawArrays
    P.drawArrays = function (this: WebGL2RenderingContext, ...args) {
      const now = this.getParameter(this.CURRENT_PROGRAM) as WebGLProgram
      if (this.getUniformLocation(now, 'uRefract') !== null) used.add(now)
      draw.apply(this, args)
    }
  })
  await open(p)
  const used = (): Promise<number> => p.evaluate(() => (window as unknown as { used: Set<unknown> }).used.size)
  expect(await used()).toBe(1)
  await play(p, 'confirm')
  expect(await p.locator('#s').getAttribute('data-state')).toBe('success')
  expect(await used()).toBe(1)
})

test.describe('the tiers', () => {
  test('the thumb is the glass at rest: a canvas the size of the track and its room, the flat disc hidden', async ({
    page: p,
  }) => {
    await open(p)
    const probe = await p.evaluate(() => {
      const root = document.querySelector<HTMLElement>('#s')
      const canvas = root?.querySelector<HTMLCanvasElement>('canvas[data-glass-canvas]')
      const disc = root?.querySelector<HTMLElement>('[data-glass-slide="disc"]')
      return {
        tier: root?.dataset['glassTier'],
        moving: root?.dataset['glassMoving'] !== undefined,
        canvas: [canvas?.getBoundingClientRect().width, canvas?.getBoundingClientRect().height],
        disc: disc === undefined || disc === null ? null : getComputedStyle(disc).opacity,
      }
    })
    // 320 px of track and 58 px of room on both sides; 48 px of track, 18 above and 52 below.
    expect(probe).toEqual({ tier: 'webgl2', moving: true, canvas: [436, 118], disc: '0' })
  })

  test('the canvas has room to spill while the slide is not idle, and gives it back', async ({ page: p }) => {
    await open(p)
    await play(p, 'confirm')
    const size = (): Promise<number[]> =>
      p.evaluate(() => {
        const canvas = document.querySelector<HTMLCanvasElement>('#s canvas[data-glass-canvas]')
        return [canvas?.getBoundingClientRect().width ?? 0, canvas?.getBoundingClientRect().height ?? 0]
      })
    expect(await size()).toEqual([580, 262])
    await p.evaluate(() => {
      ;(window as unknown as { slideUnderTest: { reset(): void } }).slideUnderTest.reset()
    })
    await run(p, 2000)
    expect(await size()).toEqual([436, 118])
  })

  test('with WebGL2 off the thumb is the css tier: its disc, no canvas, and the slide still confirms', async ({
    page: p,
  }) => {
    await p.addInitScript(() => {
      // Both the page's canvases and the renderer's OffscreenCanvas give no WebGL2.
      for (const proto of [HTMLCanvasElement.prototype, OffscreenCanvas.prototype] as const) {
        // Kept to be called with the canvas as `this` below.
        // oxlint-disable-next-line typescript/unbound-method
        const original = proto.getContext as (this: unknown, kind: string, ...rest: unknown[]) => unknown
        Object.defineProperty(proto, 'getContext', {
          configurable: true,
          value: function (this: unknown, kind: string, ...rest: unknown[]): unknown {
            return kind === 'webgl2' ? null : Reflect.apply(original, this, [kind, ...rest])
          },
        })
      }
    })
    await p.clock.install()
    await serve(
      p,
      `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"></head><body style="margin:0">
<div id="s" style="position:absolute;left:40px;top:40px;width:320px">Slide to send $240</div>
<script type="module">
  import { createSlideToConfirm } from '/core.mjs'
  window.slideUnderTest = createSlideToConfirm(document.getElementById('s'), { hint: false, onConfirm: () => Promise.resolve() })
</script></body></html>`,
    )
    await p.waitForFunction(() => (window as unknown as GlassWindow).slideUnderTest !== undefined)
    await p.clock.runFor(500)
    expect(await p.locator('#s').getAttribute('data-glass-tier')).toBe('css')
    expect(await p.locator('#s canvas').count()).toBe(0)
    expect(await p.locator('#s [data-glass-slide="disc"]').evaluate((e) => getComputedStyle(e).opacity)).toBe('1')
    const thumb = await thumbOf(p)
    await p.mouse.move(thumb.x, thumb.y)
    await p.mouse.down()
    await p.mouse.move(thumb.x + 150, thumb.y, { steps: 6 })
    await p.mouse.move(thumb.x + 280, thumb.y, { steps: 6 })
    await p.mouse.up()
    await p.clock.runFor(1500)
    expect(await p.locator('#s').getAttribute('data-state')).toBe('success')
  })

  test('with reduced motion the thumb is the css tier too, and a tap of Space does not confirm', async ({
    page: p,
  }) => {
    await p.emulateMedia({ reducedMotion: 'reduce' })
    await p.clock.install()
    await p.addInitScript(record)
    await serve(
      p,
      `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"></head><body style="margin:0">
<div id="s" style="position:absolute;left:40px;top:40px;width:320px">Slide to send $240</div>
<script type="module">
  import { createSlideToConfirm } from '/core.mjs'
  window.slideUnderTest = createSlideToConfirm(document.getElementById('s'), { hint: false, onConfirm: () => Promise.resolve() })
</script></body></html>`,
    )
    await p.waitForFunction(() => (window as unknown as GlassWindow).slideUnderTest !== undefined)
    await p.clock.runFor(500)
    expect(await p.locator('#s').getAttribute('data-glass-tier')).toBe('css')
    await p.keyboard.press('Tab')
    await p.keyboard.press('Space')
    await p.clock.runFor(400)
    expect(await p.locator('#s').getAttribute('data-state')).toBe('idle')
  })

  test('destroying the slide takes its canvas and marks away', async ({ page: p }) => {
    await open(p)
    await p.evaluate(() => {
      ;(window as unknown as { slideUnderTest: { destroy(): void } }).slideUnderTest.destroy()
    })
    expect(await p.locator('#s canvas').count()).toBe(0)
    expect(await p.locator('#s').evaluate((e) => Object.keys(e.dataset))).toEqual([])
  })
})
