import { expect, test, type Page } from '@playwright/test'

import { pixel } from './backdrop-page.ts'

// The page-picture export: pictures of the viewport, in every engine, at device scale 1 and 2.

const ORIGIN = 'https://liquidglass.test'

// Red in the top half, blue in the bottom half (of an 800 x 600 viewport), and a green canvas.
const BODY = `<body style="margin:0;background:#fff">
  <div id="red" style="position:absolute;left:50px;top:50px;width:150px;height:150px;background:#f00"></div>
  <div id="blue" style="position:absolute;left:50px;top:400px;width:150px;height:150px;background:#00f"></div>
  <canvas id="green" width="150" height="150" style="position:absolute;left:400px;top:50px;width:150px;height:150px"></canvas>
  <div id="glass" data-glass style="position:absolute;left:300px;top:250px;width:200px;height:100px"></div>
  <script type="module">
    import * as lg from '/core.mjs'
    import * as pp from '/page-picture.mjs'
    const ctx = document.getElementById('green').getContext('2d')
    ctx.fillStyle = '#0f0'
    ctx.fillRect(0, 0, 150, 150)
    Object.assign(window, { lg, pp })
    document.body.dataset.ready = ''
  </script>
</body>`

type Lg = typeof import('../src/index.ts')
type Pp = typeof import('../src/page-picture/index.ts')
type Picture = Awaited<ReturnType<ReturnType<Pp['createPagePicture']>['take']>>
type PictureWindow = Window & { lg: Lg; pp: Pp; pictures?: ReturnType<Pp['createPagePicture']>; picture?: Picture }

/** Loads the test page; `snapshot` takes html-in-canvas away, so that every engine paints with dom-snapshot. */
async function load(page: Page, snapshot = false): Promise<void> {
  if (snapshot) {
    await page.addInitScript(() => {
      Reflect.deleteProperty(CanvasRenderingContext2D.prototype, 'drawElementImage')
    })
  }
  const serve = async (path: string, file: string, type: string): Promise<void> => {
    await page.route(`${ORIGIN}${path}`, (route) => route.fulfill({ path: file, contentType: type }))
  }
  await serve('/core.mjs', 'packages/core/dist/index.mjs', 'text/javascript')
  await serve('/page-picture.mjs', 'packages/core/dist/page-picture/index.mjs', 'text/javascript')
  await serve('/glass.css', 'packages/core/glass.css', 'text/css')
  await page.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"></head>${BODY}</html>`,
    }),
  )
  await page.goto(`${ORIGIN}/`)
  await page.waitForSelector('body[data-ready]', { state: 'attached' })
}

/** Takes a picture; what it is. */
function take(page: Page): Promise<{ engine: string; scale: number; kind: string; width: number }> {
  return page.evaluate(async () => {
    const w = window as unknown as PictureWindow
    w.pictures ??= w.pp.createPagePicture()
    w.picture = await w.pictures.take()
    const { source, scale, engine } = w.picture
    return { engine, scale, kind: source instanceof ImageData ? 'bytes' : 'canvas', width: source.width }
  })
}

/** The picture's colour at a point of the viewport (CSS px). */
function at(page: Page, x: number, y: number): Promise<number[]> {
  return page.evaluate(
    ([px, py]) => {
      const picture = (window as unknown as PictureWindow).picture
      if (picture === undefined) throw new Error('no picture')
      const { source, scale } = picture
      const sx = Math.floor(px * scale)
      const sy = Math.floor(py * scale)
      const data =
        source instanceof ImageData
          ? source.data.slice((sy * source.width + sx) * 4, (sy * source.width + sx) * 4 + 4)
          : (source.getContext('2d')?.getImageData(sx, sy, 1, 1).data ?? new Uint8ClampedArray(4))
      return [...data].slice(0, 3)
    },
    [x, y] as const,
  )
}

const RED = [255, 0, 0]
const GREEN = [0, 255, 0]
const BLUE = [0, 0, 255]
const WHITE = [255, 255, 255]
const near = (actual: number[], expected: number[]): boolean =>
  actual.every((value, i) => Math.abs(value - (expected[i] ?? 0)) <= 8)

/** Makes performance.now step by `ms` on every call, so that a band of dom-snapshot measures that long. */
async function slowBands(page: Page, ms: number): Promise<void> {
  await page.evaluate((step) => {
    let t = 0
    performance.now = (): number => (t += step)
  }, ms)
}

