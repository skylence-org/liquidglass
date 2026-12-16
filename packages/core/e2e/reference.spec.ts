import { readFileSync } from 'node:fs'

import { expect, test, type Page } from '@playwright/test'

// Our webgl2 glass against Liquid Glass UI's own, drawn over the same scene (see reference/README.md).
const ORIGIN = 'https://liquidglass.test'

/** The scene and a 240 × 80 pill of glass at (x, y). `tinted`: its background colour, tinted glass with no backdrop. */
const page = (
  background: string,
  x: number,
  y: number,
  interactive = false,
  { tinted, pull = false }: { tinted?: string; pull?: boolean } = {},
): string => `<!doctype html><html style="background:${background}"><head>
<link rel="stylesheet" href="/glass.css"></head><body style="margin:0;background:${background}">
<canvas id="scene" width="400" height="400" style="position:absolute;left:0;top:0;width:400px;height:400px"></canvas>
<div id="glass" data-glass style="position:absolute;left:${x}px;top:${y}px;width:240px;height:80px;border-radius:9999px${tinted === undefined ? '' : `;background:${tinted}`}"></div>
<script type="module">
  import { createGlass } from '/core.mjs'
  const ctx = document.getElementById('scene').getContext('2d')
  for (const [x, y, c] of [[0, 0, '#ff0000'], [200, 0, '#00ff00'], [0, 200, '#0000ff'], [200, 200, '#ffff00']]) {
    ctx.fillStyle = c
    ctx.fillRect(x, y, 200, 200)
  }
  createGlass(document.getElementById('glass'), {
    ${tinted === undefined ? "backdrop: document.getElementById('scene')" : "material: 'tinted'"},
    interactive: ${interactive},
    pull: ${pull},
  })
</script></body></html>`

