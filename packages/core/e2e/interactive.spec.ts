import { expect, test, type Page } from '@playwright/test'

// Interactive glass (createGlass with `interactive: true`) on the webgl2 tier, in every engine:
// the swell, the lights, the frame loop and the scaled host. Once the glass has drawn, the page's
// clock stands still and each test moves it on (`run`): the springs then step the same 16 ms frames
// on a slow machine as on a fast one.
const ORIGIN = 'https://liquidglass.test'

type Lg = typeof import('../src/index.ts')
type Counts = { frames: number; styles: number; textures: number }
type TestWindow = Window & {
  lg: Lg
  glasses: Record<string, ReturnType<Lg['createGlass']>>
  counts: Counts
  /** What the glass shader was last given, by name. */
  glass: Record<string, number[]>
}

/** Counts frames asked for, style reads and textures made, and keeps what the glass shader is given. */
function instrument(): void {
  const w = window as unknown as TestWindow
  w.counts = { frames: 0, styles: 0, textures: 0 }
  w.glass = {}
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

/** The four-colour scene and glass elements (`left top width height` each), on a page of this colour. */
async function mount(
  page: Page,
  glasses: Record<string, [number, number, number, number]>,
  background = '#fff',
): Promise<void> {
  const elements = Object.entries(glasses)
    .map(
      ([id, [x, y, w, h]]) =>
        `<div id="${id}" data-glass tabindex="0" style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:9999px"></div>`,
    )
    .join('')
  await page.clock.install()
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
async function glass(page: Page, ids: string[], options: { interactive?: boolean; tint?: number } = {}): Promise<void> {
  await page.evaluate(
    ([list, o]) => {
      const w = window as unknown as TestWindow
      const scene = document.querySelector<HTMLCanvasElement>('#scene')
      for (const id of list) {
        const element = document.querySelector<HTMLElement>(`#${id}`)
        if (element === null || scene === null) throw new Error('missing ' + id)
        w.glasses[id] = w.lg.createGlass(element, { backdrop: scene, interactive: o.interactive ?? true, ...o })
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
async function hold(page: Page): Promise<void> {
  const now = await page.evaluate(() => Date.now())
  await page.clock.pauseAt(now + 1000)
}

/** Moves the page's clock on by `ms`, frame by frame. */
const run = (page: Page, ms: number): Promise<void> => page.clock.runFor(ms)

/** The glass's CSS scale (1: none set). */
const scaleOf = (page: Page, id: string): Promise<number> =>
  page.evaluate((i) => Number(document.querySelector<HTMLElement>(`#${i}`)?.style.scale ?? '') || 1, id)
/** What the glass shader was last given under this name, to 4 places. */
const uniform = (page: Page, name: string): Promise<number[]> =>
  page.evaluate((n) => ((window as unknown as TestWindow).glass[n] ?? []).map((v) => Math.round(v * 1e4) / 1e4), name)
const counts = (page: Page): Promise<Counts> => page.evaluate(() => ({ ...(window as unknown as TestWindow).counts }))
const canvasStyle = (page: Page, id: string): Promise<string | null | undefined> =>
  page.evaluate((i) => document.querySelector(`#${i} > canvas`)?.getAttribute('style'), id)

/**
 * The first column in [from, to) of row `y` of the page where green outweighs red (the red | green
 * edge), in CSS px: a screenshot has as many pixels per CSS px as the device.
 */
async function edge(page: Page, y: number, from: number, to: number): Promise<number> {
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

test('interactive glass swells under a hover and a press, lights up, and comes back to rest', async ({ page }) => {
  // It steps hover, press and rest frame by frame; CI's software GL draws each one slowly.
  test.setTimeout(60_000)
  await mount(page, { glass: [80, 160, 240, 80] })
  await glass(page, ['glass'])
  const rest = await canvasStyle(page, 'glass')
  expect(await scaleOf(page, 'glass')).toBe(1)
  expect(await uniform(page, 'uHalf')).toEqual([180, 60])
  await page.mouse.move(230, 190)
  await run(page, 2500)
  expect(await scaleOf(page, 'glass')).toBe(1.04)
  expect((await uniform(page, 'uHalf'))[1]).toBeGreaterThan(60)
  await page.mouse.down()
  await run(page, 2500)
  expect(await scaleOf(page, 'glass')).toBe(1.05)
  expect((await uniform(page, 'uGlow'))[3]).toBeCloseTo(3.55, 2)
  expect((await uniform(page, 'uLight'))[3]).toBeCloseTo(0.3, 2)
  expect(await uniform(page, 'uBevel')).toEqual([62])
  await page.mouse.up()
  await page.mouse.move(600, 500)
  await run(page, 3000)
  expect(await scaleOf(page, 'glass')).toBe(1)
  expect(await uniform(page, 'uGlow')).toEqual([0, 0, 0, 0])
  expect(await uniform(page, 'uLight')).toEqual([0, 0, 1, 0])
  expect(await uniform(page, 'uHalf')).toEqual([180, 60])
  expect(await canvasStyle(page, 'glass')).toBe(rest)
})

test('glass without the option never moves, and asks for no frame under the pointer', async ({ page }) => {
  await mount(page, { glass: [80, 160, 240, 80] })
  await glass(page, ['glass'], { interactive: false })
  await run(page, 200)
  const before = await counts(page)
  await page.mouse.move(230, 190)
  await page.mouse.down()
  await run(page, 300)
  await page.mouse.up()
  await page.mouse.move(600, 500)
  await run(page, 300)
  expect(await scaleOf(page, 'glass')).toBe(1)
  expect((await counts(page)).frames).toBe(before.frames)
  expect(await uniform(page, 'uLightMix')).toEqual([0])
})

test('the frame loop stops once the glass rests', async ({ page }) => {
  await mount(page, { glass: [80, 160, 240, 80] })
  await glass(page, ['glass'])
  await page.mouse.move(230, 190)
  await page.mouse.down()
  await run(page, 200)
  await page.mouse.up()
  await page.mouse.move(600, 500)
  await run(page, 3000)
  expect(await scaleOf(page, 'glass')).toBe(1)
  const settled = await counts(page)
  await run(page, 500)
  expect((await counts(page)).frames).toBe(settled.frames)
})

test('the frame loop also rests while the glass is hovered, and while it is held down', async ({ page }) => {
  await mount(page, { glass: [80, 160, 240, 80] })
  await glass(page, ['glass'])
  await page.mouse.move(230, 190)
  await run(page, 3000)
  const hovered = await counts(page)
  await run(page, 500)
  expect((await counts(page)).frames).toBe(hovered.frames)
  await page.mouse.down()
  await run(page, 3000)
  const held = await counts(page)
  await run(page, 500)
  expect((await counts(page)).frames).toBe(held.frames)
  expect(await scaleOf(page, 'glass')).toBe(1.05)
  await page.mouse.up()
})

test('glasses of two sizes swell without reading styles or making pictures again', async ({ page }) => {
  await mount(page, { a: [40, 40, 240, 80], b: [40, 300, 120, 48] })
  await glass(page, ['a', 'b'])
  const press = async (x: number, y: number): Promise<void> => {
    await page.mouse.move(x, y)
    await page.mouse.down()
    await run(page, 150)
    await page.mouse.up()
    await run(page, 150)
  }
  const round = async (): Promise<void> => {
    await press(160, 80)
    await press(100, 324)
    await page.mouse.move(600, 500)
    await run(page, 3000)
    expect(await scaleOf(page, 'a')).toBe(1)
    expect(await scaleOf(page, 'b')).toBe(1)
  }
  await round()
  const first = await counts(page)
  await round()
  const second = await counts(page)
  expect(second.frames).toBeGreaterThan(first.frames)
  expect(second.styles).toBe(first.styles)
  expect(second.textures).toBe(first.textures)
})

test('under reduced motion the glass neither swells nor flashes, and the light under a press comes at once', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mount(page, { glass: [80, 160, 240, 80] })
  await glass(page, ['glass'])
  await page.mouse.move(230, 190)
  await run(page, 300)
  expect(await scaleOf(page, 'glass')).toBe(1)
  await page.mouse.down()
  await run(page, 50)
  expect(await uniform(page, 'uLight')).toEqual([45, -15, 270, 0.3])
  expect(await scaleOf(page, 'glass')).toBe(1)
  expect(await uniform(page, 'uGlow')).toEqual([0, 0, 0, 0])
  expect(await uniform(page, 'uHalf')).toEqual([180, 60])
  await page.mouse.up()
  await run(page, 50)
  expect(await uniform(page, 'uLight')).toEqual([0, 0, 1, 0])
})

test('pressed glass shows what lies behind it from where it is, scaled about its centre', async ({ page }) => {
  // Two clear glasses over the red | green edge at x = 200: one centred on it, one whose centre is
  // 40 px left of it. At rest the edge shows where it is on the page, along the rows through their
  // centres.
  await mount(page, { centred: [80, 120, 240, 80], beside: [40, 10, 240, 80] })
  await glass(page, ['centred', 'beside'], { tint: 0 })
  expect(await edge(page, 160, 150, 260)).toBe(200)
  expect(await edge(page, 50, 150, 260)).toBe(200)
  // (Each frame draws two glasses: on CI's software GL a second of them takes a few seconds.)
  test.setTimeout(60_000)
  const pressed = async (id: string, x: number, y: number, centre: number): Promise<number> => {
    await page.mouse.move(x, y)
    await page.mouse.down()
    await run(page, 1200)
    expect(await scaleOf(page, id)).toBe(1.05)
    const at = await edge(page, y, 150, 260)
    await page.mouse.up()
    // How far the edge is from where it shows through glass scaled 1.05 about its centre.
    return Math.abs(at - (centre + (200 - centre) * 1.05))
  }
  expect(await pressed('centred', 150, 160, 200)).toBeLessThanOrEqual(1)
  expect(await pressed('beside', 100, 50, 160)).toBeLessThanOrEqual(1)
})

test('the glass says whether it is light or dark, for the text on it', async ({ page }) => {
  await mount(page, { glass: [80, 160, 240, 80] }, '#1c1c1e')
  await glass(page, ['glass'], { interactive: false })
  const tone = (): Promise<string | undefined> =>
    page.evaluate(() => document.querySelector<HTMLElement>('#glass')?.dataset['glassTone'])
  expect(await tone()).toBe('dark')
  await page.evaluate(() => {
    document.documentElement.style.background = '#fff'
    document.body.style.background = '#fff'
  })
  await run(page, 100)
  expect(await tone()).toBe('light')
  await page.evaluate(() => {
    ;(window as unknown as TestWindow).glasses['glass']?.destroy()
  })
  expect(await tone()).toBeUndefined()
})

test('Space on the focused glass lights its centre without scaling it, until the key is up', async ({ page }) => {
  await mount(page, { glass: [80, 160, 240, 80] })
  await glass(page, ['glass'])
  await page.focus('#glass')
  await page.keyboard.down(' ')
  await run(page, 1000)
  expect(await uniform(page, 'uLight')).toEqual([0, 0, 270, 0.3])
  const glow = await uniform(page, 'uGlow')
  expect(glow.slice(0, 2)).toEqual([0, 0])
  expect(glow[3]).toBeGreaterThan(0)
  expect(await scaleOf(page, 'glass')).toBe(1)
  await page.keyboard.up(' ')
  await run(page, 3000)
  expect(await uniform(page, 'uLight')).toEqual([0, 0, 1, 0])
  expect(await uniform(page, 'uGlow')).toEqual([0, 0, 0, 0])
  const rested = await counts(page)
  await run(page, 500)
  expect((await counts(page)).frames).toBe(rested.frames)
})

test('interactive glass over a backdrop it cannot show stays still', async ({ page }) => {
  await mount(page, { glass: [80, 160, 240, 80] })
  await page.waitForFunction(() => document.querySelector<HTMLImageElement>('#foreign')?.complete === true)
  await page.evaluate(() => {
    const w = window as unknown as TestWindow
    const element = document.querySelector<HTMLElement>('#glass')
    const foreign = document.querySelector<HTMLImageElement>('#foreign')
    if (element === null || foreign === null) throw new Error('setup')
    w.glasses['glass'] = w.lg.createGlass(element, { backdrop: foreign, interactive: true })
  })
  await hold(page)
  await run(page, 200)
  expect(await page.evaluate(() => document.querySelector<HTMLElement>('#glass')?.dataset['glassTier'])).not.toBe(
    'webgl2',
  )
  await page.mouse.move(230, 190)
  await page.mouse.down()
  await run(page, 300)
  expect(await scaleOf(page, 'glass')).toBe(1)
  // (The loop runs for about a second after the mouse comes onto the page, as the cursor light comes in.)
  await run(page, 1500)
  const still = await counts(page)
  await run(page, 300)
  expect((await counts(page)).frames).toBe(still.frames)
  await page.mouse.up()
})
