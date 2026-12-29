import { expect, type Page } from '@playwright/test'

import { skipDraws } from './skip-draws.ts'

// The page of the interactive glass tests (interactive.spec.ts, pull.spec.ts, tinted.spec.ts): the
// four-colour scene, glass elements over it, and what the tests read of the glass. Once the glass
// has drawn, the page's clock stands still and each test moves it on (`run`).
const ORIGIN = 'https://liquidglass.test'

export type Lg = typeof import('../src/index.ts')
export type Counts = { frames: number; styles: number; textures: number }
export type TestWindow = Window & {
  lg: Lg
  glasses: Record<string, ReturnType<Lg['createGlass']>>
  counts: Counts
  /** What the glass shader was last given, by name. */
  glass: Record<string, number[]>
  /** The page does not hear the real pointer now (`expectNoFrames`). */
  deaf: boolean
}

/** Counts frames asked for, style reads and textures made, and keeps what the glass shader is given. */
export function instrument(): void {
  const w = window as unknown as TestWindow
  w.counts = { frames: 0, styles: 0, textures: 0 }
  w.glass = {}
  w.deaf = false
  for (const type of ['pointermove', 'pointerenter', 'pointerleave'])
    window.addEventListener(
      type,
      (event) => {
        if (w.deaf && event.isTrusted) event.stopImmediatePropagation()
      },
      { capture: true },
    )
  // Kept to be called with `window` as `this` below.
  // oxlint-disable-next-line typescript/unbound-method
  const frame = window.requestAnimationFrame
  window.requestAnimationFrame = (callback) => {
    w.counts.frames++
    return frame.call(window, callback)
  }
  // Kept to be called with `window` as `this` below.
  // oxlint-disable-next-line typescript/unbound-method
  const style = window.getComputedStyle
  window.getComputedStyle = (element, pseudo) => {
    w.counts.styles++
    return style.call(window, element, pseudo)
  }
  const P = WebGL2RenderingContext.prototype
  // Kept to be called with the context as `this` below.
  // oxlint-disable-next-line typescript/unbound-method
  const texture = P.createTexture
  P.createTexture = function (this: WebGL2RenderingContext) {
    w.counts.textures++
    return texture.call(this)
  }
  const names = new WeakMap<WebGLUniformLocation, { program: WebGLProgram; name: string }>()
  const programs = new Map<WebGLProgram, Record<string, number[]>>()
  let current: WebGLProgram | null = null
  // Kept to be called with the context as `this` below.
  // oxlint-disable-next-line typescript/unbound-method
  const locate = P.getUniformLocation
  P.getUniformLocation = function (this: WebGL2RenderingContext, program, name) {
    const at = locate.call(this, program, name)
    if (at !== null) names.set(at, { program, name })
    return at
  }
  // Kept to be called with the context as `this` below.
  // oxlint-disable-next-line typescript/unbound-method
  const use = P.useProgram
  P.useProgram = function (this: WebGL2RenderingContext, program) {
    current = program
    use.call(this, program)
  }
  for (const fn of ['uniform1f', 'uniform1i', 'uniform2fv', 'uniform3fv', 'uniform4fv'] as const) {
    const set = P[fn] as (this: WebGL2RenderingContext, at: WebGLUniformLocation | null, value: unknown) => void
    Object.defineProperty(P, fn, {
      value: function (
        this: WebGL2RenderingContext,
        at: WebGLUniformLocation | null,
        value: number | Iterable<number>,
      ) {
        const known = at === null ? undefined : names.get(at)
        if (known !== undefined) {
          const values = programs.get(known.program) ?? {}
          programs.set(known.program, values)
          values[known.name] = typeof value === 'number' ? [value] : [...value]
        }
        set.call(this, at, value)
      },
    })
  }
  // Kept to be called with the context as `this` below.
  // oxlint-disable-next-line typescript/unbound-method
  const draw = P.drawArrays
  P.drawArrays = function (this: WebGL2RenderingContext, ...args) {
    const values = current === null ? undefined : programs.get(current)
    if (values !== undefined && 'uHalf' in values) w.glass = { ...values }
    draw.apply(this, args)
  }
}

/**
 * The four-colour scene and glass elements (`left top width height` each), on a page of this colour.
 * `skipDraws`: the page's WebGL draws do nothing, for tests that read no pixels (skip-draws.ts).
 */
export async function mount(
  page: Page,
  glasses: Record<string, [number, number, number, number] | [number, number, number, number, string]>,
  background = '#fff',
  { skipDraws: skip = false } = {},
): Promise<void> {
  const elements = Object.entries(glasses)
    .map(
      ([id, [x, y, w, h, more = '']]) =>
        `<div id="${id}" data-glass tabindex="0" style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:9999px;${more}"></div>`,
    )
    .join('')
  await page.clock.install()
  if (skip) await skipDraws(page)
  await page.addInitScript(instrument)
  // One red pixel from another origin, without CORS: WebGL may not read it.
  await page.route('https://elsewhere.test/pixel.png', (route) =>
    route.fulfill({
      body: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==',
        'base64',
      ),
      contentType: 'image/png',
    }),
  )
  await page.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await page.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  // (The painter a slide to confirm loads, a chunk beside the core.)
  await page.route(`${ORIGIN}/dom-snapshot-*.mjs`, (route) =>
    route.fulfill({
      path: `packages/core/dist/${new URL(route.request().url()).pathname.slice(1)}`,
      contentType: 'text/javascript',
    }),
  )
  await page.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html style="background:${background}"><head><link rel="stylesheet" href="/glass.css"></head>
