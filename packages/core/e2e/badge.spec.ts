import { readFileSync } from 'node:fs'

import { expect, test, type Page } from '@playwright/test'

import traces from './reference/badge-traces.json' with { type: 'json' }

// createBadge against Liquid Glass UI's own GlassBadge (reference/README.md): its pictures over a plain
// page (they paint what lies behind the badge; this paints the colour it sits on, so a page of one
// colour is where the two are the same) and the place of its flow frame by frame, recorded from their
// harness with tools/reference/badge.mjs; then what a badge is as an element, which theirs is not.
const ORIGIN = 'https://liquidglass.test'
const CLIP = { x: 40, y: 130, width: 140, height: 90 }
const FONT =
  "ui-sans-serif,system-ui,sans-serif,'Apple Color Emoji','Segoe UI Emoji','Segoe UI Symbol','Noto Color Emoji'"

type Options = Record<string, unknown>

/** Serves `body` (with glass.css, and the core at `/core.mjs`). */
async function serve(p: Page, body: string, background = ''): Promise<void> {
  await p.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await p.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await p.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"></head><body style="margin:0;font-family:${FONT}${background}">${body}</body></html>`,
    }),
  )
  await p.goto(`${ORIGIN}/`)
}

/** A badge at 80, 160 in a 400 × 400 box (as their harness has it), made with `options`, as window.badge. */
function page(options: Options, style = '', markup = ''): string {
  return `<div style="position:relative;width:400px;height:400px">
<span id="badge" data-glass-badge style="position:absolute;left:80px;top:160px${style}">${markup}</span></div>
<script type="module">
  import { createBadge } from '/core.mjs'
  window.badge = createBadge(document.querySelector('#badge'), ${JSON.stringify(options)})
</script>`
}

/** Serves a badge and, on a stopped clock, lets it draw and 500 ms go by. */
async function open(p: Page, options: Options, { style = '', background = '' } = {}): Promise<void> {
  await p.clock.install()
  await serve(p, page(options, style), background)
  await p.waitForFunction(() => document.querySelector<HTMLElement>('#badge')?.dataset['glassTier'] === 'webgl2')
  await p.clock.pauseAt((await p.evaluate(() => Date.now())) + 1000)
  await p.clock.runFor(500)
}

/** The references (pictures and traces) were set in the system font of a Mac (ui-sans-serif, system-ui). */
const MAC_FONT = process.platform === 'darwin'

/** How far a picture of the badge is from theirs: the largest difference of a channel. */
async function difference(p: Page, reference: string): Promise<number> {
  const shot = await p.screenshot({ clip: CLIP })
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
      for (let i = 0; i < ours.data.length; i++)
        max = Math.max(max, Math.abs((ours.data[i] ?? 0) - (theirs.data[i] ?? 0)))
      return max
    },
    [[...shot], [...expected]] as const,
  )
}

test.describe('at 2 device px per CSS px', () => {
  test.use({ deviceScaleFactor: 2 })

  test("a label looks as Liquid Glass UI's does under reduced motion: still, centred", async ({
    page: p,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'The reference pictures were taken in Chromium.')
    test.skip(!MAC_FONT, "The reference was set in a Mac's system font: other systems set other glyphs and widths.")
    await p.emulateMedia({ reducedMotion: 'reduce' })
    await open(p, { label: 'New' })
    expect(await difference(p, 'badge-still-light@2x.png')).toBeLessThanOrEqual(1)
  })

  test("a label looks as Liquid Glass UI's does, its flow where it begins", async ({ page: p, browserName }) => {
    test.skip(browserName !== 'chromium', 'The reference pictures were taken in Chromium.')
    test.skip(!MAC_FONT, "The reference was set in a Mac's system font: other systems set other glyphs and widths.")
    await open(p, { label: 'New', speed: 0 })
    expect(await difference(p, 'badge-flow-light@2x.png')).toBeLessThanOrEqual(1)
  })

  // (A count is their still text, in a badge 40 px wide.)
  test("a count looks as Liquid Glass UI's text does, centred in a narrow badge", async ({ page: p, browserName }) => {
    test.skip(browserName !== 'chromium', 'The reference pictures were taken in Chromium.')
    test.skip(!MAC_FONT, "The reference was set in a Mac's system font: other systems set other glyphs and widths.")
    await open(p, { count: 120 }, { style: ';width:40px' })
    expect(await difference(p, 'badge-still-narrow-light@2x.png')).toBeLessThanOrEqual(1)
  })
})

