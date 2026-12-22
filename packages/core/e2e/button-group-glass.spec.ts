import { readFileSync } from 'node:fs'

import { expect, test, type Page } from '@playwright/test'

// createButtonGroup's glass against Liquid Glass UI's own GlassButtonGroup (reference/README.md), drawn over
// the same scene: the pictures in reference/group-*.png come from their harness, taken with
// tools/reference/button-group.mjs. The page below is that script's, for ours.
const ORIGIN = 'https://liquidglass.test'
const X = 80
const Y = 160

type Case = {
  size?: 'sm' | 'md' | 'lg'
  vertical?: boolean
  tinted?: boolean
  /** Clear glass, asked for: with neither this nor `tinted`, the group takes its default material (tinted, white). */
  clear?: boolean
  dpr?: number
  scheme?: 'light' | 'dark'
}

const icon = (shape: string, label: string): string =>
  `<button type="button" data-glass-item aria-label="${label}"><svg viewBox="0 0 16 16">${shape}</svg></button>`

/** The scene and a three-icon group at (X, Y), as tools/reference/button-group.mjs makes it. */
const html = ({
  size = 'md',
  vertical = false,
  tinted = false,
  clear = false,
  dpr = 1,
  scheme = 'light',
}: Case): string => {
  const bg = scheme === 'dark' ? '#1c1c1e' : '#ffffff'
  return `<!doctype html><html style="background:${bg}"><head><link rel="stylesheet" href="/glass.css"></head>
<body style="margin:0;background:${bg};font-family:ui-sans-serif,system-ui,sans-serif">
<canvas id="scene" width="${400 * dpr}" height="${400 * dpr}" style="position:absolute;left:0;top:0;width:400px;height:400px"></canvas>
<div style="position:absolute;left:${X}px;top:${Y}px">
<div id="g" data-glass data-glass-button-group data-glass-size="${size}"${tinted ? ' data-glass-material="tinted"' : ''} role="toolbar" aria-label="Shapes" style="${tinted ? 'background:#3b82f6' : ''}">
${icon('<circle cx="8" cy="8" r="5" fill="currentColor"/>', 'Circle')}
<span role="separator" data-glass-separator></span>
${icon('<rect x="3" y="3" width="10" height="10" fill="currentColor"/>', 'Square')}
${icon('<path d="M8 2 L14 13 L2 13 Z" fill="currentColor"/>', 'Triangle')}
</div></div>
<script type="module">
  import { createButtonGroup } from '/core.mjs'
  const ctx = document.getElementById('scene').getContext('2d')
  ctx.scale(${dpr}, ${dpr})
  for (const [x, y, c] of [[0, 0, '#ff0000'], [200, 0, '#00ff00'], [0, 200, '#0000ff'], [200, 200, '#ffff00']]) {
    ctx.fillStyle = c
    ctx.fillRect(x, y, 200, 200)
  }
  createButtonGroup(document.getElementById('g'), {
    backdrop: document.getElementById('scene'),
    orientation: '${vertical ? 'vertical' : 'horizontal'}',
    ${tinted ? "material: 'tinted'," : clear ? "material: 'clear'," : ''}
  })
</script></body></html>`
}

/** Serves the page (with glass.css and the core from packages/core/dist) on a stopped clock, once the glass has drawn. */
async function open(p: Page, options: Case, body = html(options), glasses = 1): Promise<void> {
  await p.emulateMedia({ colorScheme: options.scheme ?? 'light' })
  await p.clock.install()
  await p.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await p.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await p.route(`${ORIGIN}/`, (route) => route.fulfill({ contentType: 'text/html', body }))
  await p.goto(`${ORIGIN}/`)
  await p.waitForFunction((n) => document.querySelectorAll('[data-glass-tier="webgl2"]').length === n, glasses)
  await p.clock.pauseAt((await p.evaluate(() => Date.now())) + 1000)
}

