import { expect, test, type Page } from '@playwright/test'

/** The kit's stylesheet, read by Playwright from the repository root and served to the page. */
const KIT = 'packages/core/glass.css'
const ORIGIN = 'https://liquidglass.test'

/** Stripes narrower than the blur radius behind the glass, so the blur has something to soften. */
const BODY = `<body style="margin:0;min-height:100vh;background:repeating-linear-gradient(90deg,#ff5a36 0 6px,#2f6bff 6px 12px)">
  <div id="glass" data-glass style="width:240px;height:120px;margin:40px">Glass</div>
  <div id="user" data-glass class="user-round">User class</div>
  <div id="user-var" data-glass class="user-var">User variable</div>
  <div id="tw" data-glass class="rounded-none">Tailwind utility</div>
  <script>document.body.dataset.js = 'ran'</script>
</body>`

/** Tailwind v4's own layer order, with one utility. */
const TAILWIND = '@layer theme, base, components, utilities; @layer utilities { .rounded-none { border-radius: 0 } }'
const USER = '.user-round { border-radius: 4px } .user-var { --glass-radius: 8px }'

/**
 * Serves a page that links the kit's stylesheet, with `before` and `after` CSS around the
 * link. It is all markup, so it also works with scripts turned off.
 */
async function mount(page: Page, { before = '', after = '' } = {}): Promise<void> {
  await page.route(`${ORIGIN}/glass.css`, (route) => route.fulfill({ path: KIT, contentType: 'text/css' }))
  const head = `<style>${before}</style><link rel="stylesheet" href="/glass.css"><style>${after}</style>`
  await page.route(`${ORIGIN}/`, (route) =>
    route.fulfill({ contentType: 'text/html', body: `<!doctype html><html><head>${head}</head>${BODY}</html>` }),
  )
  await page.goto(`${ORIGIN}/`)
}

function read(page: Page, selector: string, property: string): Promise<string> {
  return page.locator(selector).evaluate((el, name) => getComputedStyle(el).getPropertyValue(name), property)
}

/** The backdrop filter as computed, whichever spelling the engine reports. */
async function backdrop(page: Page, selector = '#glass'): Promise<string> {
  const plain = await read(page, selector, 'backdrop-filter')
  return plain === '' ? read(page, selector, '-webkit-backdrop-filter') : plain
}

/** The channels of a computed colour such as `rgba(255, 255, 255, 0.24)`. */
function channels(colour: string): number[] {
  return (colour.match(/[\d.]+/gu) ?? []).map(Number)
}

/** Alpha of a computed colour (1 when it has none). */
function alpha(colour: string): number {
  return channels(colour)[3] ?? 1
}

function matches(page: Page, query: string): Promise<boolean> {
  return page.evaluate((q) => matchMedia(q).matches, query)
}

test.describe('with scripts turned off', () => {
  test.use({ javaScriptEnabled: false })

  test('the material comes from CSS alone', async ({ page }) => {
    await mount(page)
    expect(await page.locator('body').getAttribute('data-js')).toBeNull()
    expect(await backdrop(page)).toMatch(/blur\(12px\)/u)
    expect(await read(page, '#glass', 'border-radius')).toBe('24px')
    const tint = alpha(await read(page, '#glass', 'background-color'))
    expect(tint).toBeGreaterThan(0.1)
    expect(tint).toBeLessThan(0.5)
  })
})

test.describe('your styles win over the defaults', () => {
  test('a cascade layer of your own wins when it comes after components', async ({ page }) => {
    await mount(page, { before: '@layer components, app; @layer app { .user-round { border-radius: 4px } }' })
    expect(await read(page, '#user', 'border-radius')).toBe('4px')
  })

  test('a cascade layer of your own declared before the kit loses to it (documented)', async ({ page }) => {
    await mount(page, { before: '@layer app { .user-round { border-radius: 4px } }' })
    expect(await read(page, '#user', 'border-radius')).toBe('24px')
  })

  for (const order of ['before', 'after'] as const) {
    test(`an unlayered class, loaded ${order} the kit`, async ({ page }) => {
      await mount(page, { [order]: USER })
      expect(await read(page, '#user', 'border-radius')).toBe('4px')
      expect(await read(page, '#user-var', 'border-radius')).toBe('8px')
    })

    test(`a Tailwind utility, loaded ${order} the kit`, async ({ page }) => {
      await mount(page, { [order]: TAILWIND })
      expect(await read(page, '#tw', 'border-radius')).toBe('0px')
    })
  }
})

