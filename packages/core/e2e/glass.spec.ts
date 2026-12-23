import { expect, test, type Page } from '@playwright/test'

import { frames } from './backdrop-page.ts'

/** createGlass from the built package, and the kit's stylesheet, served to a test page. */
const ORIGIN = 'https://liquidglass.test'

const BODY = `<body style="margin:0;min-height:100vh;background:repeating-linear-gradient(90deg,#ff5a36 0 6px,#2f6bff 6px 12px)">
  <div id="glass" data-glass style="width:240px;height:120px;margin:40px"></div>
  <div id="pill" data-glass style="width:200px;height:40px;margin:40px;border-radius:calc(infinity * 1px)"></div>
  <div id="bare">Bare</div>
  <div class="extra"></div><div class="extra"></div><div class="extra"></div><div class="extra"></div>
  <script type="module">
    import * as lg from '/core.mjs'
    window.lg = lg
    document.body.dataset.ready = ''
  </script>
</body>`

type Lg = typeof import('../src/index.ts')
type TestWindow = Window & { lg: Lg; glasses: ReturnType<Lg['createGlass']>[]; supportsCalls: number }

async function mount(page: Page, init?: () => void): Promise<void> {
  await page.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await page.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await page.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"></head>${BODY}</html>`,
    }),
  )
  if (init !== undefined) await page.addInitScript(init)
  await page.goto(`${ORIGIN}/`)
  await page.waitForSelector('body[data-ready]')
}

/** Creates glass on the element (after destroying the last one made) and returns its tier. */
function create(page: Page, selector = '#glass', refraction?: number): Promise<string> {
  return page.evaluate(
    ([s, r]) => {
      const w = window as unknown as TestWindow
      const element = document.querySelector<HTMLElement>(s)
      if (element === null) throw new Error('no element ' + s)
      const glass = w.lg.createGlass(element, r === null ? {} : { refraction: r })
      w.glasses = [...(w.glasses ?? []), glass]
      return glass.tier
    },
    [selector, refraction ?? null] as const,
  )
}

function destroyLast(page: Page): Promise<void> {
  return page.evaluate(() => {
    ;(window as unknown as TestWindow).glasses?.at(-1)?.destroy()
  })
}

/** Red channel of a 1 px tall row of the page. */
async function row(page: Page, x: number, y: number, width: number): Promise<number[]> {
  const shot = await page.screenshot({ clip: { x, y, width, height: 1 } })
  return page.evaluate(
    async (bytes) => {
      const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
      const canvas = new OffscreenCanvas(image.width, 1)
      const ctx = canvas.getContext('2d')
      if (ctx === null) return []
      ctx.drawImage(image, 0, 0)
      return Array.from(ctx.getImageData(0, 0, image.width, 1).data.filter((_, i) => i % 4 === 0))
    },
    [...shot],
  )
}

function meanDifference(a: number[], b: number[]): number {
  return a.reduce((sum, v, i) => sum + Math.abs(v - (b[i] ?? 0)), 0) / a.length
}

/** Red and green of one pixel of the displacement map drawn for the last glass. */
function mapPixel(page: Page, x: number, y: number): Promise<[number, number]> {
  return page.evaluate(
    async ([px, py]) => {
      const href = document.querySelector('svg[data-glass-filters] feImage')?.getAttribute('href') ?? ''
      const image = await createImageBitmap(await (await fetch(href)).blob())
      const canvas = new OffscreenCanvas(image.width, image.height)
      const ctx = canvas.getContext('2d')
      if (ctx === null) return [0, 0] as [number, number]
      ctx.drawImage(image, 0, 0)
      const d = ctx.getImageData(px, py, 1, 1).data
      return [d[0] ?? 0, d[1] ?? 0] as [number, number]
    },
    [x, y] as const,
  )
}

