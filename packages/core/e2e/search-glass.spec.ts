import { readFileSync } from 'node:fs'

import { expect, test, type Page } from '@playwright/test'

// Our field glass against Liquid Glass UI's own GlassSearch, drawn over the same scene (see reference/README.md): their
// pictures are of the glass alone (the field's own content hidden), recorded by tools/reference/search.mjs.
const ORIGIN = 'https://liquidglass.test'
const LIGHT = '#ffffff'
const DARK = '#1c1c1e'

/** The scene and a 320 x 48 field of glass at (40, 120) with three layers' droplets, with no content: only the glass draws. */
const page = (background: string): string => `<!doctype html><html style="background:${background}"><head>
<link rel="stylesheet" href="/glass.css"></head><body style="margin:0;background:${background}">
<canvas id="scene" width="400" height="400" style="position:absolute;left:0;top:0;width:400px;height:400px"></canvas>
<div data-glass-search style="position:absolute;left:40px;top:120px">
  <div id="glass" data-glass data-glass-field>
    <button type="button" data-glass-drop style="inset-inline-end:112px"></button>
    <button type="button" data-glass-drop style="inset-inline-end:56px"></button>
    <button type="button" data-glass-drop style="inset-inline-end:0"></button>
  </div>
</div>
<script type="module">
  import { createGlass, SEARCH_OPTICS } from '/core.mjs'
  // The scene has a pixel for each of the screen's, as the page it stands for has.
  const scene = document.getElementById('scene')
  const dpr = window.devicePixelRatio
  scene.width = 400 * dpr
  scene.height = 400 * dpr
  const ctx = scene.getContext('2d')
  ctx.scale(dpr, dpr)
  for (const [x, y, c] of [[0, 0, '#ff0000'], [200, 0, '#00ff00'], [0, 200, '#0000ff'], [200, 200, '#ffff00']]) {
    ctx.fillStyle = c
    ctx.fillRect(x, y, 200, 200)
  }
  createGlass(document.getElementById('glass'), {
    kind: 'field',
    backdrop: document.getElementById('scene'),
    optics: SEARCH_OPTICS,
    tint: 0.74,
    blur: 3.5,
    restHeight: 48,
  })
</script></body></html>`

/** How far our picture is from the reference over a box of it (left, top, right, bottom): the field and the room around it. */
async function difference(
  p: Page,
  reference: string,
  box: readonly [number, number, number, number],
  dpr: number,
): Promise<{ max: number; mean: number }> {
  const shot = await p.screenshot({ clip: { x: 0, y: 0, width: 400, height: 400 } })
  const expected = readFileSync(new URL(`reference/${reference}`, import.meta.url))
  return p.evaluate(
    async ([a, b, [left, top, right, bottom]]) => {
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
      let max = 0
      let sum = 0
      let count = 0
      for (let row = top; row < bottom; row++) {
        for (let column = left; column < right; column++) {
          for (let channel = 0; channel < 3; channel++) {
            const i = (row * ours.width + column) * 4 + channel
            const d = Math.abs((ours.data[i] ?? 0) - (theirs.data[i] ?? 0))
            max = Math.max(max, d)
            sum += d
            count++
          }
        }
      }
      return { max, mean: sum / count }
    },
    [[...shot], [...expected], [box[0] * dpr, box[1] * dpr, box[2] * dpr, box[3] * dpr]] as const,
  )
}

/** Serves the scene with the field, built from packages/core/dist, and opens it on a stopped clock once the glass has drawn. */
async function stopped(p: Page, html: string): Promise<void> {
  await p.clock.install()
  await p.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await p.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await p.route(`${ORIGIN}/`, (route) => route.fulfill({ contentType: 'text/html', body: html }))
  await p.goto(`${ORIGIN}/`)
  await p.waitForFunction(() => document.querySelector<HTMLElement>('#glass')?.dataset['glassTier'] === 'webgl2')
  await p.clock.pauseAt((await p.evaluate(() => Date.now())) + 1000)
  await p.clock.runFor(500)
}

// The field's glass and its room: 60 px beside it, 20 above, 80 below, cut to the picture.
const FIELD = [0, 100, 400, 250] as const

for (const dpr of [1, 2] as const) {
  for (const [theme, background] of [
    ['light', LIGHT],
    ['dark', DARK],
  ] as const) {
    for (const state of ['rest', 'apart', 'press'] as const) {
      const name = `search-${state}-${theme}${dpr === 2 ? '@2x' : ''}.png`
      test.describe(`dpr ${dpr}`, () => {
        test.use({ deviceScaleFactor: dpr })
        test(`field glass looks as Liquid Glass UI's does: ${name}`, async ({ page: p, browserName }) => {
          test.skip(browserName !== 'chromium', 'The reference pictures were taken in Chromium.')
          // Every frame on the way to their picture is drawn (64 for apart, 38 for press), in software on CI. At dpr 2
          // that took 13 to 17 s (apart) and 8 to 10 s (press) on PR runs, and about 2.5 times as long on merge-queue
          // runners (31 s and 23 s: other animated pictures there took 3 times as long too). The frames are theirs to set.
          if (dpr === 2 && state !== 'rest') test.setTimeout(90_000)
          await stopped(p, page(background))
          if (state === 'apart') {
            await p.evaluate(() => {
              ;(document.querySelector('#glass') as HTMLElement).dataset['glassApart'] = ''
            })
            // Theirs drew 64 frames after it and its recording of them ends there, mid-motion: the picture is the 64th (the first after 1/60 s, then 16 ms each).
            await p.clock.runFor(1008)
          }
          if (state === 'press') {
            await p.mouse.move(100, 144)
            await p.mouse.down()
            await p.clock.runFor(600)
          }
          const { max, mean } = await difference(p, name, FIELD, dpr)
          console.log(`${name}: mean ${mean.toFixed(3)}, max ${max}`)
          expect(mean).toBeLessThan(0.2)
          expect(max).toBeLessThanOrEqual(8)
        })
      })
    }
  }
}