test.describe('user preferences', () => {
  test('a dark colour scheme darkens the tint', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await mount(page)
    expect(channels(await read(page, '#glass', 'background-color'))[0]).toBeLessThan(100)
  })

  test('a dark class on an ancestor darkens the tint without the media query', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' })
    await mount(page)
    await page.evaluate(() => {
      document.documentElement.classList.add('dark')
    })
    expect(channels(await read(page, '#glass', 'background-color'))[0]).toBeLessThan(100)
  })

  test('more contrast turns the glass opaque', async ({ page }) => {
    await page.emulateMedia({ contrast: 'more' })
    await mount(page)
    test.skip(!(await matches(page, '(prefers-contrast: more)')), 'this engine cannot emulate prefers-contrast')
    expect(await backdrop(page)).toBe('none')
    expect(alpha(await read(page, '#glass', 'background-color'))).toBeGreaterThan(0.9)
  })

  test('forced colours drop every effect', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' })
    await mount(page)
    test.skip(!(await matches(page, '(forced-colors: active)')), 'this engine cannot emulate forced-colors')
    expect(await backdrop(page)).toBe('none')
    expect(await read(page, '#glass', 'box-shadow')).toBe('none')
  })

  test('reduced transparency turns the glass opaque', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'only Chromium can emulate prefers-reduced-transparency (over CDP)')
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }],
    })
    await mount(page)
    expect(await matches(page, '(prefers-reduced-transparency: reduce)')).toBe(true)
    expect(await backdrop(page)).toBe('none')
    expect(alpha(await read(page, '#glass', 'background-color'))).toBeGreaterThan(0.9)
  })
})

/** Relative luminance of an sRGB colour. */
function luminance(colour: number[]): number {
  const [r = 0, g = 0, b = 0] = colour.slice(0, 3).map((v) => {
    const s = v / 255
    return s <= 0.039_28 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG contrast ratio between two opaque colours. */
function contrast(a: number[], b: number[]): number {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

/** Text over an opaque state stays readable: the tint and the text colour keep a 7:1 ratio. */
async function expectReadable(page: Page): Promise<void> {
  const tint = channels(await read(page, '#glass', 'background-color'))
  const text = channels(await read(page, '#glass', 'color'))
  expect(contrast(tint, text)).toBeGreaterThan(7)
}

async function darkPage(page: Page): Promise<void> {
  await page.evaluate(() => {
    document.documentElement.classList.add('dark')
  })
}

test.describe('opaque states follow the page theme, not only the system', () => {
  test('a dark page with more contrast gets a dark opaque panel', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light', contrast: 'more' })
    await mount(page, { before: 'html { color: #fff }' })
    test.skip(!(await matches(page, '(prefers-contrast: more)')), 'this engine cannot emulate prefers-contrast')
    await darkPage(page)
    expect(channels(await read(page, '#glass', 'background-color'))[0]).toBeLessThan(100)
    await expectReadable(page)
  })

  test('a dark page with reduced transparency gets a dark opaque panel', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'only Chromium can emulate prefers-reduced-transparency (over CDP)')
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setEmulatedMedia', {
      features: [
        { name: 'prefers-reduced-transparency', value: 'reduce' },
        { name: 'prefers-color-scheme', value: 'light' },
      ],
    })
    await mount(page, { before: 'html { color: #fff }' })
    await darkPage(page)
    expect(channels(await read(page, '#glass', 'background-color'))[0]).toBeLessThan(100)
    await expectReadable(page)
  })

  test('a light page on a dark system keeps the light glass', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await mount(page)
    await page.evaluate(() => {
      document.documentElement.dataset['theme'] = 'light'
    })
    expect(channels(await read(page, '#glass', 'background-color'))[0]).toBeGreaterThan(200)
  })
})

test('forced colours do not change the size of the glass', async ({ page }) => {
  await mount(page)
  const before = await page.locator('#glass').boundingBox()
  await page.emulateMedia({ forcedColors: 'active' })
  test.skip(!(await matches(page, '(forced-colors: active)')), 'this engine cannot emulate forced-colors')
  expect(await page.locator('#glass').boundingBox()).toEqual(before)
})

/** Spread (standard deviation) of the red channel along one row of the page, 160 px from x. */
async function spread(page: Page, x: number, y: number): Promise<number> {
  const shot = await page.screenshot({ clip: { x, y, width: 160, height: 1 } })
  return page.evaluate(
    async (bytes) => {
      const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
      const canvas = new OffscreenCanvas(image.width, 1)
      const ctx = canvas.getContext('2d')
      if (ctx === null) return 0
      ctx.drawImage(image, 0, 0)
      const d = ctx.getImageData(0, 0, image.width, 1).data
      const values: number[] = []
      // The red channel: the stripes differ most there (255 against 47).
      for (let i = 0; i < d.length; i += 4) values.push(d[i] ?? 0)
      const mean = values.reduce((s, v) => s + v, 0) / values.length
      return Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length)
    },
    [...shot],
  )
}

test('the glass softens the stripes behind it', async ({ page, browserName }) => {
  // WebKit (macOS) and Firefox (Linux CI) leave backdrop-filter out of headless screenshots
  // altogether, even on a plain element, so their pixels prove nothing either way.
  test.skip(browserName !== 'chromium', 'headless screenshots in this engine leave backdrop-filter out')
  await mount(page)
  const box = await page.locator('#glass').boundingBox()
  if (box === null) throw new Error('the glass has no box')
  const row = box.y + box.height / 2
  const under = await spread(page, box.x + 40, row)
  const beside = await spread(page, box.x + box.width + 40, row)
  expect(under).toBeLessThan(beside * 0.6)
})
