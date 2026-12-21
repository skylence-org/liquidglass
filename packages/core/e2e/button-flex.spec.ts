import { expect, test, type Page } from '@playwright/test'

// A glass button that grows with flex after its glass has drawn, as the one in a dialog footer does
// (bilalgursen/liquid-glass#156: a near-black canvas, and a canvas that kept its old width). The canvas
// follows the box it is on, and what it draws is the backdrop, not black.
const ORIGIN = 'https://liquidglass.test'

const html = `<!doctype html><html style="background:#fff"><head><link rel="stylesheet" href="/glass.css"></head>
<body style="margin:0;background:#fff;font-family:Arial,sans-serif">
<canvas id="scene" width="600" height="300" style="position:absolute;left:0;top:0;width:600px;height:300px"></canvas>
<div id="row" style="position:absolute;left:40px;top:120px;width:120px;display:flex;gap:10px">
<button id="b" type="button" data-glass data-glass-button style="flex:1 1 calc(50% - 5px)">Ok</button>
</div>
<dialog id="d" style="width:260px;padding:16px;border:0">
<div data-glass-dialog-footer style="display:flex;gap:10px"><button id="c" type="button" data-glass data-glass-button style="flex:1 1 calc(50% - 5px)">Ok</button></div>
</dialog>
<script type="module">
  import * as lg from '/core.mjs'
  const ctx = document.getElementById('scene').getContext('2d')
  for (const [x, c] of [[0, '#ff0000'], [200, '#00ff00'], [400, '#0000ff']]) {
    ctx.fillStyle = c
    ctx.fillRect(x, 0, 200, 300)
  }
  lg.createGlass(document.getElementById('b'), { backdrop: document.getElementById('scene'), interactive: true })
  window.dlg = lg.createDialog(document.getElementById('d'), { backdrop: document.getElementById('scene') })
  lg.createGlass(document.getElementById('c'), { backdrop: document.getElementById('scene'), interactive: true })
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
  await p.setViewportSize({ width: 600, height: 300 })
  await p.goto(`${ORIGIN}/`)
  await p.waitForSelector('body[data-ready]', { state: 'attached' })
  await p.waitForFunction(() => document.querySelector<HTMLElement>('#b')?.dataset['glassTier'] === 'webgl2')
}

/** The canvas's width less the button's: the room the glass keeps round it, which does not change with the width. */
const room = (p: Page): Promise<number> =>
  p.evaluate(() => {
    const b = document.querySelector('#b') as HTMLElement
    const c = b.querySelector('[data-glass-canvas]') as HTMLElement
    return Math.round((c.getBoundingClientRect().width - b.getBoundingClientRect().width) * 10) / 10
  })

test.describe('glass on a button that grows with flex', () => {
  test('the canvas follows the width the button grows to', async ({ page: p }) => {
    await drawn(p)
    const before = await room(p)
    const width = await p.evaluate(() => document.querySelector('#b')?.getBoundingClientRect().width ?? 0)
    await p.evaluate(() => {
      ;(document.querySelector('#row') as HTMLElement).style.width = '420px'
    })
    await expect
      .poll(() => p.evaluate(() => document.querySelector('#b')?.getBoundingClientRect().width ?? 0))
      .toBeGreaterThan(width + 100)
    await expect.poll(() => room(p)).toBe(before)
  })

  test('what it draws after the growth is the backdrop, not black', async ({ page: p }) => {
    await drawn(p)
    await p.evaluate(() => {
      ;(document.querySelector('#row') as HTMLElement).style.width = '420px'
    })
    await expect
      .poll(() => p.evaluate(() => document.querySelector('#b')?.getBoundingClientRect().width ?? 0))
      .toBeGreaterThan(150)
    const mean = async (): Promise<number> => {
      const box = await p.locator('#b').boundingBox()
      if (box === null) throw new Error('no box')
      const shot = await p.screenshot({ clip: box })
      return p.evaluate(async (data) => {
        const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
        const ctx = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D
        ctx.drawImage(bitmap, 0, 0)
        const px = ctx.getImageData(0, 0, bitmap.width, bitmap.height).data
        let sum = 0
        for (let i = 0; i < px.length; i += 4) sum += (px[i] ?? 0) + (px[i + 1] ?? 0) + (px[i + 2] ?? 0)
        return sum / (px.length / 4) / 3
      }, shot.toString('base64'))
    }
    // The four-colour scene under it is bright (each of its colours has a channel at 255): near-black is a stale picture.
    await expect.poll(mean).toBeGreaterThan(60)
  })

  test('glass made on a button in a dialog that is not open yet draws once it opens, at the room it keeps round it', async ({
    page: p,
  }) => {
    await drawn(p)
    await p.evaluate(() => {
      ;(window as unknown as { dlg: { show(): void } }).dlg.show()
    })
    await p.waitForFunction(() => document.querySelector<HTMLElement>('#c')?.dataset['glassTier'] === 'webgl2')
    await expect
      .poll(() =>
        p.evaluate(() => {
          const b = document.querySelector('#c') as HTMLElement
          const c = b.querySelector('[data-glass-canvas]') as HTMLElement
          return Math.round((c.getBoundingClientRect().width - b.getBoundingClientRect().width) * 10) / 10
        }),
      )
      .toBe(await room(p))
  })
})
