import { expect, test, type Page } from '@playwright/test'

// The action button's droplet melting into its body on a press (#212): while the two are one shape, the droplet's
// rim must not show inside the body. The page's clock stands still and each test steps it, a frame at a time. The
// scene is one flat colour, so all that differs along the middle of the pill is the glass's own shading.
const ORIGIN = 'https://liquidglass.test'

test.use({ deviceScaleFactor: 2 })

type Lg = typeof import('../src/index.ts')

/** An action button (lg) over a flat scene, its droplet apart and at rest, its content hidden: the glass alone. */
async function mount(page: Page, material: 'clear' | 'tinted'): Promise<void> {
  await page.clock.install({ time: 0 })
  await page.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await page.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await page.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><head><link rel="stylesheet" href="/glass.css">
<style>#b > *:not(canvas):not(:has(canvas)) { opacity: 0 !important } /* A set width and no transitions: they run in real time, whatever the page clock says. */ #b { outline: none !important; width: 200px !important } #b, #b * { transition: none !important }</style></head>
<body style="margin:0;background:#fff;font-family:Arial,sans-serif">
<canvas id="scene" width="400" height="200" style="position:absolute;left:0;top:0;width:400px;height:200px"></canvas>
<div style="position:absolute;left:60px;top:70px"><button id="b" type="button">Get started now</button></div>
<script type="module">
  import * as lg from '/core.mjs'
  const ctx = document.getElementById('scene').getContext('2d')
  ctx.fillStyle = '#5b6b80'
  ctx.fillRect(0, 0, 400, 200)
  window.lg = lg
  document.body.dataset.ready = ''
</script></body></html>`,
    }),
  )
  await page.setViewportSize({ width: 400, height: 200 })
  await page.goto(`${ORIGIN}/`)
  await page.waitForSelector('body[data-ready]', { state: 'attached' })
  await page.evaluate((kind) => {
    const { lg } = window as unknown as { lg: Lg }
    const b = document.querySelector<HTMLButtonElement>('#b')
    const scene = document.querySelector<HTMLCanvasElement>('#scene')
    if (b === null || scene === null) throw new Error('setup')
    if (kind === 'tinted') b.style.background = '#3b82f6'
    // It never ends: the button stays pending, its droplet merged.
    lg.createActionButton(b, {
      size: 'lg',
      material: kind,
      backdrop: scene,
      live: true,
      pull: true,
      onAction: () => new Promise<void>(() => {}),
    })
  }, material)
  await page.waitForFunction(() => document.querySelector<HTMLElement>('#b')?.dataset['glassTier'] === 'webgl2')
  // A set time, so that the frames fall at the same moments after the press in every run.
  await page.clock.pauseAt(60_000)
  await page.clock.runFor(3000)
}

/**
 * How bright (0 to 255) the glass is along the middle of the pill, each device px from where the body is flat to the
 * droplet's centre: the way in over the droplet's near side, where its rim was.
 */
async function middle(page: Page): Promise<number[]> {
  const png = (await page.screenshot()).toString('base64')
  return page.evaluate(async (data) => {
    const image = new Image()
    image.src = `data:image/png;base64,${data}`
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    const ctx = canvas.getContext('2d')
    const box = document.querySelector('#b')?.getBoundingClientRect()
    if (ctx === null || box === undefined) throw new Error('setup')
    ctx.drawImage(image, 0, 0)
    const from = Math.round((box.left + box.height) * 2)
    const to = Math.round((box.right - box.height / 2) * 2)
    const row = ctx.getImageData(from, Math.round((box.top + box.height / 2) * 2), to - from, 1).data
    return Array.from({ length: to - from }, (_, i) => {
      const at = (channel: number): number => row[i * 4 + channel] ?? 0
      return 0.2126 * at(0) + 0.7152 * at(1) + 0.0722 * at(2)
    })
  }, png)
}

/** How far the row bends at its sharpest, over 14 device px to each side: the glass's own slow shading hardly does. */
function crease(row: readonly number[]): number {
  const at = (i: number): number => row[i] ?? 0
  return Math.max(...row.slice(14, -14).map((value, i) => Math.abs(at(i) - 2 * value + at(i + 28))))
}

/**
 * The frames (of 16 ms) after the press that are looked at, the rims just met to the last of the droplet, and the
 * most the row may bend there. With the droplet's rim inside the body it bends by 17, 10, 6 and 6 or more (clear),
 * and by 28, 12, 4 and 3.8 (tinted).
 */
const MOST: ReadonlyMap<number, number> = new Map([
  [3, 15],
  [4, 7.5],
  [5, 4.8],
  [6, 3],
])

for (const material of ['clear', 'tinted'] as const) {
  test(`${material}: no rim of the droplet shows inside the pill while it melts in (#212)`, async ({ page }) => {
    await mount(page, material)
    await page.focus('#b')
    await page.keyboard.press('Enter')
    for (let frame = 1; frame <= Math.max(...MOST.keys()); frame++) {
      // oxlint-disable-next-line no-await-in-loop
      await page.clock.runFor(16)
      const most = MOST.get(frame)
      // oxlint-disable-next-line no-await-in-loop
      if (most !== undefined) expect.soft(crease(await middle(page)), `${frame * 16} ms`).toBeLessThan(most)
    }
  })
}