/** How far our picture is from the reference over a box of it (left, top, right, bottom): the glass and the room around it. */
async function difference(
  p: Page,
  reference: string,
  box: readonly [number, number, number, number],
  dpr = 1,
): Promise<{ max: number; mean: number }> {
  await p.waitForFunction(() => document.querySelector<HTMLElement>('#glass')?.dataset['glassTier'] === 'webgl2')
  const shot = await p.screenshot({ clip: { x: 0, y: 0, width: 420, height: 420 } })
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

/** Serves the scene with the glass, built from packages/core/dist, and opens it. */
async function open(p: Page, html: string): Promise<void> {
  await p.setViewportSize({ width: 800, height: 600 })
  await p.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await p.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await p.route(`${ORIGIN}/`, (route) => route.fulfill({ contentType: 'text/html', body: html }))
  await p.goto(`${ORIGIN}/`)
}

for (const [name, background, x, y, tinted] of [
  ['button-light.png', '#ffffff', 80, 160, undefined],
  ['button-dark.png', '#1c1c1e', 120, 330, undefined],
  ['tinted-light.png', '#ffffff', 80, 160, '#3b82f6'],
  ['tinted-dark.png', '#1c1c1e', 120, 330, '#3b82f6'],
] as const) {
  test(`button glass looks as Liquid Glass UI's does: ${name}`, async ({ page: p, browserName }) => {
    test.skip(browserName !== 'chromium', 'The reference pictures were taken in Chromium.')
    await open(p, page(background, x, y, false, tinted === undefined ? {} : { tinted }))
    // 240 × 80 glass: 8 px beside it, 10 above and 68 below (its shadow), cut to the picture.
    const { max, mean } = await difference(p, name, [x - 8, y - 10, Math.min(x + 248, 420), Math.min(y + 148, 420)])
    console.log(`${name}: mean ${mean.toFixed(3)}, max ${max}`)
    // Identical where they were taken (0 and 0.004), and 0 and 0.066 on CI's software GL. The values
    // the shader gets are look.test.ts's to check: this is for where the canvas and its pictures lie.
    expect(mean).toBeLessThan(0.2)
    expect(max).toBeLessThanOrEqual(8)
  })
}

/** Opens the page on a stopped clock, once the glass has drawn: from there it moves only by `runFor`. */
async function stopped(p: Page, html: string): Promise<void> {
  await p.clock.install()
  await open(p, html)
  await p.waitForFunction(() => document.querySelector<HTMLElement>('#glass')?.dataset['glassTier'] === 'webgl2')
  await p.clock.pauseAt((await p.evaluate(() => Date.now())) + 1000)
}

for (const [name, background, tinted] of [
  ['button-pressed.png', '#ffffff', undefined],
  ['tinted-pressed.png', '#ffffff', '#3b82f6'],
  ['tinted-pressed-dark.png', '#1c1c1e', '#3b82f6'],
] as const) {
  test(`pressed button glass looks as Liquid Glass UI's does: ${name}`, async ({ page: p, browserName }) => {
    test.skip(browserName !== 'chromium', 'The reference picture was taken in Chromium.')
    // Off the squares' edges, so that the picture behind the glass, scaled with it about its centre,
    // shows where it is drawn. Hovered, then held down 40 px right of its centre and 10 above it.
    // The page's clock is stepped, not waited on: on a slow software GPU fewer frames fit in a second
    // of wall time, and the springs had not settled when the picture was taken.
    await stopped(p, page(background, 40, 150, true, tinted === undefined ? {} : { tinted }))
    await p.mouse.move(200, 180)
    await p.clock.runFor(1500)
    await p.mouse.down()
    await p.clock.runFor(2500)
    // The glass scaled 1.05 about its centre, with the room its canvas keeps (9 px beside it pressed).
    const { max, mean } = await difference(p, name, [20, 130, 300, 310])
    await p.mouse.up()
    console.log(`${name}: mean ${mean.toFixed(3)}, max ${max}`)
    expect(mean).toBeLessThan(0.2)
    expect(max).toBeLessThanOrEqual(8)
  })
}

for (const [name, tinted, most] of [
  // 0.042 and 9 where it was taken, 734 pixels more than 2 apart: in one column along the red |
  // green edge behind the glass, which now lies 6.175 px over, and along the rim. Tinted glass,
  // which shows nothing behind it, matches (below): what differs is what clear glass shows of
  // the page behind and around it while it is moved, not its shape, place or stretch.
  ['button-pulled.png', undefined, 12],
  ['tinted-pulled.png', '#3b82f6', 8],
] as const) {
  test(`pulled button glass looks as Liquid Glass UI's does: ${name}`, async ({ page: p, browserName }) => {
    test.skip(browserName !== 'chromium', 'The reference picture was taken in Chromium.')
    // Held 10 px inside its right edge and dragged 40 px right over 19 frames, then held for 13:
    // moved 6.2 px, stretched 1.064 along the pull and 1.043 across.
    await stopped(p, page('#ffffff', 40, 150, true, { pull: true, ...(tinted === undefined ? {} : { tinted }) }))
    await p.mouse.move(270, 190)
    await p.mouse.down()
    for (let i = 1; i <= 19; i++) {
      // One step of the mouse a frame, in order. (Taken with tools/reference/clockshot.mjs `drag`.)
      // oxlint-disable-next-line no-await-in-loop
      await p.mouse.move(270 + (40 * i) / 19, 190)
      // oxlint-disable-next-line no-await-in-loop
      await p.clock.runFor(16)
    }
    await p.clock.runFor(208)
    const { max, mean } = await difference(p, name, [0, 120, 360, 320])
    await p.mouse.up()
    console.log(`${name}: mean ${mean.toFixed(3)}, max ${max}`)
    expect(mean).toBeLessThan(0.2)
    expect(max).toBeLessThanOrEqual(most)
  })
}

/**
 * The scene and a 200 × 200 card of glass at 100, 100, laid out as on the harness's `/` (at 2 device
 * px per CSS px Chromium draws the card's blurred CSS shadow up to 2 levels apart on a page laid out
 * otherwise). `tinted`: its background colour, tinted glass.
 */
const cardPage = (
  background: string,
  tinted?: string,
): string => `<!doctype html><html style="background:${background}"><head>
<link rel="stylesheet" href="/glass.css"></head><body style="margin:0;background:${background}">
<canvas id="scene" width="400" height="400" style="position:absolute;left:0;top:0;width:400px;height:400px"></canvas>
<div style="position:relative;width:400px;height:400px"><div style="position:absolute;left:100px;top:100px">
<div id="glass" data-glass data-glass-card style="width:200px;height:200px${tinted === undefined ? '' : `;background:${tinted}`}"></div>
</div></div>
<script type="module">
  import { createGlass } from '/core.mjs'
  // The scene as sharp as the page: one pixel of it for every device pixel.
  const scene = document.getElementById('scene')
  scene.width = scene.height = 400 * devicePixelRatio
  const ctx = scene.getContext('2d')
  ctx.scale(devicePixelRatio, devicePixelRatio)
  for (const [x, y, c] of [[0, 0, '#ff0000'], [200, 0, '#00ff00'], [0, 200, '#0000ff'], [200, 200, '#ffff00']]) {
    ctx.fillStyle = c
    ctx.fillRect(x, y, 200, 200)
  }
  createGlass(document.getElementById('glass'), {
    kind: 'card',
    ${tinted === undefined ? "backdrop: document.getElementById('scene')" : "material: 'tinted'"},
  })
</script></body></html>`

for (const [name, background, colorScheme, dpr, tinted] of [
  ['card-light.png', '#ffffff', 'light', 1, undefined],
  ['card-dark.png', '#1c1c1e', 'dark', 1, undefined],
  ['card-light@2x.png', '#ffffff', 'light', 2, undefined],
  ['card-dark@2x.png', '#1c1c1e', 'dark', 2, undefined],
  ['card-tinted-light.png', '#ffffff', 'light', 1, '#3b82f6'],
  ['card-tinted-dark.png', '#1c1c1e', 'dark', 1, '#3b82f6'],
] as const) {
  test(`card glass looks as Liquid Glass UI's does: ${name}`, async ({ browser, browserName }) => {
    test.skip(browserName !== 'chromium', 'The reference pictures were taken in Chromium.')
    // At 2 device px per CSS px the card frosts in two passes, from a picture of the scene half the size.
    const context = await browser.newContext({
      viewport: { width: 800, height: 600 },
      deviceScaleFactor: dpr,
      colorScheme,
    })
    const p = await context.newPage()
    await open(p, cardPage(background, tinted))
    // The whole picture: the card, its canvas's room and its CSS shadow.
    const { max, mean } = await difference(p, name, [0, 0, 420, 420], dpr)
    await context.close()
    console.log(`${name}: mean ${mean.toFixed(3)}, max ${max}`)
    expect(mean).toBeLessThan(0.2)
    expect(max).toBeLessThanOrEqual(1)
  })
}

for (const [name, background] of [
  ['card-pressed.png', '#ffffff'],
  ['card-pressed-dark.png', '#1c1c1e'],
] as const) {
  test(`pressed card glass looks as Liquid Glass UI's does: ${name}`, async ({ page: p, browserName }) => {
    test.skip(browserName !== 'chromium', 'The reference pictures were taken in Chromium.')
    // A card is a surface: under a press it takes the light alone, where the press landed (taken
    // with tools/reference/clockshot.mjs, PAGE= PRESS=170,180 press). It neither swells nor flashes.
    await stopped(p, cardPage(background))
    await p.mouse.move(170, 180)
    await p.clock.runFor(1500)
    await p.mouse.down()
    await p.clock.runFor(2500)
    const { max, mean } = await difference(p, name, [0, 0, 420, 420])
    await p.mouse.up()
    console.log(`${name}: mean ${mean.toFixed(3)}, max ${max}`)
    expect(mean).toBeLessThan(0.2)
    expect(max).toBeLessThanOrEqual(1)
  })
}
