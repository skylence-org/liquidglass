import { expect, test, type Page } from '@playwright/test'

// createDateReel from packages/core/dist, on a plain page: what the picker does without a framework and
// without WebGL2 (it never uses it: Liquid Glass UI's GlassDateReel has no shader, its band is a flat
// fill, so there are no pictures here), under reduced motion, and the motion itself on a stopped clock:
// the drum's drag at 42 px a row, and a settle frame by frame against the spring they measured
// (omega 17.5, zeta 1.04: a reel stepped by a key). Nothing here draws on a canvas.
const ORIGIN = 'https://liquidglass.test'

type Page2 = Page & { _unused?: never }

/** Serves a picker of #reel with `options`, glass.css and the core. */
async function serve(
  p: Page2,
  options = "{ value: '2026-12-10T09:00', locale: 'en-US', hourCycle: 24, intro: false }",
): Promise<void> {
  await p.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await p.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await p.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html lang="en"><head><link rel="stylesheet" href="/glass.css"></head><body style="margin:0;font:16px system-ui">
<div id="reel" aria-label="Send at" style="margin:40px"></div>
<script type="module">
  import { createDateReel } from '/core.mjs'
  window.said = []
  window.createDateReel = createDateReel
  window.reel = createDateReel(document.querySelector('#reel'), { ...${options}, onValueChange: (v) => window.said.push(v) })
  window.ready = true
</script></body></html>`,
    }),
  )
  await p.goto(`${ORIGIN}/`)
  await p.waitForFunction(() => (window as unknown as { ready?: boolean }).ready === true)
}

const said = (p: Page2): Promise<string[]> => p.evaluate(() => (window as unknown as { said: string[] }).said)

/** The label of the row of a reel's drum that is nearest the band, and how far from it (rows, from its y). */
const nearest = (type: string): { text: string; y: number } => {
  const rows = [
    ...document.querySelectorAll<HTMLElement>(`[data-glass-date-reel-reel="${type}"] [data-glass-date-reel-lens] > *`),
  ]
  // Runs in the page, so it cannot be a function of this module.
  // oxlint-disable-next-line unicorn/consistent-function-scoping
  const y = (el: HTMLElement): number => Number(/translate3d\(0px, (-?[\d.]+)px/u.exec(el.style.transform)?.[1] ?? 1e9)
  const best = rows.toSorted((a, b) => Math.abs(y(a)) - Math.abs(y(b)))[0]
  return { text: best?.textContent ?? '', y: best === undefined ? 1e9 : y(best) }
}

/** The spring: how many rows from the target a reel is t seconds after a key sent it three rows, (3 + 52.5 t) e^(-17.5 t). */
const expected = (t: number): number => (3 + 52.5 * t) * Math.exp(-17.5 * t)

/** Where the lens row of `text` is, in px from the band (null if no row shows it). */
const rowY = (a: { type: string; text: string }): number | null => {
  const rows = [
    ...document.querySelectorAll<HTMLElement>(
      `[data-glass-date-reel-reel="${a.type}"] [data-glass-date-reel-lens] > *`,
    ),
  ]
  const row = rows.find((el) => el.textContent === a.text && el.style.opacity === '1')
  const m = row === undefined ? null : /translate3d\(0px, (-?[\d.]+)px/u.exec(row.style.transform)
  return m === null ? null : Number(m[1])
}

test('no WebGL2 at all: the reels are there, the band is a flat fill, the keys work, and nothing is a canvas', async ({
  page: p,
}) => {
  await p.addInitScript(() => {
    Reflect.deleteProperty(window, 'OffscreenCanvas')
    const proto = HTMLCanvasElement.prototype
    // oxlint-disable-next-line typescript/unbound-method
    const getContext = proto.getContext
    Object.defineProperty(proto, 'getContext', {
      value(this: HTMLCanvasElement, kind: string, ...rest: unknown[]): unknown {
        return kind === 'webgl2' ? null : Reflect.apply(getContext, this, [kind, ...rest])
      },
    })
  })
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await serve(p)
  await expect(p.locator('canvas')).toHaveCount(0)
  await expect(p.getByRole('group', { name: 'Send at' })).toBeVisible()
  await expect(p.getByRole('spinbutton')).toHaveCount(5)
  // The band: one flat fill across the reels, 36 px high, behind the entry each holds.
  const band = await p.locator('[data-glass-date-reel-band]').evaluate((el) => {
    const css = getComputedStyle(el)
    return { height: css.height, fill: css.backgroundColor, ring: css.boxShadow, filter: css.backdropFilter }
  })
  expect(band.height).toBe('36px')
  expect(band.fill).toMatch(/^rgba\(0, 0, 0, 0\.05\)$|^rgba\(255, 255, 255, 0\.1\)$/u)
  expect(band.filter).toBe('none')
  // Tab walks the reels; the keys step them; Home and End go to the ends.
  await p.keyboard.press('Tab')
  await expect(p.getByRole('spinbutton', { name: 'Month' })).toBeFocused()
  await p.keyboard.press('ArrowUp')
  await p.keyboard.press('Tab')
  await p.keyboard.press('ArrowDown')
  await p.keyboard.press('Tab')
  await p.keyboard.press('End')
  expect(await said(p)).toEqual([
    '2026-01-10T09:00',
    '2026-01-09T09:00',
    `${new Date().getFullYear() + 20}-01-09T09:00`,
  ])
  // Reduced motion: the reels are where they land at once.
  await expect.poll(() => p.evaluate(nearest, 'month')).toEqual({ text: 'Jan', y: 0 })
  await expect(p.getByRole('spinbutton', { name: 'Month' })).toHaveAttribute('aria-valuetext', 'Jan')
})

test('a drag turns a reel one row for each 42 px, and lets go on the nearest entry', async ({ page: p }) => {
  await p.clock.install()
  await serve(p)
  await p.clock.pauseAt(await p.evaluate(() => Date.now() + 1000))
  const box = await p.locator('[data-glass-date-reel-reel="day"]').boundingBox()
  if (box === null) throw new Error('no day reel')
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await p.mouse.move(x, y)
  await p.mouse.down()
  await p.mouse.move(x, y - 21)
  // Half a row up: the next day is half a row from the band, on the drum's circle (120.96 px radius).
  const half = await p.evaluate(rowY, { type: 'day', text: '11' })
  expect(half).toBeCloseTo(120.96 * Math.sin(0.5 * ((20 * Math.PI) / 180)), 1)
  await p.mouse.move(x, y - 42)
  expect(await p.evaluate(nearest, 'day')).toEqual({ text: '11', y: 0 })
  // Held between two entries and let go at rest (the clock is stopped, so the finger has no speed): it lands on the nearest.
  await p.mouse.move(x, y - 42 - 14)
  await p.mouse.up()
  expect(await said(p)).toEqual([])
  for (let i = 0; i < 60; i++) {
    // The clock moves a frame, then the reel is read: each frame depends on the one before.
    // oxlint-disable-next-line eslint/no-await-in-loop
    await p.clock.runFor(16)
  }
  expect(await said(p)).toEqual(['2026-12-11T09:00'])
  expect(await p.evaluate(nearest, 'day')).toEqual({ text: '11', y: 0 })
})

test('a key settles a reel on the spring they measured: omega 17.5, zeta 1.04, over about 0.47 s', async ({
  page: p,
}) => {
  await p.clock.install()
  await serve(p)
  await p.clock.pauseAt(await p.evaluate(() => Date.now() + 1000))
  await p.locator('[data-glass-date-reel-reel="month"] input').focus()
  // Page Up: three months on, Dec to Mar. The value is there at once; the reel gets there on its spring.
  await p.keyboard.press('PageUp')
  expect(await said(p)).toEqual(['2026-03-10T09:00'])
  const off: number[] = []
  for (let i = 0; i < 40; i++) {
    // The clock moves a frame, then the reel is read: each frame depends on the one before.
    // oxlint-disable-next-line eslint/no-await-in-loop
    await p.clock.runFor(16)
    // oxlint-disable-next-line eslint/no-await-in-loop
    const y = await p.evaluate(rowY, { type: 'month', text: 'Mar' })
    // How many rows 'Mar' is from the band: the row's height up the drum, as the angle of the circle.
    off.push(y === null ? 0 : Math.asin(y / 120.96) / ((20 * Math.PI) / 180))
  }
  const first = off.findIndex((v) => v === 0)
  expect(first).toBeGreaterThan(24)
  expect(first).toBeLessThan(36)
  // The first frame is cut short by where the press fell between two frames, so the trace is held to the curve
  // started up to one frame early (the best of 17 starts, 1 ms apart): off by no more than 0.03 rows (a row is 36 px).
  const worst = (lag: number): number =>
    Math.max(...off.slice(0, 20).map((v, i) => Math.abs(v - expected((i + 1) * 0.016 - lag))))
  expect(Math.min(...Array.from({ length: 17 }, (_, ms) => worst(ms / 1000)))).toBeLessThan(0.03)
  expect(off.every((v, i) => i === 0 || v <= (off[i - 1] ?? 0) + 1e-9)).toBe(true)
  expect(await p.evaluate(nearest, 'month')).toEqual({ text: 'Mar', y: 0 })
})

test('destroy puts back what the element held', async ({ page: p }) => {
  await serve(p)
  const seen = await p.evaluate(() => {
    const { createDateReel } = window as unknown as {
      createDateReel: (element: HTMLElement, options: object) => { destroy(): void }
    }
    const host = document.createElement('div')
    host.innerHTML = '<input type="datetime-local" name="when">'
    document.body.append(host)
    const reel = createDateReel(host, { intro: false })
    const replaced = host.querySelector('input[type="datetime-local"]') === null
    reel.destroy()
    return { replaced, after: host.innerHTML }
  })
  expect(seen).toEqual({ replaced: true, after: '<input type="datetime-local" name="when">' })
})
