import { expect, test, type Page } from '@playwright/test'

/** The webgl2 tier: glass over a backdrop the page hands over, in every engine. */
const ORIGIN = 'https://liquidglass.test'

// A 400 px canvas of four flat quadrants, so a flipped or mirrored mapping shows.
const BODY = `<body style="margin:0;background:#fff">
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
type TestWindow = Window & { lg: Lg; glass?: ReturnType<Lg['createGlass']>; contexts: number }

async function mount(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as TestWindow
    w.contexts = 0
    // It is applied with the canvas as `this` below.
    // oxlint-disable-next-line typescript/unbound-method
    const original = HTMLCanvasElement.prototype.getContext
    // Counts the WebGL2 contexts the page is given.
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: Parameters<typeof original>) {
      const context = original.apply(this, args)
      if (args[0] === 'webgl2' && context !== null) w.contexts++
      return context
    } as typeof original
  })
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
  await page.goto(`${ORIGIN}/`)
  await page.waitForSelector('body[data-ready]', { state: 'attached' })
}

/** Puts glass on #glass over the given backdrop and waits for the tier to settle. */
async function create(page: Page, backdrop: string, refraction = 0): Promise<string | undefined> {
  await page.evaluate(
    ([b, r]) => {
      const w = window as unknown as TestWindow
      const element = document.querySelector<HTMLElement>('#glass')
      const source = document.querySelector<HTMLCanvasElement | HTMLImageElement>(b)
      if (element === null || source === null) throw new Error('missing element')
      w.glass = w.lg.createGlass(element, { backdrop: source, refraction: r })
    },
    [backdrop, refraction] as const,
  )
  await page.waitForTimeout(100)
  return page.evaluate(() => document.querySelector<HTMLElement>('#glass')?.dataset['glassTier'])
}

/** The colour of the page at a point, from a screenshot. */
async function pixel(page: Page, x: number, y: number): Promise<number[]> {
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

function near(actual: number[], expected: number[]): boolean {
  return actual.every((value, i) => Math.abs(value - (expected[i] ?? 0)) <= 8)
}

test('a glass over a backdrop draws it itself', async ({ page }) => {
  await mount(page)
  expect(await create(page, '#scene')).toBe('webgl2')
  expect(await page.locator('#glass > canvas[data-glass-canvas]').count()).toBe(1)
})

test('it shows the backdrop the right way up and the right way round', async ({ page }) => {
  await mount(page)
  await create(page, '#scene')
  // Hide the scene: whatever is seen inside the glass is now the glass's own drawing.
  await page.evaluate(() => {
    const scene = document.querySelector<HTMLElement>('#scene')
    if (scene !== null) scene.style.visibility = 'hidden'
  })
  expect(near(await pixel(page, 120, 120), [255, 0, 0])).toBe(true)
  expect(near(await pixel(page, 280, 120), [0, 255, 0])).toBe(true)
  expect(near(await pixel(page, 120, 280), [0, 0, 255])).toBe(true)
  expect(near(await pixel(page, 280, 280), [255, 255, 0])).toBe(true)
  // Outside the glass the hidden scene shows nothing.
  expect(near(await pixel(page, 20, 20), [255, 255, 255])).toBe(true)
})

test('the rim bends the backdrop and the middle stays put', async ({ page }) => {
  await mount(page)
  // The glass's left edge sits 10 px left of the line between red and green.
  await page.evaluate(() => {
    const glass = document.querySelector<HTMLElement>('#glass')
    const scene = document.querySelector<HTMLElement>('#scene')
    if (glass === null || scene === null) throw new Error('missing element')
    glass.style.left = '190px'
    scene.style.visibility = 'hidden'
  })
  // Flat glass shows what is right behind it: red.
  await create(page, '#scene', 0)
  expect(near(await pixel(page, 194, 150), [255, 0, 0])).toBe(true)
  await page.evaluate(() => {
    ;(window as unknown as TestWindow).glass?.destroy()
  })
  // With refraction the rim reads from further in, across the line: green. The middle is unmoved.
  await create(page, '#scene', 24)
  expect(near(await pixel(page, 194, 150), [0, 255, 0])).toBe(true)
  expect(near(await pixel(page, 290, 150), [0, 255, 0])).toBe(true)
  expect(near(await pixel(page, 290, 250), [255, 255, 0])).toBe(true)
})

test('every glass shares one WebGL2 context', async ({ page }) => {
  await mount(page)
  await page.evaluate(() => {
    const w = window as unknown as TestWindow
    const scene = document.querySelector<HTMLCanvasElement>('#scene')
    if (scene === null) throw new Error('no scene')
    for (let i = 0; i < 20; i++) {
      const element = document.createElement('div')
      element.style.cssText = `position:absolute;left:${(i % 5) * 80}px;top:${Math.floor(i / 5) * 80}px;width:60px;height:60px`
      document.body.append(element)
      w.lg.createGlass(element, { backdrop: scene })
    }
  })
  await page.waitForTimeout(100)
  expect(await page.locator('[data-glass-tier="webgl2"]').count()).toBe(20)
  expect(await page.evaluate(() => (window as unknown as TestWindow).contexts)).toBe(1)
})

test('a backdrop WebGL may not read leaves the glass on the tier below, without throwing', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await mount(page)
  await page.waitForFunction(() => document.querySelector<HTMLImageElement>('#foreign')?.complete === true)
  const tier = await create(page, '#foreign')
  expect(tier === 'css' || tier === 'svg').toBe(true)
  expect(errors).toEqual([])
})

test('destroy takes the canvas off and gives the context back', async ({ page }) => {
  await mount(page)
  await create(page, '#scene')
  const lost = await page.evaluate(async () => {
    const w = window as unknown as TestWindow
    const canvas = document.querySelector('canvas[data-glass-canvas]')
    w.glass?.destroy()
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => {
        resolve()
      })
    })
    return canvas?.isConnected
  })
  expect(lost).toBe(false)
  expect(await page.evaluate(() => document.querySelector<HTMLElement>('#glass')?.dataset['glassTier'])).toBeUndefined()
})

test('a user who asks for reduced transparency gets no backdrop canvas', async ({ page }) => {
  await page.emulateMedia({ contrast: 'more' })
  await mount(page)
  expect(await create(page, '#scene')).toBe('css')
  expect(await page.locator('#glass > canvas[data-glass-canvas]').count()).toBe(0)
})