test("a label looks as Liquid Glass UI's does on a dark page", async ({ page: p, browserName }) => {
  test.skip(browserName !== 'chromium', 'The reference pictures were taken in Chromium.')
  test.skip(!MAC_FONT, "The reference was set in a Mac's system font: other systems set other glyphs and widths.")
  await open(p, { label: 'New', speed: 0 }, { background: ';background:#1c1c1e' })
  expect(await difference(p, 'badge-flow-dark.png')).toBeLessThanOrEqual(1)
})

/** Where the first "New" of the row is drawn (fillText's x, at its 12 px) on each of 150 frames of 16 ms. */
async function flowOf(p: Page, hover: boolean): Promise<number[]> {
  await p.addInitScript(() => {
    const w = window as unknown as { xs: number[] }
    w.xs = []
    // Kept to be called with the context as `this` below.
    // oxlint-disable-next-line typescript/unbound-method
    const fill = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (this: CanvasRenderingContext2D, ...args) {
      if (args[0] === 'New' && this.font.includes('12px')) w.xs.push(args[1])
      fill.apply(this, args)
    }
  })
  await open(p, { label: 'New' })
  const xs: number[] = []
  for (let i = 0; i < 150; i++) {
    // One frame after the other, in order.
    // oxlint-disable-next-line no-await-in-loop
    if (hover && i === 40) await p.mouse.move(300, 300)
    // oxlint-disable-next-line no-await-in-loop
    await p.clock.runFor(16)
    // The row is drawn unit by unit on a frame: the first is where the flow is.
    // oxlint-disable-next-line no-await-in-loop
    xs.push(await p.evaluate(() => (window as unknown as { xs: number[] }).xs.splice(0)[0] ?? Number.NaN))
  }
  return xs
}

/** The largest distance between two flows once ours is shifted by the whole frames (at most 6) that bring them closest. */
function apart(theirs: number[], ours: number[]): { shift: number; max: number } {
  let best = { shift: 0, max: Infinity }
  for (let shift = -6; shift <= 6; shift++) {
    let max = 0
    let n = 0
    for (const [i, x] of theirs.entries()) {
      const y = ours[i + shift]
      // (A wrap of the row is a jump of a whole text.)
      if (y === undefined || !Number.isFinite(y) || Math.abs(x - y) > 20) continue
      max = Math.max(max, Math.abs(x - y))
      n++
    }
    if (n > 100 && max < best.max) best = { shift, max }
  }
  return best
}

test("a label's flow keeps Liquid Glass UI's place and speed, frame by frame", async ({ page: p, browserName }) => {
  test.skip(browserName !== 'chromium', 'The reference traces were taken in Chromium.')
  test.skip(!MAC_FONT, "The reference was set in a Mac's system font: other systems set other glyphs and widths.")
  const ours = await flowOf(p, false)
  const best = apart(traces.trace, ours)
  // (Their first step is 1/60 s and ours 16 ms: a tenth of a px at most, 0.07 to 0.10 measured.)
  expect(best.max).toBeLessThan(0.15)
})

test("a label's flow speeds up while the pointer is over its parent, as Liquid Glass UI's does", async ({
  page: p,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'The reference traces were taken in Chromium.')
  test.skip(!MAC_FONT, "The reference was set in a Mac's system font: other systems set other glyphs and widths.")
  const ours = await flowOf(p, true)
  // (The mouse reaches the parent in the middle of one frame in ours and the next in theirs: a few tenths of a px.)
  expect(apart(traces.hover, ours).max).toBeLessThan(0.5)
})

test('a label at speed 0 stands still and is not painted again, and flows once it is given a speed', async ({
  page: p,
}) => {
  await p.addInitScript(() => {
    const w = window as unknown as { painted: number }
    w.painted = 0
    // Kept to be called with the context as `this` below.
    // oxlint-disable-next-line typescript/unbound-method
    const fill = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (this: CanvasRenderingContext2D, ...args) {
      w.painted++
      fill.apply(this, args)
    }
  })
  await open(p, { label: 'New', speed: 0 })
  /** How many texts are painted while the clock runs `ms`. */
  const painted = async (ms: number): Promise<number> => {
    await p.evaluate(() => {
      ;(window as unknown as { painted: number }).painted = 0
    })
    await p.clock.runFor(ms)
    return p.evaluate(() => (window as unknown as { painted: number }).painted)
  }
  expect(await painted(1000)).toBe(0)
  await update(p, { speed: 0.4 })
  expect(await painted(100)).toBeGreaterThan(0)
  await update(p, { speed: 0 })
  expect(await painted(1000)).toBe(0)
})

