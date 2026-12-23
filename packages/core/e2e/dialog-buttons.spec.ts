import { expect, test, type Page } from '@playwright/test'

// Glass buttons melt into one another in the original wherever they come near, and since its 3.4.30 only with buttons of
// the same dialog. Ours join in a button group alone: any other glass is drawn as if it were the only one, so a button in
// a dialog keeps its edges over a button of the page behind it.
const ORIGIN = 'https://liquidglass.test'

const html = `<!doctype html><html style="background:#fff"><head><link rel="stylesheet" href="/glass.css"></head>
<body style="margin:0;background:#fff;font-family:Arial,sans-serif">
<canvas id="scene" width="600" height="300" style="position:absolute;left:0;top:0;width:600px;height:300px"></canvas>
<button id="behind" type="button" data-glass data-glass-button style="position:absolute;left:230px;top:140px">Behind</button>
<dialog id="dialog" style="position:fixed;left:100px;top:60px;width:400px;height:180px;margin:0;padding:0;border:0;background:none">
<button id="one" type="button" data-glass data-glass-button style="position:absolute;left:120px;top:70px;width:100px">One</button>
<button id="two" type="button" data-glass data-glass-button style="position:absolute;left:224px;top:70px;width:100px">Two</button>
</dialog>
<script type="module">
  import * as lg from '/core.mjs'
  const at = (id) => document.getElementById(id)
  const ctx = at('scene').getContext('2d')
  for (const [x, c] of [[0, '#ff0000'], [200, '#00ff00'], [400, '#0000ff']]) {
    ctx.fillStyle = c
    ctx.fillRect(x, 0, 200, 300)
  }
  at('dialog').showModal()
  window.glass = Object.fromEntries(
    ['behind', 'one', 'two'].map((id) => [id, lg.createGlass(at(id), { backdrop: at('scene'), interactive: true })]),
  )
  document.body.dataset.ready = ''
</script></body></html>`

/** What the glass of `#one` shows, two frames from now. */
const shown = (p: Page): Promise<number[]> =>
  p.evaluate(async () => {
    await new Promise((resolve) => {
      requestAnimationFrame(() => {
        requestAnimationFrame(resolve)
      })
    })
    const canvas = document.querySelector('#one canvas') as HTMLCanvasElement
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D
    return [...ctx.getImageData(0, 0, canvas.width, canvas.height).data]
  })

test('a button in a dialog is drawn alike with and without a button behind it or beside it (their 3.4.30)', async ({
  page: p,
}) => {
  await p.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await p.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await p.route(`${ORIGIN}/`, (route) => route.fulfill({ contentType: 'text/html', body: html }))
  await p.goto(`${ORIGIN}/`)
  await p.waitForSelector('body[data-ready]', { state: 'attached' })
  await p.waitForFunction(() =>
    ['#behind', '#one', '#two'].every((s) => document.querySelector<HTMLElement>(s)?.dataset['glassTier'] === 'webgl2'),
  )
  const together = await shown(p)
  expect(together.some((value) => value > 0)).toBe(true)
  await p.evaluate(() => {
    const { glass } = window as unknown as { glass: Record<string, { destroy(): void }> }
    for (const id of ['behind', 'two']) {
      glass[id]?.destroy()
      document.querySelector(`#${id}`)?.remove()
    }
  })
  // Drawn afresh, alone on the page.
  await p.evaluate(() => {
    window.dispatchEvent(new Event('resize'))
  })
  expect(await shown(p)).toEqual(together)
})