<body style="margin:0;background:${background}">
<canvas id="scene" width="400" height="400" style="position:absolute;left:0;top:0;width:400px;height:400px"></canvas>
<img id="foreign" src="https://elsewhere.test/pixel.png" style="position:absolute;left:0;top:420px;width:40px;height:40px">
${elements}
<script type="module">
  import * as lg from '/core.mjs'
  const ctx = document.getElementById('scene').getContext('2d')
  for (const [x, y, c] of [[0, 0, '#ff0000'], [200, 0, '#00ff00'], [0, 200, '#0000ff'], [200, 200, '#ffff00']]) {
    ctx.fillStyle = c
    ctx.fillRect(x, y, 200, 200)
  }
  window.lg = lg
  window.glasses = {}
  document.body.dataset.ready = ''
</script></body></html>`,
    }),
  )
  await page.setViewportSize({ width: 800, height: 600 })
  await page.goto(`${ORIGIN}/`)
  await page.waitForSelector('body[data-ready]', { state: 'attached' })
}

/** Puts glass on each element (interactive unless said otherwise) and waits until it draws. */
export async function glass(
  page: Page,
  ids: string[],
  options: {
    interactive?: boolean
    tint?: number
    material?: 'clear' | 'tinted'
    pull?: boolean
    kind?: 'card'
    backdrop?: string
  } = {},
): Promise<void> {
  await page.evaluate(
    ([list, o]) => {
      const w = window as unknown as TestWindow
      const scene = document.querySelector<HTMLCanvasElement>('#scene')
      for (const id of list) {
        const element = document.querySelector<HTMLElement>(`#${id}`)
        if (element === null || scene === null) throw new Error('missing ' + id)
        const backdrop = o.material === 'tinted' ? {} : { backdrop: scene }
        w.glasses[id] = w.lg.createGlass(element, { ...backdrop, interactive: o.interactive ?? true, ...o })
      }
    },
    [ids, options] as const,
  )
  await Promise.all(
    ids.map((id) =>
      page.waitForFunction((i) => document.querySelector<HTMLElement>(`#${i}`)?.dataset['glassTier'] === 'webgl2', id),
    ),
  )
  await hold(page)
}

/** Stops the page's clock: from here on it moves only by `run`. */
export async function hold(page: Page): Promise<void> {
  const now = await page.evaluate(() => Date.now())
  await page.clock.pauseAt(now + 1000)
}

/** Moves the page's clock on by `ms`, frame by frame. */
export const run = (page: Page, ms: number): Promise<void> => page.clock.runFor(ms)

/** The glass's CSS scale (1: none set). */
export const scaleOf = (page: Page, id: string): Promise<number> =>
  page.evaluate((i) => Number(document.querySelector<HTMLElement>(`#${i}`)?.style.scale ?? '') || 1, id)
/** What the glass shader was last given under this name, to 4 places. */
export const uniform = (page: Page, name: string): Promise<number[]> =>
  page.evaluate((n) => ((window as unknown as TestWindow).glass[n] ?? []).map((v) => Math.round(v * 1e4) / 1e4), name)
export const counts = (page: Page): Promise<Counts> =>
  page.evaluate(() => ({ ...(window as unknown as TestWindow).counts }))
/**
 * Expects the glass to be at rest: no frame is asked for in `ms`, nor for what `meanwhile` does. The real pointer is not
 * heard for as long: on CI Firefox has one over the middle of its window, and each move or leave of it asks for frames.
 */
export async function expectNoFrames(page: Page, ms: number, meanwhile?: () => Promise<void>): Promise<void> {
  const deaf = (on: boolean): Promise<void> =>
    page.evaluate((now) => {
      ;(window as unknown as TestWindow).deaf = now
    }, on)
  await deaf(true)
  // What it may have begun before ends first.
  await run(page, 3000)
  const before = await counts(page)
  await meanwhile?.()
  await run(page, ms)
  expect((await counts(page)).frames).toBe(before.frames)
  await deaf(false)
}
export const canvasStyle = (page: Page, id: string): Promise<string | null | undefined> =>
  page.evaluate((i) => document.querySelector(`#${i} > canvas`)?.getAttribute('style'), id)

/**
 * The first column in [from, to) of row `y` of the page where green outweighs red (the red | green
 * edge), in CSS px: a screenshot has as many pixels per CSS px as the device.
 */
export async function edge(page: Page, y: number, from: number, to: number): Promise<number> {
  const shot = await page.screenshot({ clip: { x: from, y, width: to - from, height: 1 } })
  const at = await page.evaluate(
    async ([bytes, width]) => {
      const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
      const canvas = new OffscreenCanvas(image.width, 1)
      const ctx = canvas.getContext('2d')
      ctx?.drawImage(image, 0, 0)
      const data = ctx?.getImageData(0, 0, image.width, 1).data ?? new Uint8ClampedArray()
      for (let x = 0; x < image.width; x++)
        if ((data[x * 4 + 1] ?? 0) > (data[x * 4] ?? 0)) return (x * width) / image.width
      return -1
    },
    [[...shot], to - from] as const,
  )
  return at === -1 ? -1 : from + at
}
