import { expect, test, type Page } from '@playwright/test'

import { skipDraws } from '../../core/e2e/skip-draws.ts'

// The Vue GlassCard from the built package (dist), over a canvas, in a real browser: it draws card
// glass on the webgl2 tier and stays still under a hover, as a card holds content. Clock-driven: once
// the glass has drawn, the page's clock stands still and each test moves it on.
const ORIGIN = 'https://liquidglass.test'

// The binding's card logic does not differ by engine: these run in Chromium only, which saves the CI
// minutes of two more engines.
test.skip(({ browserName }) => browserName !== 'chromium', "Chromium only: the card glass is core's in every engine")

/**
 * Serves the page: the four-colour scene, and a Vue app that mounts a GlassCard over it. The
 * built packages and Vue's browser build are what the page imports, through an import map.
 */
async function mount(page: Page, props = '{ backdrop: scene }'): Promise<void> {
  await page.clock.install()
  await skipDraws(page)
  await page.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await page.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  // (A file for each module.)
  await page.route(`${ORIGIN}/vue-binding/*.mjs`, (route) =>
    route.fulfill({
      path: `packages/vue/dist/${route.request().url().split('/').at(-1) ?? ''}`,
      contentType: 'text/javascript',
    }),
  )
  await page.route(`${ORIGIN}/vue.mjs`, (route) =>
    route.fulfill({ path: 'node_modules/vue/dist/vue.runtime.esm-browser.prod.js', contentType: 'text/javascript' }),
  )
  await page.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html style="background:#fff"><head><link rel="stylesheet" href="/glass.css">
<script type="importmap">{"imports":{"vue":"/vue.mjs","@skylence-ai/liquidglass":"/core.mjs"}}</script></head>
<body style="margin:0;background:#fff;font-family:Arial,sans-serif">
<canvas id="scene" width="400" height="400" style="position:absolute;left:0;top:0;width:400px;height:400px"></canvas>
<div id="app"></div>
<script type="module">
  import { createApp, h } from 'vue'
  import { GlassCard } from '/vue-binding/index.mjs'
  const scene = document.getElementById('scene')
  const ctx = scene.getContext('2d')
  for (const [x, y, c] of [[0, 0, '#ff0000'], [200, 0, '#00ff00'], [0, 200, '#0000ff'], [200, 200, '#ffff00']]) {
    ctx.fillStyle = c
    ctx.fillRect(x, y, 200, 200)
  }
  window.app = createApp({
    render: () => h(GlassCard, { id: 'b', style: { position: 'absolute', left: '80px', top: '160px', width: '240px', height: '160px' }, ...${props} }, () => 'Istanbul'),
  })
  window.app.mount('#app')
  document.body.dataset.ready = ''
</script></body></html>`,
    }),
  )
  await page.setViewportSize({ width: 800, height: 600 })
  await page.goto(`${ORIGIN}/`)
  await page.waitForSelector('body[data-ready]', { state: 'attached' })
}

/** Waits until the card draws on the webgl2 tier, then stops the clock. */
async function drawn(page: Page): Promise<void> {
  await page.waitForFunction(() => document.querySelector<HTMLElement>('#b')?.dataset['glassTier'] === 'webgl2')
  const now = await page.evaluate(() => Date.now())
  await page.clock.pauseAt(now + 1000)
}

test('the Vue card draws card glass over a canvas on the webgl2 tier and stays still under a hover', async ({
  page,
}) => {
  await mount(page)
  await drawn(page)
  expect(await page.locator('#b').evaluate((b) => b.tagName)).toBe('DIV')
  expect(await page.locator('#b').getAttribute('data-glass-card')).toBe('')
  expect(await page.locator('#b > canvas[data-glass-canvas]').count()).toBe(1)
  expect(await page.locator('#b').getAttribute('data-glass-tone')).toBe('light')
  const box = await page.locator('#b').boundingBox()
  if (box === null) throw new Error('no box')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.clock.runFor(2500)
  // Not interactive: no swell.
  expect(await page.locator('#b').evaluate((b) => b.style.scale)).toBe('')
})

test('the Vue card, tinted, draws with no backdrop', async ({ page }) => {
  await mount(
    page,
    '{ material: "tinted", style: { position: "absolute", left: "80px", top: "160px", width: "240px", height: "160px", backgroundColor: "#3b82f6" } }',
  )
  await drawn(page)
  expect(await page.locator('#b').getAttribute('data-glass-material')).toBe('tinted')
  expect(await page.locator('#b > canvas[data-glass-canvas]').count()).toBe(1)
})

test('unmounting the app takes the glass off the card', async ({ page }) => {
  await mount(page)
  await drawn(page)
  // Read on the card itself, kept from before: off the page it takes its canvas along, whether or not the glass let go.
  const left = await page.evaluate(() => {
    const card = document.querySelector<HTMLElement>('#b')
    if (card === null) throw new Error('no card')
    ;(window as unknown as { app: { unmount(): void } }).app.unmount()
    return {
      onPage: card.isConnected,
      tier: card.dataset['glassTier'] ?? null,
      canvases: card.querySelectorAll('canvas').length,
    }
  })
  expect(left).toEqual({ onPage: false, tier: null, canvases: 0 })
})
