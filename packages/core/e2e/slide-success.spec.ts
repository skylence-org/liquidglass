import { expect, test, type Page } from '@playwright/test'

// A bare track's success takes the colour the page gives it, and takes the other one when the theme changes: in
// Liquid Glass UI's alarm demo (`fillClassName`) a dark pill on a light page and a white pill on a dark one. Here the
// colours are the page's own custom properties, which `color` and `ink` may name.
const ORIGIN = 'https://liquidglass.test'
test.describe.configure({ timeout: (process.env['CI'] ?? '') === '' ? 30_000 : 120_000 })

type Probe = Window & { slideUnderTest: { tier: string; state: string } }

/** The thumb's centre. */
const thumbOf = (p: Page): Promise<{ x: number; y: number }> =>
  p.evaluate(() => {
    const r = document.querySelector<HTMLElement>('[data-glass-slide="thumb"]')?.getBoundingClientRect()
    return { x: (r?.left ?? 0) + (r?.width ?? 0) / 2, y: (r?.top ?? 0) + (r?.height ?? 0) / 2 }
  })

/** Steps the page's stopped clock by `count` frames of 32 ms. */
async function frames(p: Page, count: number): Promise<void> {
  for (let i = 0; i < count; i++) {
    // One frame after the other, in order.
    // oxlint-disable-next-line no-await-in-loop
    await p.clock.fastForward(32)
  }
}

/** The colour of the pixel at `x`, `y` of the page. */
async function pixel(p: Page, x: number, y: number): Promise<number[]> {
  const shot = await p.screenshot({ clip: { x, y, width: 1, height: 1 } })
  return p.evaluate(
    async (bytes) => {
      const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
      const canvas = new OffscreenCanvas(1, 1)
      const ctx = canvas.getContext('2d')
      ctx?.drawImage(image, 0, 0)
      return [...(ctx?.getImageData(0, 0, 1, 1).data ?? [])].slice(0, 3)
    },
    [...shot],
  )
}

test("the success takes the colour of the page's custom property, and follows the theme", async ({ page: p }) => {
  await p.clock.install()
  await p.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await p.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await p.route(`${ORIGIN}/dom-snapshot-*.mjs`, (route) =>
    route.fulfill({
      path: `packages/core/dist/${new URL(route.request().url()).pathname.slice(1)}`,
      contentType: 'text/javascript',
    }),
  )
  await p.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><head><link rel="stylesheet" href="/glass.css">
<style>:root{--stop:#171717;--stop-ink:#fff} .dark{--stop:#fff;--stop-ink:#171717} body{margin:0;background:#fff} .dark body{background:#000}</style></head><body>
<div id="s" style="position:absolute;left:40px;top:40px;width:320px">Slide to stop</div>
<script type="module">
  import { createSlideToConfirm } from '/core.mjs'
  window.slideUnderTest = createSlideToConfirm(document.getElementById('s'), {
    size: 'xl', fill: false, color: 'var(--stop)', ink: 'var(--stop-ink)', shimmer: false, hint: false, successLabel: 'Stopped',
    onConfirm: () => {},
  })
</script></body></html>`,
    }),
  )
  await p.goto(`${ORIGIN}/`)
  await p.waitForFunction(() => (window as unknown as Probe).slideUnderTest.tier === 'webgl2')
  await p.clock.pauseAt((await p.evaluate(() => Date.now())) + 1000)
  await p.clock.runFor(500)
  const thumb = await thumbOf(p)
  await p.mouse.move(thumb.x, thumb.y)
  await p.mouse.down()
  await p.mouse.move(thumb.x + 150, thumb.y, { steps: 6 })
  await p.mouse.move(thumb.x + 400, thumb.y, { steps: 6 })
  await p.mouse.up()
  // (Frames of 32 ms, the longest step the thumb's motion takes: a big canvas is drawn on each, and a slow CI machine took
  // over two minutes for 200 of 16 ms. The colour is there after some 50.)
  await frames(p, 60)
  expect(await p.evaluate(() => (window as unknown as Probe).slideUnderTest.state)).toBe('success')
  // The thumb has flown to the end and is the success colour: a pixel in its lower half, clear of the check.
  const end = await thumbOf(p)
  const light = await pixel(p, Math.round(end.x), Math.round(end.y + 30))
  await p.evaluate(() => {
    document.documentElement.classList.add('dark')
  })
  await frames(p, 6)
  const dark = await pixel(p, Math.round(end.x), Math.round(end.y + 30))
  expect(light.every((c) => c < 60)).toBe(true)
  expect(dark.every((c) => c > 200)).toBe(true)
})