test('a badge is one glass canvas on the shared renderer: a page of badges makes one WebGL2 context', async ({
  page: p,
}) => {
  await p.addInitScript(() => {
    const w = window as unknown as { contexts: number }
    w.contexts = 0
    for (const proto of [globalThis.OffscreenCanvas?.prototype, HTMLCanvasElement.prototype]) {
      if (proto === undefined) continue
      // Kept to be called with the canvas as `this` below.
      // oxlint-disable-next-line typescript/unbound-method
      const get = proto.getContext as (this: unknown, ...args: unknown[]) => unknown
      Object.defineProperty(proto, 'getContext', {
        configurable: true,
        value(this: unknown, ...args: unknown[]): unknown {
          if (args[0] === 'webgl2') w.contexts++
          return Reflect.apply(get, this, args)
        },
      })
    }
  })
  await serve(
    p,
    `<div style="position:relative">${[0, 1, 2].map((i) => `<span id="b${i}" data-glass-badge style="margin:20px"></span>`).join('')}</div>
<script type="module">
  import { createBadge } from '/core.mjs'
  createBadge(document.querySelector('#b0'), { label: 'New' })
  createBadge(document.querySelector('#b1'), { count: 5 })
  createBadge(document.querySelector('#b2'), {})
</script>`,
  )
  await p.waitForFunction(() => document.querySelectorAll('[data-glass-badge][data-glass-tier="webgl2"]').length === 3)
  expect(await p.evaluate(() => (window as unknown as { contexts: number }).contexts)).toBe(1)
  expect(await p.locator('[data-glass-canvas]').count()).toBe(3)
})

/** Calls the page's badge's `update`. */
async function update(p: Page, options: Options): Promise<void> {
  await p.evaluate((o) => {
    ;(window as unknown as { badge: { update(o: unknown): void } }).badge.update(o)
  }, options)
}

const text = (p: Page): Promise<string | null> => p.locator('#badge > [data-glass-badge-text]').textContent()

