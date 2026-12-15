import { expect, test, type Page } from '@playwright/test'

/** createGlass from the built package, and the kit's stylesheet, served to a test page. */
const ORIGIN = 'https://liquidglass.test'

const BODY = `<body style="margin:0;min-height:100vh;background:repeating-linear-gradient(90deg,#ff5a36 0 6px,#2f6bff 6px 12px)">
  <div id="glass" data-glass style="width:240px;height:120px;margin:40px"></div>
  <div id="bare">Bare</div>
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

/** Creates glass on #glass and returns its tier. */
function create(page: Page, selector = '#glass'): Promise<string> {
  return page.evaluate((s) => {
    const w = window as unknown as TestWindow
    const element = document.querySelector<HTMLElement>(s)
    if (element === null) throw new Error('no element ' + s)
    const glass = w.lg.createGlass(element)
    w.glasses = [...(w.glasses ?? []), glass]
    return glass.tier
  }, selector)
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

test('the svg tier bends the stripes at the rim and nowhere else', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'the svg tier is Chromium only')
  await mount(page)
  const box = await page.locator('#glass').boundingBox()
  if (box === null) throw new Error('the glass has no box')
  const y = box.y + box.height / 2
  /** The rim and the middle with the same filter in place, bending by \`refraction\`. */
  const sample = async (refraction: number): Promise<[number[], number[]]> => {
    await page.evaluate((r) => {
      const element = document.querySelector<HTMLElement>('#glass')
      if (element === null) return
      const w = window as unknown as TestWindow
      w.glasses?.at(-1)?.destroy()
      w.glasses = [...(w.glasses ?? []), w.lg.createGlass(element, { refraction: r })]
    }, refraction)
    await page.waitForTimeout(100)
    return [await row(page, box.x + 1, y, 14), await row(page, box.x + 80, y, 80)]
  }
  const [rimFlat, middleFlat] = await sample(0)
  const [rimBent, middleBent] = await sample(40)
  expect(meanDifference(rimFlat, rimBent)).toBeGreaterThan(10)
  expect(meanDifference(middleFlat, middleBent)).toBeLessThan(2)
})

test('the tier drops while the user asks for reduced transparency, and comes back', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'only Chromium can emulate prefers-reduced-transparency (over CDP)')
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
  await Promise.all([create(page, '#bare'), create(page, '#bare'), create(page, '#bare'), create(page, '#bare')])
  expect(await page.evaluate(() => (window as unknown as TestWindow).supportsCalls)).toBe(once)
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

test('the map follows the size and the corner radius', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'the svg tier is Chromium only')
  await mount(page)
  await create(page)
  const map = page.locator('svg[data-glass-filters] feImage')
  expect(await map.getAttribute('width')).toBe('240')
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