/** How far our picture is from the reference over a box of it (left, top, right, bottom, in CSS px). */
async function difference(
  p: Page,
  expected: Buffer,
  box: readonly [number, number, number, number],
  dpr: number,
): Promise<{ max: number; mean: number }> {
  const shot = await p.screenshot({ clip: { x: 0, y: 0, width: 420, height: 420 } })
  return p.evaluate(
    async ([a, b, [left = 0, top = 0, right = 0, bottom = 0]]) => {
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
    [[...shot], [...expected], box.map((v) => v * dpr)] as const,
  )
}

/** The glass and the room around it, in CSS px: the group is at most 300 wide and 300 tall (vertical). */
const BOX = [60, 140, 420, 400] as const

/** Hovered 1.5 s, then held down 2.5 s on the first icon. */
async function press(p: Page): Promise<void> {
  await p.mouse.move(X + 24, Y + 20)
  await p.clock.runFor(1500)
  await p.mouse.down()
  await p.clock.runFor(2500)
}

/** Pressed, dragged 40 px right over 304 ms, held 208 ms. */
async function drag(p: Page): Promise<void> {
  await p.mouse.move(X + 24, Y + 20)
  await p.mouse.down()
  // One step of the mouse a frame, in order.
  /* oxlint-disable no-await-in-loop */
  for (let i = 1; i <= 19; i++) {
    await p.mouse.move(X + 24 + (40 * i) / 19, Y + 20)
    await p.clock.runFor(16)
  }
  /* oxlint-enable no-await-in-loop */
  await p.clock.runFor(208)
}

const rest = async (p: Page): Promise<void> => {
  await p.clock.runFor(500)
}
const focus = async (p: Page): Promise<void> => {
  await p.keyboard.press('Tab')
  await p.clock.runFor(500)
}

const CASES: [string, Case, (p: Page) => Promise<void>][] = [
  // Clear glass, asked for (theirs: material="clear").
  ['rest-light', { clear: true }, rest],
  ['rest-dark', { clear: true, scheme: 'dark' }, rest],
  ['rest-light@2x', { clear: true, dpr: 2 }, rest],
  ['press-light', { clear: true }, press],
  ['press-dark', { clear: true, scheme: 'dark' }, press],
  ['focus-light', { clear: true }, focus],
  ['drag-light', { clear: true }, drag],
  ['vertical-light', { clear: true, vertical: true }, rest],
  ['sm-light', { clear: true, size: 'sm' }, rest],
  ['lg-light@2x', { clear: true, size: 'lg', dpr: 2 }, rest],
  ['tinted-light', { tinted: true }, rest],
  ['tinted-dark', { tinted: true, scheme: 'dark' }, rest],
  // The default: tinted, white (theirs with no material given: MATERIAL=tinted, no FILL).
  ['default-rest-light', {}, rest],
  ['default-rest-dark', { scheme: 'dark' }, rest],
  ['default-rest-light@2x', { dpr: 2 }, rest],
  ['default-rest-dark@2x', { scheme: 'dark', dpr: 2 }, rest],
  ['default-press-light', {}, press],
  ['default-press-dark', { scheme: 'dark' }, press],
]

for (const [name, options, step] of CASES) {
  test.describe(name, () => {
    test.use({ deviceScaleFactor: options.dpr ?? 1 })
    test(`a button group's glass looks as Liquid Glass UI's does: group-${name}.png`, async ({
      page: p,
      browserName,
    }) => {
      test.skip(browserName !== 'chromium', 'The reference pictures were taken in Chromium.')
      await open(p, options)
      await step(p)
      const { max, mean } = await difference(
        p,
        readFileSync(new URL(`reference/group-${name}.png`, import.meta.url)),
        BOX,
        options.dpr ?? 1,
      )
      console.log(`group-${name}.png: mean ${mean.toFixed(3)}, max ${max}`)
      // Identical where they were taken, but the dark rim (max 8), the 2x large one (6) and the vertical stack (3).
      expect(mean).toBeLessThan(0.2)
      expect(max).toBeLessThanOrEqual(8)
    })
  })
}

const item = (shape: string, label: string, reveal = ''): string =>
  `<button type="button" data-glass-item${reveal} aria-label="${label}"><svg viewBox="0 0 16 16">${shape}</svg>${
    reveal === '' ? '' : '<span data-glass-word aria-hidden="true"><span>Back</span></span>'
  }</button>`
const SQUARE = '<rect x="3" y="3" width="10" height="10" fill="currentColor"/>'
const CIRCLE = '<circle cx="8" cy="8" r="5" fill="currentColor"/>'

/** Two groups side by side; the first has a word that opens (`opened`: it has, from the start). */
const pair = (opened: boolean): string => `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"></head>
<body style="margin:0;font-family:ui-sans-serif,system-ui,sans-serif">
<canvas id="scene" width="400" height="400" style="position:absolute;left:0;top:0;width:400px;height:400px"></canvas>
<div style="position:absolute;left:40px;top:160px;display:flex;gap:12px">
<div id="a" data-glass data-glass-button-group role="toolbar" aria-label="A">${item(CIRCLE, 'Back', opened ? ' data-glass-reveal data-glass-open' : ' data-glass-reveal')}${item(SQUARE, 'Square')}</div>
<div id="b" data-glass data-glass-button-group role="toolbar" aria-label="B">${item(SQUARE, 'One')}${item(CIRCLE, 'Two')}</div>
</div>
<script type="module">
  import { createButtonGroup } from '/core.mjs'
  const ctx = document.getElementById('scene').getContext('2d')
  for (const [x, y, c] of [[0, 0, '#ff0000'], [200, 0, '#00ff00'], [0, 200, '#0000ff'], [200, 200, '#ffff00']]) {
    ctx.fillStyle = c
    ctx.fillRect(x, y, 200, 200)
  }
  for (const id of ['a', 'b']) createButtonGroup(document.getElementById(id), { backdrop: document.getElementById('scene') })
</script></body></html>`

/** The whole picture, and where the second group is. */
async function shotOf(p: Page): Promise<{ shot: Buffer; left: number }> {
  const left = await p.evaluate(() => document.querySelector('#b')?.getBoundingClientRect().left ?? 0)
  return { shot: await p.screenshot({ clip: { x: 0, y: 0, width: 420, height: 420 } }), left }
}

test("a group a neighbour's growth has moved is drawn where it now is", async ({ browser, browserName }) => {
  test.skip(browserName !== 'chromium', 'Compares pictures of the same build, in the browser that has the GPU lock.')
  const moved = await (await browser.newContext()).newPage()
  await open(moved, {}, pair(false), 2)
  await moved.clock.runFor(500)
  const before = await shotOf(moved)
  await moved.mouse.move(40 + 4 + 16, 160 + 4 + 16)
  // The word opens by a CSS transition (320 ms, on the real clock), waited to its end; the glass is drawn on the
  // page's frames.
  await moved.evaluate(async () => {
    await Promise.allSettled(document.getAnimations().map((animation) => animation.finished))
  })
  await moved.clock.runFor(800)
  const after = await shotOf(moved)
  const settled = await (await browser.newContext()).newPage()
  await open(settled, {}, pair(true), 2)
  await settled.clock.runFor(500)
  const reference = await shotOf(settled)
  expect(after.left).toBeGreaterThan(before.left + 20)
  expect(after.left).toBeCloseTo(reference.left, 1)
  // Its pill and the room round it, in the page where the word was open all along.
  const box = [Math.round(after.left) - 4, 140, Math.round(after.left) + 140, 260] as const
  const near = await difference(settled, after.shot, box, 1)
  console.log(`moved by its neighbour: mean ${near.mean.toFixed(3)}, max ${near.max}`)
  // (Not the same pixel for pixel: the rim reads a picture of the surroundings, kept while glass moves.)
  expect(near.mean).toBeLessThan(0.5)
  // Where it was before, it would be far from that.
  const stale = await difference(settled, before.shot, box, 1)
  expect(stale.max).toBeGreaterThan(100)
})
