import { expect, test, type Page } from '@playwright/test'

// createSlideToConfirm's `mirror` option, after Liquid Glass UI's GlassSlideToConfirm: the held thumb's rim mirrors
// the page around the track (a colourful neighbour lights the rim that faces it). Without it nothing is mirrored.
const ORIGIN = 'https://liquidglass.test'
const WIDTH = 320
test.describe.configure({ timeout: (process.env['CI'] ?? '') === '' ? 30_000 : 120_000 })

type Window2 = Window & { slideUnderTest: { tier: string } }

/** How much redder than blue a mean colour is. */
const lift = (m: number[]): number => (m[0] ?? 0) - (m[2] ?? 0)

/** The thumb's centre. */
const thumbOf = (p: Page): Promise<{ x: number; y: number }> =>
  p.evaluate(() => {
    const r = document.querySelector<HTMLElement>('[data-glass-slide="thumb"]')?.getBoundingClientRect()
    return { x: (r?.left ?? 0) + (r?.width ?? 0) / 2, y: (r?.top ?? 0) + (r?.height ?? 0) / 2 }
  })

/** A slide under an orange block (the alarm's Snooze), on a white page; held, on a stopped clock. Returns the picture of the thumb's top half. */
async function held(p: Page, mirror: boolean): Promise<number[]> {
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
      body: `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"></head><body style="margin:0;background:#fff">
<div style="position:absolute;left:40px;top:40px;width:${WIDTH}px;height:72px;border-radius:36px;background:#f97316"></div>
<div id="s" style="position:absolute;left:40px;top:122px;width:${WIDTH}px">Slide to send $240</div>
<script type="module">
  import { createSlideToConfirm } from '/core.mjs'
  window.slideUnderTest = createSlideToConfirm(document.getElementById('s'), {
    size: 'xl', fill: false, mirror: ${String(mirror)}, shimmer: false, hint: false, onConfirm: () => {},
  })
</script></body></html>`,
    }),
  )
  await p.goto(`${ORIGIN}/`)
  // The end state: the glass has drawn (the css disc is out).
  await p.waitForFunction(() => (window as unknown as Window2).slideUnderTest.tier === 'webgl2')
  await p.clock.pauseAt((await p.evaluate(() => Date.now())) + 1000)
  await p.clock.runFor(500)
  const thumb = await thumbOf(p)
  await p.mouse.move(thumb.x, thumb.y)
  await p.mouse.down()
  for (let i = 0; i < 40; i++) {
    // One frame after the other, in order.
    // oxlint-disable-next-line no-await-in-loop
    await p.clock.runFor(16)
  }
  const shot = await p.screenshot({ clip: { x: thumb.x - 44, y: thumb.y - 44, width: 88, height: 44 } })
  return p.evaluate(
    async (bytes) => {
      const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
      const canvas = new OffscreenCanvas(image.width, image.height)
      const ctx = canvas.getContext('2d')
      ctx?.drawImage(image, 0, 0)
      const data = ctx?.getImageData(0, 0, image.width, image.height).data ?? new Uint8ClampedArray(4)
      const mean = [0, 0, 0]
      for (let i = 0; i < data.length; i += 4)
        for (let c = 0; c < 3; c++) mean[c] = (mean[c] ?? 0) + (data[i + c] ?? 0) / (data.length / 4)
      return mean
    },
    [...shot],
  )
}

test('the held thumb mirrors the orange block above the track with mirror, and nothing without it', async ({
  browser,
}) => {
  // (Each in a context of its own: a context has one clock, and the first is stopped.)
  const plain = await held(await (await browser.newContext()).newPage(), false)
  // LIB_SLIDE_RED: the same page twice without the option, to see the test fail.
  const mirrored = await held(await (await browser.newContext()).newPage(), process.env['LIB_SLIDE_RED'] === undefined)
  // The rim that faces the orange block is lit by it: more red than blue in the top half of the thumb.
  expect(lift(mirrored) - lift(plain)).toBeGreaterThan(1)
})