test.describe('a badge as an element', () => {
  test('shows a count whole, and "99+" over the most', async ({ page: p }) => {
    await serve(p, page({ count: 120 }))
    expect(await text(p)).toBe('99+')
    await update(p, { count: 7 })
    expect(await text(p)).toBe('7')
    await update(p, { max: 5, count: 6 })
    expect(await text(p)).toBe('5+')
  })

  test('is hidden at zero where asked, with no glass, and comes back with a count', async ({ page: p }) => {
    await serve(p, page({ count: 0, hideZero: true }))
    await expect(p.locator('#badge')).toBeHidden()
    expect(await p.locator('#badge').getAttribute('data-glass-tier')).toBeNull()
    expect(await p.locator('[data-glass-canvas]').count()).toBe(0)
    await update(p, { count: 3 })
    await expect(p.locator('#badge')).toBeVisible()
    await p.waitForFunction(() => document.querySelector<HTMLElement>('#badge')?.dataset['glassTier'] === 'webgl2')
    expect(await text(p)).toBe('3')
  })

  test('is a live region where it announces, an image where it is named, hidden where it is a dot alone', async ({
    page: p,
  }) => {
    const roles = async (options: Options): Promise<(string | null)[]> => {
      await serve(p, page(options))
      return p.evaluate(() => {
        const el = document.querySelector('#badge')
        return ['role', 'aria-label', 'aria-hidden'].map((name) => el?.getAttribute(name) ?? null)
      })
    }
    expect(await roles({ count: 3, announce: true })).toEqual(['status', null, null])
    expect(await roles({ count: 3, ariaLabel: '3 unread messages' })).toEqual(['img', '3 unread messages', null])
    expect(await roles({ count: 3, announce: true, ariaLabel: '3 unread messages' })).toEqual([
      'status',
      '3 unread messages',
      null,
    ])
    expect(await roles({ label: 'New' })).toEqual([null, null, null])
    expect(await roles({})).toEqual([null, null, 'true'])
    expect(await roles({ ariaLabel: 'Online' })).toEqual(['img', 'Online', null])
  })

  test('keeps its text for assistive technology, and shows it as text to everyone without the glass', async ({
    page: p,
  }) => {
    await serve(p, page({ label: 'New', tier: 'css' }))
    expect(await text(p)).toBe('New')
    await p.waitForFunction(() => document.querySelector<HTMLElement>('#badge')?.dataset['glassTier'] === 'css')
    // The CSS badge: a blue pill, the label's marquee visible.
    const look = await p.evaluate(() => {
      const el = document.querySelector('#badge')
      const flow = el?.querySelector('[data-glass-badge-flow]')
      return {
        fill: el ? getComputedStyle(el).backgroundColor : '',
        flow: flow ? getComputedStyle(flow).visibility : '',
        units: el?.querySelectorAll('[data-glass-badge-unit]').length,
      }
    })
    expect(look).toEqual({ fill: 'rgb(50, 145, 255)', flow: 'visible', units: 4 })
  })

  test('is a usable CSS badge where WebGL2 is not there at all', async ({ page: p }) => {
    await p.addInitScript(() => {
      Reflect.deleteProperty(window, 'OffscreenCanvas')
      // oxlint-disable-next-line typescript/unbound-method
      const get = HTMLCanvasElement.prototype.getContext
      Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
        value(this: HTMLCanvasElement, kind: string, ...rest: unknown[]): unknown {
          return kind === 'webgl2' ? null : Reflect.apply(get, this, [kind, ...rest])
        },
      })
    })
    await serve(p, page({ label: 'New' }))
    await expect(p.locator('#badge')).toHaveAttribute('data-glass-tier', 'css')
    const box = await p.locator('#badge').boundingBox()
    expect(box).toMatchObject({ width: 64, height: 22 })
    const flow = await p.evaluate(() => {
      const f = document.querySelector('#badge [data-glass-badge-flow]')
      return f ? getComputedStyle(f).visibility : ''
    })
    expect(flow).toBe('visible')
    // Blue pixels where the glass would be.
    const shot = await p.screenshot({ clip: { x: 82, y: 162, width: 4, height: 4 } })
    expect(shot.length).toBeGreaterThan(0)
    expect(
      await p.evaluate(() => getComputedStyle(document.querySelector('#badge') as HTMLElement).backgroundColor),
    ).toBe('rgb(50, 145, 255)')
  })

  test('shows a still, centred text under reduced motion, as theirs does', async ({ page: p }) => {
    await p.emulateMedia({ reducedMotion: 'reduce' })
    await serve(p, page({ label: 'New', tier: 'css' }))
    const look = await p.evaluate(() => {
      const flow = document.querySelector('#badge [data-glass-badge-flow]')
      const still = document.querySelector('#badge [data-glass-badge-still]')
      return [flow && getComputedStyle(flow).display, still && getComputedStyle(still).display]
    })
    expect(look).toEqual(['none', 'block'])
  })

  test('leaves a role a framework took off to the framework, and does not put back what it had rendered', async ({
    page: p,
  }) => {
    await serve(
      p,
      `<span id="badge" role="status"></span>
<script type="module">
  import { createBadge } from '/core.mjs'
  window.badge = createBadge(document.getElementById('badge'), { count: 3, announce: true })
</script>`,
    )
    expect(await p.locator('#badge').getAttribute('role')).toBe('status')
    // A framework's re-render takes the attribute off, and the badge is told of the change.
    await p.evaluate(() => {
      document.querySelector('#badge')?.removeAttribute('role')
    })
    await update(p, { announce: false })
    expect(await p.locator('#badge').getAttribute('role')).toBeNull()
  })

  test('is taken off as it was found: its glass, its parts and its attributes', async ({ page: p }) => {
    await serve(p, page({ count: 3, announce: true, ariaLabel: 'three' }, '', ''))
    await p.waitForFunction(() => document.querySelector<HTMLElement>('#badge')?.dataset['glassTier'] === 'webgl2')
    const before = await p.evaluate(() => {
      const el = document.querySelector('#badge') as HTMLElement
      const clone = el.cloneNode(false) as HTMLElement
      return clone.outerHTML
    })
    expect(before).toContain('role="status"')
    const after = await p.evaluate(() => {
      const w = window as unknown as { badge: { destroy(): void } }
      w.badge.destroy()
      w.badge.destroy()
      return (document.querySelector('#badge') as HTMLElement).outerHTML
    })
    expect(after).toBe('<span id="badge" data-glass-badge="" style="position:absolute;left:80px;top:160px"></span>')
  })
})
