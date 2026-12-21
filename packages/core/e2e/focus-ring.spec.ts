import { expect, test, type Page } from '@playwright/test'

// A keyboard focus ring on glass that has drawn (webgl2 tier). The webgl2 rule takes the host's own box-shadow away
// (glass.css: the canvas is the look), which once took a focus ring made of a box-shadow with it in the original
// (bilalgursen/liquid-glass#159). Each host here is focused with Tab and must show something that is not there
// when it is not focused, whether that is an outline or a shadow.
const ORIGIN = 'https://liquidglass.test'

const html = `<!doctype html><html style="background:#fff"><head><link rel="stylesheet" href="/glass.css"></head>
<body style="margin:0;background:#fff;font-family:Arial,sans-serif">
<canvas id="scene" width="600" height="200" style="position:absolute;left:0;top:0;width:600px;height:200px"></canvas>
<button id="plain" type="button" data-glass data-glass-button style="position:absolute;left:40px;top:70px">Plain</button>
<button id="action" type="button" style="position:absolute;left:200px;top:70px">Save</button>
<div id="group" data-glass data-glass-button-group role="toolbar" aria-label="Shapes" style="position:absolute;left:400px;top:70px">
<button id="item" type="button" data-glass-item aria-label="Circle"><svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="5" fill="currentColor"/></svg></button>
<span role="separator" data-glass-separator></span>
<button type="button" data-glass-item aria-label="Square"><svg viewBox="0 0 16 16"><rect x="3" y="3" width="10" height="10" fill="currentColor"/></svg></button>
</div>
<script type="module">
  import * as lg from '/core.mjs'
  const ctx = document.getElementById('scene').getContext('2d')
  for (const [x, c] of [[0, '#ff0000'], [200, '#00ff00'], [400, '#0000ff']]) {
    ctx.fillStyle = c
    ctx.fillRect(x, 0, 200, 200)
  }
  window.lg = lg
  const scene = document.getElementById('scene')
  lg.createGlass(document.getElementById('plain'), { backdrop: scene, interactive: true })
  lg.createActionButton(document.getElementById('action'), { backdrop: scene, onAction: () => {} })
  lg.createButtonGroup(document.getElementById('group'), { backdrop: scene })
  document.body.dataset.ready = ''
</script></body></html>`

async function drawn(p: Page): Promise<void> {
  await p.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await p.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await p.route(`${ORIGIN}/`, (route) => route.fulfill({ contentType: 'text/html', body: html }))
  await p.setViewportSize({ width: 600, height: 200 })
  await p.goto(`${ORIGIN}/`)
  await p.waitForSelector('body[data-ready]', { state: 'attached' })
  await p.waitForFunction(() =>
    ['#plain', '#action', '#group'].every(
      (s) => document.querySelector<HTMLElement>(s)?.dataset['glassTier'] === 'webgl2',
    ),
  )
}

/** How many pixels of the box round `selector` differ between the keyboard-focused page and the unfocused one. */
async function ringPixels(p: Page, selector: string): Promise<number> {
  const at = await p.locator(selector).boundingBox()
  if (at === null) throw new Error('no box')
  const clip = { x: Math.max(0, at.x - 8), y: at.y - 8, width: at.width + 16, height: at.height + 16 }
  await p.evaluate(() => {
    ;(document.activeElement as HTMLElement | null)?.blur()
  })
  const plain = await p.screenshot({ clip })
  // A key press first, so that focus counts as the keyboard's (:focus-visible), then focus on the host in question.
  await p.keyboard.press('Shift')
  await p.locator(selector).focus()
  const focused = await p.screenshot({ clip })
  return p.evaluate(
    async (pair) => {
      const [x, y] = await Promise.all(
        pair.map(async (data) => {
          const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
          const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
          const ctx = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D
          ctx.drawImage(bitmap, 0, 0)
          return ctx.getImageData(0, 0, bitmap.width, bitmap.height).data
        }),
      )
      let n = 0
      for (let i = 0; i < (x?.length ?? 0); i += 4) {
        if (Math.abs((x?.[i] ?? 0) - (y?.[i] ?? 0)) + Math.abs((x?.[i + 1] ?? 0) - (y?.[i + 1] ?? 0)) > 60) n += 1
      }
      return n
    },
    [plain.toString('base64'), focused.toString('base64')],
  )
}

test.describe('focus ring on drawn glass', () => {
  test('a plain glass button shows one', async ({ page: p }) => {
    await drawn(p)
    expect(await ringPixels(p, '#plain')).toBeGreaterThan(40)
  })

  test('an action button shows one', async ({ page: p }) => {
    await drawn(p)
    expect(await ringPixels(p, '#action')).toBeGreaterThan(40)
  })

  test('an item of a button group shows one', async ({ page: p }) => {
    await drawn(p)
    expect(await ringPixels(p, '#item')).toBeGreaterThan(40)
  })
})
