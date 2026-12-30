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
async function load(page: Page, snapshot = false, body = BODY): Promise<void> {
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
  // (The page picture's painter is a chunk of its own, shared with the core: dom-snapshot-<hash>.mjs.)
  await page.route(`${ORIGIN}/dom-snapshot-*.mjs`, (route) =>
    route.fulfill({
      path: `packages/core/dist/${new URL(route.request().url()).pathname.slice(1)}`,
      contentType: 'text/javascript',
    }),
  )
  await serve('/glass.css', 'packages/core/glass.css', 'text/css')
  await page.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"></head>${body}</html>`,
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

    for (const skipped of [false, true]) {
      test(`a take leaves the page's radios and custom elements alone${skipped ? ', skipped' : ''}`, async ({
        page,
      }) => {
        await load(page)
        const state = await page.evaluate(async (skips) => {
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
          const pictures = w.pp.createPagePicture({ skip: (el) => skips && el.matches('#one, x-counted') })
          await pictures.take()
          pictures.dispose()
          return { checked: document.querySelector<HTMLInputElement>('#one')?.checked, connected }
        }, skipped)
        expect(state).toEqual({ checked: true, connected: 1 })
      })
    }

    for (const snapshot of [false, true]) {
      test(`a take after the body was swapped pictures the page that came${snapshot ? ' (dom-snapshot)' : ''}`, async ({
        page,
      }) => {
        await load(page, snapshot)
        await take(page)
        expect(near(await at(page, 100, 100), RED)).toBe(true)
        await page.evaluate(() => {
          const body = document.createElement('body')
          body.style.cssText = 'margin:0;background:#00f'
          document.body.replaceWith(body)
        })
        await take(page)
        expect(near(await at(page, 100, 100), BLUE)).toBe(true)
        // It has a box again, which is the viewport's: a glass finds the picture by it.
        await expect(page.locator('body > canvas[data-page-picture]')).toHaveCount(1)
      })
    }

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

// An inline box that wraps over several lines is painted line by line (upstream eb6f25e): one long box cut
// where the lines break, or a whole box per line with box-decoration-break: clone. Text is transparent, so
// only the fill and the border are in the picture.
const WRAP = {
  ltr: { before: 'aaa bbb ccc ', inside: 'one two three four five six seven eight nine ten', after: ' x' },
  rtl: {
    before: 'ש ',
    inside: 'שלום עולם שלום עולם שלום עולם שלום עולם שלום עולם שלום עולם שלום',
    after: ' ש',
  },
}

function wrapBody(dir: 'ltr' | 'rtl', clone: boolean, more = ''): string {
  const { before, inside, after } = WRAP[dir]
  const decoration = clone ? 'clone' : 'slice'
  return `<body style="margin:0;background:#fff">
  <p id="column" dir="${dir}" style="position:absolute;left:50px;top:50px;width:220px;margin:0;font:16px/40px monospace;color:transparent">
    ${before}<span id="mark" style="background:#0f0;border:3px solid #00f;border-radius:8px;padding:0 4px;box-decoration-break:${decoration};-webkit-box-decoration-break:${decoration};${more}">${inside}</span>${after}
  </p>
  <script type="module">
    import * as pp from '/page-picture.mjs'
    Object.assign(window, { pp })
    document.body.dataset.ready = ''
  </script>
</body>`
}

type Line = { left: number; top: number; right: number; bottom: number }
type Probe = { what: string; x: number; y: number; color: number[] }

const midY = (line: Line): number => Math.round((line.top + line.bottom) / 2)
// A point just inside each side of a line's box.
const edgeLeft = (line: Line): number => Math.round(line.left) + 1
const edgeRight = (line: Line): number => Math.round(line.right) - 2

/** The lines of the box. (Firefox may give a line of right to left text in more than one piece: they are one line here.) */
const linesOf = (page: Page): Promise<Line[]> =>
  page.evaluate(() => {
    const lines: Line[] = []
    for (const { left, top, right, bottom } of document.querySelector('#mark')?.getClientRects() ?? []) {
      const line = lines.at(-1)
      if (line !== undefined && Math.abs(line.top - top) < 1) {
        line.left = Math.min(line.left, left)
        line.right = Math.max(line.right, right)
      } else lines.push({ left, top, right, bottom })
    }
    return lines
  })

test.describe('dom-snapshot, an inline box that wraps', () => {
  for (const { name, dir, clone } of [
    { name: 'one long box cut where the lines break', dir: 'ltr', clone: false },
    { name: 'a whole box on each line with box-decoration-break: clone', dir: 'ltr', clone: true },
    { name: 'one long box, right to left', dir: 'rtl', clone: false },
    { name: 'a whole box on each line, right to left', dir: 'rtl', clone: true },
  ] as const) {
    test(name, async ({ page }) => {
      await load(page, true, wrapBody(dir, clone))
      await take(page)
      const { lines, column } = await page.evaluate(() => {
        const mark = document.querySelector('#mark')
        const host = document.querySelector('#column')
        if (mark === null || host === null) throw new Error('missing')
        const { left, top, right, bottom } = host.getBoundingClientRect()
        return {
          lines: [...mark.getClientRects()].map((line) => ({
            left: line.left,
            top: line.top,
            right: line.right,
            bottom: line.bottom,
          })),
          column: { left, top, right, bottom },
        }
      })
      expect(lines.length).toBeGreaterThanOrEqual(3)
      const rtl = dir === 'rtl'
      const first = lines.at(0)
      const last = lines.at(-1)
      if (first === undefined || last === undefined) throw new Error('no lines')
      const gap = rtl ? column.right - first.right : first.left - column.left
      expect(gap, 'something stands before the box on its first line').toBeGreaterThan(8)
      // What stands before the box on its first line and after it on its last is not in the box.
      const probes: Probe[] = [
        {
          what: 'before the box',
          x: Math.round(rtl ? column.right - gap / 2 : column.left + gap / 2),
          y: midY(first),
          color: WHITE,
        },
        { what: 'after the box', x: rtl ? last.left - 6 : last.right + 6, y: midY(last), color: WHITE },
      ]
      for (const [i, line] of lines.entries()) {
        const mid = Math.round((line.left + line.right) / 2)
        // Every line has its own fill, top border and bottom border, and nothing of the box stands
        // outside the column (each line's stretch is cut to the line).
        probes.push(
          { what: 'fill of line ' + i, x: mid, y: midY(line), color: GREEN },
          { what: 'top border of line ' + i, x: mid, y: Math.round(line.top) + 1, color: BLUE },
          { what: 'bottom border of line ' + i, x: mid, y: Math.round(line.bottom) - 2, color: BLUE },
          { what: 'left of the column, line ' + i, x: Math.round(column.left) - 6, y: midY(line), color: WHITE },
          { what: 'right of the column, line ' + i, x: Math.round(column.right) + 6, y: midY(line), color: WHITE },
        )
        // The ends of the box are closed; where a line breaks it is open, unless each line is a whole box.
        const start = rtl ? edgeRight(line) : edgeLeft(line)
        const end = rtl ? edgeLeft(line) : edgeRight(line)
        probes.push(
          { what: 'start of line ' + i, x: start, y: midY(line), color: i === 0 || clone ? BLUE : GREEN },
          { what: 'end of line ' + i, x: end, y: midY(line), color: i === lines.length - 1 || clone ? BLUE : GREEN },
        )
      }
      const seen = await Promise.all(probes.map(({ x, y }) => at(page, x, y)))
      for (const [i, probe] of probes.entries()) {
        const message = `${probe.what} (${probe.x}, ${probe.y}): ${String(seen[i])}`
        expect(near(seen[i] ?? [], probe.color), message).toBe(true)
      }
    })
  }

  for (const { name, dir, clone } of [
    { name: 'its shadow is cut where the lines break', dir: 'ltr', clone: false },
    { name: 'its shadow is cut where the lines break, right to left', dir: 'rtl', clone: false },
    { name: 'a shadow round each line with box-decoration-break: clone', dir: 'ltr', clone: true },
  ] as const) {
    test(`${name} (#90, #116)`, async ({ page }) => {
      await load(page, true, wrapBody(dir, clone, 'box-shadow:0 0 0 5px #f00'))
      await take(page)
      const lines = await linesOf(page)
      expect(lines.length).toBeGreaterThanOrEqual(3)
      const rtl = dir === 'rtl'
      const probes: Probe[] = lines.flatMap((line, i) => {
        const mid = Math.round((line.left + line.right) / 2)
        const [before, after] = [Math.round(line.left) - 3, Math.round(line.right) + 2]
        return [
          { what: `shadow above line ${i}`, x: mid, y: Math.round(line.top) - 3, color: RED },
          { what: `shadow below line ${i}`, x: mid, y: Math.round(line.bottom) + 2, color: RED },
          { what: `start of line ${i}`, x: rtl ? after : before, y: midY(line), color: clone || i === 0 ? RED : WHITE },
          {
            what: `end of line ${i}`,
            x: rtl ? before : after,
            y: midY(line),
            color: clone || i === lines.length - 1 ? RED : WHITE,
          },
        ]
      })
      const seen = await Promise.all(probes.map(({ x, y }) => at(page, x, y)))
      for (const [i, probe] of probes.entries()) {
        const message = `${probe.what} (${probe.x}, ${probe.y}): ${String(seen[i])}`
        expect(near(seen[i] ?? [], probe.color), message).toBe(true)
      }
    })
  }

  test('it blurs what lies behind its lines, and not what stands before or after it (#90, #116)', async ({ page }) => {
    const stripes = 'background:repeating-linear-gradient(90deg,#000 0 4px,#fff 4px 8px)'
    const body = wrapBody('ltr', false, 'background:none;border:0;border-radius:0;backdrop-filter:blur(8px)')
    await load(
      page,
      true,
      body.replace('id="column"', `id="column" data-striped`).replace('margin:0;font', `margin:0;${stripes};font`),
    )
    test.skip(
      !(await page.evaluate(() => 'filter' in CanvasRenderingContext2D.prototype)),
      'a 2D canvas has no filter here, so the picture has no blur at all (WebKit)',
    )
    await take(page)
    const lines = await linesOf(page)
    const [first, last] = [lines.at(0), lines.at(-1)]
    if (first === undefined || last === undefined) throw new Error('no lines')
    /** The darkest and the lightest of one period of the stripes from `x`. */
    const span = async (x: number, y: number): Promise<number> => {
      const seen = await Promise.all(Array.from({ length: 8 }, (_, i) => at(page, Math.round(x) + i, y)))
      const reds = seen.map(([r = 0]) => r)
      return Math.max(...reds) - Math.min(...reds)
    }
    expect(await span(52, midY(first)), 'before the box').toBeGreaterThan(200)
    expect(await span(last.right + 8, midY(last)), 'after the box').toBeGreaterThan(200)
    for (const [i, line] of lines.entries())
      // oxlint-disable-next-line no-await-in-loop
      expect(await span((line.left + line.right) / 2, midY(line)), `line ${i}`).toBeLessThan(60)
  })
})

// A box with a `clip-path`, 200 x 100 at (50, 50), red over green: where the shape cuts it, the picture shows the green.
const clipBody = (clip: string): string => `<body style="margin:0;background:#fff">
  <div style="position:absolute;left:30px;top:30px;width:240px;height:140px;background:#0f0"></div>
  <div style="position:absolute;left:50px;top:50px;width:200px;height:100px;background:#f00;clip-path:${clip}"></div>
  <script type="module">
    import * as pp from '/page-picture.mjs'
    Object.assign(window, { pp })
    document.body.dataset.ready = ''
  </script>
</body>`

// Two frames one inside the other, wound the same way: only `evenodd` leaves the inner one open.
const FRAMES =
  '10px 10px, 190px 10px, 190px 90px, 10px 90px, 10px 10px, 40px 30px, 160px 30px, 160px 70px, 40px 70px, 40px 30px'

test.describe('dom-snapshot, clip-path (#201)', () => {
  // Points of the box (px from its top left corner) that the shape keeps, and points that it cuts.
  const shapes: { clip: string; kept: [number, number][]; cut: [number, number][] }[] = [
    {
      clip: 'inset(20px 30px round 10px)',
      kept: [[100, 50]],
      cut: [
        [100, 10],
        [20, 50],
        [32, 22],
      ],
    },
    {
      clip: "path('M 0 0 H 60 V 100 H 0 Z')",
      kept: [[50, 50]],
      cut: [[70, 50]],
    },
    {
      clip: 'polygon(50% 0, 100% 100%, 0 100%)',
      kept: [
        [100, 20],
        [20, 90],
        [180, 90],
      ],
      cut: [
        [10, 10],
        [190, 10],
      ],
    },
    {
      // The right side runs from (140, 20) to (110, 80).
      clip: 'polygon(0 20px, calc(100% - 60px) 20px, calc(50% + 10px) calc(100% - 20px), 0 calc(100% - 20px))',
      kept: [
        [128, 30],
        [105, 70],
      ],
      cut: [
        [146, 30],
        [124, 70],
        [60, 10],
        [60, 90],
      ],
    },
    {
      clip: `polygon(evenodd, ${FRAMES})`,
      kept: [[25, 50]],
      cut: [
        [4, 50],
        [100, 50],
      ],
    },
    {
      clip: `polygon(nonzero, ${FRAMES})`,
      kept: [
        [25, 50],
        [100, 50],
      ],
      cut: [[4, 50]],
    },
    {
      clip: 'circle(30px at 40px 50%)',
      kept: [
        [40, 50],
        [64, 50],
      ],
      cut: [
        [76, 50],
        [40, 14],
      ],
    },
    {
      // Closest side from the middle: 50 px.
      clip: 'circle()',
      kept: [
        [56, 50],
        [100, 6],
      ],
      cut: [
        [44, 50],
        [156, 50],
      ],
    },
    {
      // 200 px, from the corner.
      clip: 'circle(farthest-side at left top)',
      kept: [[170, 50]],
      cut: [[196, 60]],
    },
    {
      // Of the diagonal over the square root of 2 (158 px): 79 px.
      clip: 'circle(50%)',
      kept: [
        [30, 50],
        [170, 50],
      ],
      cut: [
        [12, 50],
        [188, 50],
      ],
    },
    {
      clip: 'ellipse()',
      kept: [
        [10, 50],
        [100, 6],
      ],
      cut: [
        [10, 10],
        [190, 90],
      ],
    },
    {
      // 40 x 50 px round (150, 50).
      clip: 'ellipse(40px 50% at right 50px top 50%)',
      kept: [
        [150, 8],
        [184, 50],
      ],
      cut: [
        [196, 50],
        [104, 50],
      ],
    },
    {
      // 150 x 50 px round (50, 50).
      clip: 'ellipse(farthest-side closest-side at 25% center)',
      kept: [[190, 50]],
      cut: [[180, 14]],
    },
  ]
  for (const { clip, kept, cut } of shapes) {
    test(clip, async ({ page }) => {
      await load(page, true, clipBody(clip))
      expect(await take(page)).toMatchObject({ engine: 'dom-snapshot' })
      const probes = [
        ...kept.map((point) => ({ what: 'kept', point, color: RED })),
        ...cut.map((point) => ({ what: 'cut', point, color: GREEN })),
      ]
      const seen = await Promise.all(probes.map(({ point: [x, y] }) => at(page, 50 + x, 50 + y)))
      for (const [i, { what, point, color }] of probes.entries())
        expect(near(seen[i] ?? [], color), `${what} at (${String(point)}): ${String(seen[i])}`).toBe(true)
    })
  }

  test('a shape it cannot work out leaves the box whole', async ({ page }) => {
    await load(page, true, clipBody('polygon(0 0, min(50%, 80px) 0, 0 100%)'))
    await take(page)
    expect(near(await at(page, 240, 140), RED)).toBe(true)
  })
})

// A background of small tiles over a large box: 1600 of them and more, 400 being the most drawn one by one.
const tiledBody = (style: string): string => `<body style="margin:0;background:#fff">
  <div id="tiled" style="position:absolute;left:50px;top:50px;width:600px;height:500px;${style}"></div>
  <script type="module">
    import * as pp from '/page-picture.mjs'
    Object.assign(window, { pp })
    document.body.dataset.ready = ''
  </script>
</body>`

for (const scale of [1, 2]) {
  test.describe(`dom-snapshot, a background of many tiles at device scale ${scale} (#202)`, () => {
    test.use({ deviceScaleFactor: scale })

    test('a gradient grid, from where its position puts it', async ({ page }) => {
      const lines = 'linear-gradient(#f00 2px,transparent 2px),linear-gradient(90deg,#00f 2px,transparent 2px)'
      await load(
        page,
        true,
        tiledBody(`background-image:${lines};background-position:3px 4px;background-size:10px 10px`),
      )
      await slowBands(page, 1)
      expect(await take(page)).toMatchObject({ engine: 'dom-snapshot', scale })
      // The first tile from the top left corner, one in the middle and the last whole one.
      const tiles = [
        [53, 54],
        [353, 294],
        [633, 534],
      ] as const
      const seen = await Promise.all(
        tiles.map(([x, y]) => Promise.all([at(page, x + 6, y + 1), at(page, x + 1, y + 6), at(page, x + 6, y + 6)])),
      )
      expect(seen).toEqual(tiles.map(() => [RED, BLUE, WHITE]))
      expect(await at(page, 45, 55), 'outside the box').toEqual(WHITE)
    })

    test('one row of them, at half opacity', async ({ page }) => {
      await load(page, true, tiledBody('opacity:0.5;background:linear-gradient(#f00,#f00) 0 20px/1px 40px repeat-x'))
      await slowBands(page, 1)
      await take(page)
      const seen = await Promise.all([at(page, 300, 60), at(page, 300, 90), at(page, 640, 90), at(page, 300, 120)])
      expect(near(seen[0] ?? [], WHITE), 'above the row').toBe(true)
      expect(near(seen[1] ?? [], [255, 127, 127]), `in the row: ${String(seen[1])}`).toBe(true)
      expect(near(seen[2] ?? [], [255, 127, 127]), `at its end: ${String(seen[2])}`).toBe(true)
      expect(near(seen[3] ?? [], WHITE), 'below the row').toBe(true)
    })

    test('an image', async ({ page }) => {
      await load(page, true, tiledBody(''))
      await slowBands(page, 1)
      await page.evaluate(() => {
        const tile = document.createElement('canvas')
        tile.width = tile.height = 10
        const ctx = tile.getContext('2d')
        const box = document.querySelector<HTMLElement>('#tiled')
        if (ctx === null || box === null) throw new Error('missing')
        ctx.fillStyle = '#f00'
        ctx.fillRect(0, 0, 5, 10)
        ctx.fillStyle = '#00f'
        ctx.fillRect(5, 0, 5, 10)
        box.style.background = `url(${tile.toDataURL()})`
      })
      // The painter loads its own copy of the image: it is in the picture once that has come.
      await expect
        .poll(async () => {
          await take(page)
          return Promise.all([at(page, 352, 305), at(page, 357, 305)])
        })
        .toEqual([RED, BLUE])
    })
  })
}

// Under everything is the page's own colour. The page is empty, so that is all the picture holds.
for (const snapshot of [false, true]) {
  test.describe(`the page's own colour${snapshot ? ' (dom-snapshot)' : ''}`, () => {
    for (const { name, body, root, colour } of [
      { name: 'black is a colour, not a clear background (#215)', body: '#000', root: '#fff', colour: [0, 0, 0] },
      { name: 'so is any other with no blue in it', body: '#f00', root: '#fff', colour: RED },
      { name: "a clear body shows the root's", body: 'rgba(0, 0, 0, 0)', root: '#00f', colour: BLUE },
      {
        name: "a body clear in another colour space shows the root's",
        body: 'color(srgb 1 0 0 / 0)',
        root: '#00f',
        colour: BLUE,
      },
    ])
      test(name, async ({ page }) => {
        await load(page, snapshot)
        await page.evaluate(
          ([b, r]) => {
            for (const element of document.querySelectorAll('body > :not(script)')) element.remove()
            document.body.style.background = b
            document.documentElement.style.background = r
          },
          [body, root] as const,
        )
        await take(page)
        // (Below the body, which has no height: only the page's own colour is there.)
        expect(await at(page, 790, 590)).toEqual(colour)
      })
  })
}

// What is skipped is out of the picture, not out of the layout: what is around it stays where it is on the page (#228).
// The column centres the red heading and the box under it: without the box the heading would be 50 px lower.
const SKIPPED = `<body style="margin:0;background:#fff">
  <div style="display:flex;flex-direction:column;justify-content:center;width:300px;height:400px">
    <div id="heading" style="height:100px;background:#f00"></div>
    <div id="keep" style="height:100px;background:#00f">
      <div style="visibility:visible;width:100px;height:100px;background:#0f0"></div>
      <canvas id="dots" width="100" height="100" style="position:absolute;left:150px;top:200px"></canvas>
    </div>
  </div>
  <script type="module">
    import * as pp from '/page-picture.mjs'
    const ctx = document.getElementById('dots').getContext('2d')
    ctx.fillStyle = '#0f0'
    ctx.fillRect(0, 0, 100, 100)
    const pictures = pp.createPagePicture({ skip: (el) => el.id === 'keep' })
    Object.assign(window, { pp, pictures })
    document.body.dataset.ready = ''
  </script>
</body>`

for (const snapshot of [false, true]) {
  test.describe(`what is skipped${snapshot ? ' (dom-snapshot)' : ''}`, () => {
    test('leaves the page around it where it is, in a take and in a retake', async ({ page }) => {
      await load(page, snapshot, SKIPPED)
      const live = await page.locator('#heading').boundingBox()
      expect(live).toEqual({ x: 0, y: 100, width: 300, height: 100 })
      // Down the middle of the heading and of the box under it: just inside each edge of the heading, and past it.
      const seen = (): Promise<number[][]> => Promise.all([95, 105, 195, 205, 245].map((y) => at(page, 125, y)))
      await take(page)
      expect(await seen()).toEqual([WHITE, RED, RED, WHITE, WHITE])
      // Nor is anything in it drawn: not what is visible in its own right, nor a canvas.
      expect(await Promise.all([at(page, 50, 250), at(page, 200, 250), at(page, 280, 250)])).toEqual([
        WHITE,
        WHITE,
        WHITE,
      ])
      await page.evaluate(async () => {
        const w = window as unknown as PictureWindow
        const heading = document.querySelector<HTMLElement>('#heading')
        if (heading === null || w.pictures === undefined) throw new Error('missing')
        heading.style.background = '#00f'
        await w.pictures.retake(new DOMRect(0, 0, 300, 400))
      })
      expect(await seen()).toEqual([WHITE, BLUE, BLUE, WHITE, WHITE])
    })

    test('is not loaded again where it is a frame, and leaves its name to a view transition', async ({ page }) => {
      await load(page, snapshot, SKIPPED)
      const state = await page.evaluate(async () => {
        const w = window as unknown as PictureWindow
        const keep = document.querySelector<HTMLElement>('#keep')
        if (keep === null || w.pictures === undefined) throw new Error('missing')
        keep.insertAdjacentHTML('beforeend', '<iframe srcdoc="in"></iframe>')
        keep.style.setProperty('view-transition-name', 'kept')
        // The frames put in the page for the picture, with a document to load.
        const loading: Element[] = []
        const observer = new MutationObserver((records) => {
          for (const node of records.flatMap((record) => [...record.addedNodes]))
            if (node instanceof Element) loading.push(...node.querySelectorAll('iframe[src], iframe[srcdoc]'))
        })
        observer.observe(document.body, { childList: true, subtree: true })
        const taking = w.pictures.take()
        // The page turns while the picture waits for its paint: a name that is there twice would end the transition.
        const turned = document.startViewTransition(() => null).ready.then(() => 'turned', String)
        await taking
        observer.disconnect()
        return { loading: loading.length, turned: await turned }
      })
      expect(state).toEqual({ loading: 0, turned: 'turned' })
    })
  })
}
