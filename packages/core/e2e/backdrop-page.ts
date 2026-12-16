import type { Page } from '@playwright/test'

/** A test page for the webgl2 tier: glass over a backdrop the page hands over. */
const ORIGIN = 'https://liquidglass.test'

// A 400 px canvas of four flat quadrants, so a flipped or mirrored mapping shows.
const BODY = `<body style="margin:0;background:#fff;min-height:3000px">
  <canvas id="scene" width="400" height="400" style="position:absolute;left:0;top:0;width:400px;height:400px"></canvas>
  <img id="foreign" src="https://elsewhere.test/pixel.png" style="position:absolute;left:0;top:420px;width:40px;height:40px">
  <div id="glass" data-glass style="position:absolute;left:100px;top:100px;width:200px;height:200px;--glass-blur:0px;--glass-saturate:100%;--glass-tint:transparent;--glass-shadow:none"></div>
  <script type="module">
    import * as lg from '/core.mjs'
    const ctx = document.getElementById('scene').getContext('2d')
    for (const [x, y, colour] of [[0, 0, '#ff0000'], [200, 0, '#00ff00'], [0, 200, '#0000ff'], [200, 200, '#ffff00']]) {
      ctx.fillStyle = colour
      ctx.fillRect(x, y, 200, 200)
    }
    window.lg = lg
    document.body.dataset.ready = ''
  </script>
</body>`

// One red pixel, served from another origin without CORS: WebGL may not read it.
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg=='

type Lg = typeof import('../src/index.ts')
export type TestWindow = Window & {
  lg: Lg
  glass?: ReturnType<Lg['createGlass']>
  contexts: number
  gl?: WebGL2RenderingContext
  uploads: number
}

export async function mount(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as TestWindow
    w.contexts = 0
    // It is applied with the canvas as `this` below.
    // oxlint-disable-next-line typescript/unbound-method
    const original = HTMLCanvasElement.prototype.getContext
    // Counts the WebGL2 contexts the page is given.
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: Parameters<typeof original>) {
      const context = original.apply(this, args)
      if (args[0] === 'webgl2' && context !== null) {
        w.contexts++
        w.gl = context as WebGL2RenderingContext
      }
      return context
    } as typeof original
    // The renderer draws into an OffscreenCanvas where it can (webgl.ts): its context counts too.
    // It is applied with the canvas as `this` below.
    // oxlint-disable-next-line typescript/unbound-method
    const offscreen = OffscreenCanvas.prototype.getContext
    OffscreenCanvas.prototype.getContext = function (this: OffscreenCanvas, ...args: Parameters<typeof offscreen>) {
      const context = offscreen.apply(this, args)
      if (args[0] === 'webgl2' && context !== null) {
        w.contexts++
        w.gl = context as WebGL2RenderingContext
      }
      return context
    } as typeof offscreen
    // Counts uploads of a picture (an image or a canvas) to the GPU.
    w.uploads = 0
    // It is applied with the context as `this` below.
    // oxlint-disable-next-line typescript/unbound-method
    const upload = WebGL2RenderingContext.prototype.texImage2D
    WebGL2RenderingContext.prototype.texImage2D = function (this: WebGL2RenderingContext, ...args: unknown[]) {
      const last = args.at(-1)
      if (last instanceof HTMLImageElement || last instanceof HTMLCanvasElement) w.uploads++
      Reflect.apply(upload, this, args)
    }
  })
  // An image whose response never comes.
  await page.route(`${ORIGIN}/held.png`, () => new Promise<void>(() => {}))
  await page.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await page.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await page.route('https://elsewhere.test/pixel.png', (route) =>
    route.fulfill({ body: Buffer.from(PNG, 'base64'), contentType: 'image/png' }),
  )
  await page.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"></head>${BODY}</html>`,
    }),
  )
  await page.goto(`${ORIGIN}/`, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('body[data-ready]', { state: 'attached' })
}

/** Waits for the page to draw a few frames: the glass draws on the next one. */
export async function frames(page: Page, count = 3): Promise<void> {
  await page.evaluate(
    (n) =>
      new Promise<void>((resolve) => {
        let left = n
        const step = (): void => {
          left--
          if (left <= 0) resolve()
          else requestAnimationFrame(step)
        }
        requestAnimationFrame(step)
      }),
    count,
  )
}

export function tierOf(page: Page): Promise<string | undefined> {
  return page.evaluate(() => document.querySelector<HTMLElement>('#glass')?.dataset['glassTier'])
}

/** Puts glass on #glass over the given backdrop and waits for the tier to settle. */
export async function create(
  page: Page,
  backdrop: string,
  refraction?: number,
  extra: { live?: boolean; tier?: 'css' | 'svg' } = {},
): Promise<string | undefined> {
  await page.evaluate(
    ([b, r, e]) => {
      const w = window as unknown as TestWindow
      const element = document.querySelector<HTMLElement>('#glass')
      const source = document.querySelector<HTMLCanvasElement | HTMLImageElement>(b)
      if (element === null || source === null) throw new Error('missing element')
      w.glass = w.lg.createGlass(element, { backdrop: source, ...(r === null ? {} : { refraction: r }), ...e })
    },
    [backdrop, refraction ?? null, extra] as const,
  )
  await frames(page)
  return tierOf(page)
}

/** The colour of the page at a point, from a screenshot. */
export async function pixel(page: Page, x: number, y: number): Promise<number[]> {
  const shot = await page.screenshot({ clip: { x, y, width: 1, height: 1 } })
  return page.evaluate(
    async (bytes) => {
      const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
      const canvas = new OffscreenCanvas(1, 1)
      const ctx = canvas.getContext('2d')
      ctx?.drawImage(image, 0, 0)
      return Array.from(ctx?.getImageData(0, 0, 1, 1).data ?? []).slice(0, 3)
    },
    [...shot],
  )
}

export function near(actual: number[], expected: number[]): boolean {
  return actual.every((value, i) => Math.abs(value - (expected[i] ?? 0)) <= 8)
}
/** Which of the scene's four colours a pixel shows most of, under the glass's tint and light. */
export function dominant([r = 0, g = 0, b = 0]: number[]): string {
  const by = 40
  if (r > g + by && r > b + by) return 'red'
  if (g > r + by && g > b + by) return 'green'
  if (b > r + by && b > g + by) return 'blue'
  if (r > b + by && g > b + by) return 'yellow'
  return 'none'
}
