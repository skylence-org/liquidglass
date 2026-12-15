import { readFileSync } from 'node:fs'

import { expect, test, type Page } from '@playwright/test'

// Our webgl2 glass against Liquid Glass UI's own, drawn over the same scene (see reference/README.md).
const ORIGIN = 'https://liquidglass.test'

const page = (
  background: string,
  x: number,
  y: number,
): string => `<!doctype html><html style="background:${background}"><head>
<link rel="stylesheet" href="/glass.css"></head><body style="margin:0;background:${background}">
<canvas id="scene" width="400" height="400" style="position:absolute;left:0;top:0;width:400px;height:400px"></canvas>
<div id="glass" data-glass style="position:absolute;left:${x}px;top:${y}px;width:240px;height:80px;border-radius:9999px"></div>
<script type="module">
  import { createGlass } from '/core.mjs'
  const ctx = document.getElementById('scene').getContext('2d')
  for (const [x, y, c] of [[0, 0, '#ff0000'], [200, 0, '#00ff00'], [0, 200, '#0000ff'], [200, 200, '#ffff00']]) {
    ctx.fillStyle = c
    ctx.fillRect(x, y, 200, 200)
  }
  createGlass(document.getElementById('glass'), { backdrop: document.getElementById('scene') })
</script></body></html>`

async function difference(p: Page, reference: string): Promise<{ max: number; mean: number }> {
  await p.waitForFunction(() => document.querySelector<HTMLElement>('#glass')?.dataset['glassTier'] === 'webgl2')
  const shot = await p.screenshot({ clip: { x: 0, y: 0, width: 420, height: 420 } })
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
      const [x, y] = await Promise.all([load(a), load(b)])
      let max = 0
      let sum = 0
      for (let i = 0; i < x.data.length; i++) {
        if (i % 4 === 3) continue
        const d = Math.abs((x.data[i] ?? 0) - (y.data[i] ?? 0))
        max = Math.max(max, d)
        sum += d
      }
      return { max, mean: sum / ((x.data.length / 4) * 3) }
    },
    [[...shot], [...expected]] as const,
  )
}

for (const [name, background, x, y] of [
  ['button-light.png', '#ffffff', 80, 160],
  ['button-dark.png', '#1c1c1e', 120, 330],
] as const) {
  test(`button glass looks as Liquid Glass UI's does: ${name}`, async ({ page: p, browserName }) => {
    test.skip(browserName !== 'chromium', 'The reference pictures were taken in Chromium.')
    await p.setViewportSize({ width: 800, height: 600 })
    await p.route(`${ORIGIN}/glass.css`, (route) =>
      route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
    )
    await p.route(`${ORIGIN}/core.mjs`, (route) =>
      route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
    )
    await p.route(`${ORIGIN}/`, (route) => route.fulfill({ contentType: 'text/html', body: page(background, x, y) }))
    await p.goto(`${ORIGIN}/`)
    const { max, mean } = await difference(p, name)
    // Identical on the machine they were taken on; GPUs round a little differently.
    expect(mean).toBeLessThan(0.5)
    expect(max).toBeLessThanOrEqual(8)
  })
}