for (const scale of [1, 2]) {
  test.describe(`at device scale ${scale}`, () => {
    test.use({ deviceScaleFactor: scale })

    test('take pictures the viewport, canvases included, by feature', async ({ page }) => {
      await load(page)
      // A slow machine (CI's software GL) may measure the top half over 8 ms and finish at scale 1,
      // as it should; here the bands are timed at 1 ms, so the picture keeps the device's scale.
      await slowBands(page, 1)
      const picture = await take(page)
      const hic = await page.evaluate(() => 'drawElementImage' in CanvasRenderingContext2D.prototype)
      expect(picture.engine).toBe(hic ? 'html-in-canvas' : 'dom-snapshot')
      expect(picture.scale).toBe(scale)
      expect(picture.width).toBe(800 * scale)
      expect(near(await at(page, 100, 100), RED)).toBe(true)
      expect(near(await at(page, 100, 450), BLUE)).toBe(true)
      expect(near(await at(page, 450, 100), GREEN)).toBe(true)
      expect(near(await at(page, 700, 500), WHITE)).toBe(true)
    })

    test('a glass draws from the picture', async ({ page }) => {
      await load(page)
      await take(page)
      await page.evaluate(() => {
        const w = window as unknown as PictureWindow
        const glass = document.querySelector<HTMLElement>('#glass')
        if (glass === null || w.picture === undefined) throw new Error('missing')
        // Over the red box (50 to 200 both ways).
        glass.style.left = '75px'
        glass.style.top = '75px'
        glass.style.width = '100px'
        w.lg.createGlass(glass, { backdrop: w.picture.source })
      })
      await page.waitForSelector('#glass[data-glass-tier="webgl2"]')
      // The red box goes from the page: what the glass shows of it comes from the picture.
      await page.evaluate(() => {
        const red = document.querySelector<HTMLElement>('#red')
        if (red !== null) red.style.visibility = 'hidden'
      })
      const [r = 0, g = 0] = await pixel(page, 125, 125)
      expect(r - g).toBeGreaterThan(25)
    })

    test("a take leaves the page's radios and custom elements alone", async ({ page }) => {
      await load(page)
      const state = await page.evaluate(async () => {
        const w = window as unknown as PictureWindow
        document.body.insertAdjacentHTML(
          'beforeend',
          '<input type="Radio" name="pick" id="one" checked><x-counted></x-counted>',
        )
        let connected = 0
        customElements.define(
          'x-counted',
          class extends HTMLElement {
            connectedCallback(): void {
              connected++
            }
          },
        )
        const pictures = w.pp.createPagePicture()
        await pictures.take()
        pictures.dispose()
        return { checked: document.querySelector<HTMLInputElement>('#one')?.checked, connected }
      })
      expect(state).toEqual({ checked: true, connected: 1 })
    })

    test('a take and a retake at once both finish', async ({ page }) => {
      await load(page)
      await take(page)
      const ms = await page.evaluate(async () => {
        const w = window as unknown as PictureWindow
        const red = document.querySelector<HTMLElement>('#red')
        if (red === null || w.pictures === undefined) throw new Error('missing')
        const started = performance.now()
        await Promise.all([w.pictures.take(), w.pictures.retake(red.getBoundingClientRect())])
        return performance.now() - started
      })
      expect(ms).toBeLessThan(1000)
    })

    test('dispose during a take ends it at once', async ({ page }) => {
      await load(page)
      const result = await page.evaluate(async () => {
        const w = window as unknown as PictureWindow
        const pictures = w.pp.createPagePicture()
        const started = performance.now()
        const taking = pictures.take().then(() => 'resolved', String)
        // A macrotask: the take is waiting for its paint event (html-in-canvas) when dispose comes.
        await new Promise((resolve) => {
          setTimeout(resolve, 0)
        })
        pictures.dispose()
        return { outcome: await taking, ms: performance.now() - started }
      })
      // A dom-snapshot take may have finished before dispose; one still waiting is refused as disposed.
      expect(result.outcome).toMatch(/resolved|disposed/u)
      expect(result.ms).toBeLessThan(500)
    })

    test('retake draws a changed part of the picture again, in place', async ({ page }) => {
      await load(page)
      await take(page)
      const same = await page.evaluate(async () => {
        const w = window as unknown as PictureWindow
        const red = document.querySelector<HTMLElement>('#red')
        if (red === null || w.pictures === undefined) throw new Error('missing')
        const before = w.picture?.source
        red.style.background = '#0f0'
        await w.pictures.retake(red.getBoundingClientRect())
        return before === w.picture?.source
      })
      expect(same).toBe(true)
      expect(near(await at(page, 100, 100), GREEN)).toBe(true)
      expect(near(await at(page, 100, 450), BLUE)).toBe(true)
    })

    test('dispose takes the canvases out and refuses more pictures', async ({ page }) => {
      await load(page)
      await take(page)
      expect(await page.locator('[data-page-picture]').count()).toBe(1)
      const after = await page.evaluate(async () => {
        const w = window as unknown as PictureWindow
        const canvas = document.querySelector<HTMLCanvasElement>('[data-page-picture]')
        w.pictures?.dispose()
        w.pictures?.dispose()
        const refused = await w.pictures?.take().then(
          () => false,
          () => true,
        )
        return { width: canvas?.width, refused }
      })
      expect(after).toEqual({ width: 0, refused: true })
      expect(await page.locator('[data-page-picture]').count()).toBe(0)
    })
  })
}