test('reports the tier it draws: svg in Chromium, css elsewhere', async ({ page, browserName }) => {
  await mount(page)
  const tier = await create(page)
  expect(await page.locator('#glass').getAttribute('data-glass-tier')).toBe(tier)
  const filters = await page.locator('svg[data-glass-filters] filter').count()
  const backdrop = await page
    .locator('#glass')
    .evaluate(
      (el) =>
        getComputedStyle(el).getPropertyValue('backdrop-filter') ||
        getComputedStyle(el).getPropertyValue('-webkit-backdrop-filter'),
    )
  if (browserName === 'chromium') {
    expect(tier).toBe('svg')
    expect(filters).toBe(1)
    expect(backdrop).toMatch(/url\(/u)
  } else {
    expect(tier).toBe('css')
    expect(filters).toBe(0)
  }
  expect(backdrop).toMatch(/blur\(12px\)/u)
})

test.describe('the svg tier', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'the svg tier is Chromium only')

  test('bends the stripes at the rim and nowhere else', async ({ page }) => {
    await mount(page)
    const box = await page.locator('#glass').boundingBox()
    if (box === null) throw new Error('the glass has no box')
    const y = box.y + box.height / 2
    /** The rim and the middle, with the same filter in place bending by \`refraction\`. */
    const sample = async (refraction: number): Promise<[number[], number[]]> => {
      await destroyLast(page)
      await create(page, '#glass', refraction)
      await frames(page)
      return [await row(page, box.x + 1, y, 14), await row(page, box.x + 80, y, 80)]
    }
    const [rimFlat, middleFlat] = await sample(0)
    const [rimBent, middleBent] = await sample(12)
    expect(meanDifference(rimFlat, rimBent)).toBeGreaterThan(10)
    expect(meanDifference(middleFlat, middleBent)).toBeLessThan(2)
  })

  test('never shifts the middle, also right after creating and right after a resize', async ({ page }) => {
    await mount(page)
    const box = await page.locator('#glass').boundingBox()
    if (box === null) throw new Error('the glass has no box')
    const y = box.y + box.height / 2
    await create(page, '#glass', 0)
    await frames(page)
    const flat = await row(page, box.x + 80, y, 80)
    await destroyLast(page)
    await create(page, '#glass')
    expect(meanDifference(flat, await row(page, box.x + 80, y, 80))).toBeLessThan(2)
    await page.locator('#glass').evaluate((el) => {
      el.style.width = '260px'
    })
    expect(meanDifference(flat, await row(page, box.x + 80, y, 80))).toBeLessThan(2)
  })

  test('takes the size from layout, not from a transform', async ({ page }) => {
    await mount(page)
    await create(page)
    const map = page.locator('svg[data-glass-filters] feImage')
    await expect(map).toHaveAttribute('width', '240')
    await page.locator('#glass').evaluate((el) => {
      el.style.scale = '1.5'
      // A new height too: once the map has it, the size was read again with the scale on.
      el.style.height = '130px'
    })
    await expect(map).toHaveAttribute('height', '130')
    await expect(map).toHaveAttribute('width', '240')
  })

  test('follows a pill radius (calc(infinity * 1px)) into the map', async ({ page }) => {
    await mount(page)
    await create(page, '#pill')
    await expect(page.locator('svg[data-glass-filters] feImage')).toHaveAttribute('width', '200')
    // (2, 2) lies outside a 20 px corner: no displacement. The top edge's middle is bent downwards.
    expect(await mapPixel(page, 2, 2)).toEqual([128, 128])
    expect((await mapPixel(page, 100, 1))[1]).toBeGreaterThan(160)
  })

  test('follows the size and a radius change from a class', async ({ page }) => {
    await mount(page)
    await create(page)
    const map = page.locator('svg[data-glass-filters] feImage')
    await page.locator('#glass').evaluate((el) => {
      el.style.width = '300px'
    })
    await expect(map).toHaveAttribute('width', '300')
    const href = await map.getAttribute('href')
    await page.addStyleTag({ content: '.square { border-radius: 2px }' })
    await page.locator('#glass').evaluate((el) => {
      el.classList.add('square')
    })
    await expect(map).not.toHaveAttribute('href', href ?? '')
  })

  test('drops to css while the user asks for reduced transparency, and comes back', async ({ page }) => {
    await mount(page)
    expect(await create(page)).toBe('svg')
    const cdp = await page.context().newCDPSession(page)
    const emulate = (value: string) =>
      cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value }] })
    await emulate('reduce')
    await expect(page.locator('#glass')).toHaveAttribute('data-glass-tier', 'css')
    expect(await page.locator('svg[data-glass-filters]').count()).toBe(0)
    await emulate('')
    await expect(page.locator('#glass')).toHaveAttribute('data-glass-tier', 'svg')
    expect(await page.locator('svg[data-glass-filters] filter').count()).toBe(1)
  })
})

test('asks the browser once per window, however many glasses there are', async ({ page }) => {
  await mount(page, () => {
    const w = window as unknown as TestWindow
    w.supportsCalls = 0
    const supports = CSS.supports.bind(CSS)
    CSS.supports = ((...args: [string, string]) => {
      w.supportsCalls++
      return supports(...args)
    }) as typeof CSS.supports
  })
  await create(page)
  const once = await page.evaluate(() => (window as unknown as TestWindow).supportsCalls)
  await page.evaluate(() => {
    const w = window as unknown as TestWindow
    for (const element of document.querySelectorAll<HTMLElement>('.extra')) w.lg.createGlass(element)
  })
  expect(await page.evaluate(() => (window as unknown as TestWindow).supportsCalls)).toBe(once)
})

test('one glass per element: a second call returns the same glass', async ({ page }) => {
  await mount(page)
  const same = await page.evaluate(() => {
    const { createGlass } = (window as unknown as TestWindow).lg
    const element = document.querySelector<HTMLElement>('#bare')
    if (element === null) return false
    const first = createGlass(element)
    const second = createGlass(element)
    first.destroy()
    return first === second && !Object.hasOwn(element.dataset, 'glassTier')
  })
  expect(same).toBe(true)
})

test('destroy leaves the element as it was, and can be called twice', async ({ page }) => {
  await mount(page)
  const before = await page.locator('#bare').evaluate((el) => el.outerHTML)
  await create(page, '#bare')
  await page.evaluate(() => {
    const glass = (window as unknown as TestWindow).glasses.at(-1)
    glass?.destroy()
    glass?.destroy()
  })
  expect(await page.locator('#bare').evaluate((el) => el.outerHTML)).toBe(before)
  expect(await page.locator('svg[data-glass-filters]').count()).toBe(0)
})