test.describe('dom-snapshot at device scale 2', () => {
  test.use({ deviceScaleFactor: 2 })

  test('a top half over 8 ms finishes the take at scale 1', async ({ page }) => {
    await load(page, true)
    await slowBands(page, 9)
    const picture = await take(page)
    expect(picture).toMatchObject({ engine: 'dom-snapshot', scale: 1, width: 800 })
    expect(near(await at(page, 100, 100), RED)).toBe(true)
    expect(near(await at(page, 100, 450), BLUE)).toBe(true)
  })

  test('a cheap top half keeps scale 2', async ({ page }) => {
    await load(page, true)
    await slowBands(page, 1)
    expect(await take(page)).toMatchObject({ engine: 'dom-snapshot', scale: 2, width: 1600 })
  })

  test('the page changing between the halves takes the top half again: no tear', async ({ page }) => {
    await load(page, true)
    // 5 ms: the bottom half waits for the next frame.
    await slowBands(page, 5)
    await page.evaluate(() => {
      // Runs before the take's own frame: the red box turns green between the halves.
      requestAnimationFrame(() => {
        const red = document.querySelector<HTMLElement>('#red')
        if (red !== null) red.style.background = '#0f0'
      })
    })
    expect(await take(page)).toMatchObject({ scale: 2 })
    expect(near(await at(page, 100, 100), GREEN)).toBe(true)
  })

  test('a scroll between the halves takes the top half again: no tear', async ({ page }) => {
    await load(page, true)
    await page.evaluate(() => {
      document.body.style.height = '3000px'
    })
    await slowBands(page, 5)
    await page.evaluate(() => {
      requestAnimationFrame(() => {
        scrollTo(0, 100)
      })
    })
    await take(page)
    // Scrolled by 100: the red box (50 to 200) is at -50 to 100 in the viewport, the blue one at 300 to 450.
    expect(near(await at(page, 100, 50), RED)).toBe(true)
    expect(near(await at(page, 100, 120), WHITE)).toBe(true)
    expect(near(await at(page, 100, 320), BLUE)).toBe(true)
  })
})

test.describe('dom-snapshot, takes at once', () => {
  test.use({ deviceScaleFactor: 2 })

  test('a second take runs after the first and pictures the page as it then is', async ({ page }) => {
    await load(page, true)
    // 5 ms: each take's bottom half waits for the next frame.
    await slowBands(page, 5)
    await page.evaluate(async () => {
      const w = window as unknown as PictureWindow
      const red = document.querySelector<HTMLElement>('#red')
      if (red === null) throw new Error('missing')
      // The box turns green on the first frame and blue on the second, between the second take's halves.
      requestAnimationFrame(() => {
        red.style.background = '#0f0'
        requestAnimationFrame(() => {
          red.style.background = '#00f'
        })
      })
      w.pictures = w.pp.createPagePicture()
      const [, second] = await Promise.all([w.pictures.take(), w.pictures.take()])
      w.picture = second
    })
    expect(near(await at(page, 100, 100), BLUE)).toBe(true)
  })
})
