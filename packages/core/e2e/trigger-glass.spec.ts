import { expect, test, type Page } from '@playwright/test'

// A glass host that opens a popup (the trigger of a menu, a dropdown menu or a popover, with `asChild` an element of the
// page's own): its canvas lies round it at rest, hovered, and while the popup is open (bilalgursen/liquid-glass#155 and
// #122: a trigger distorted at rest and right on hover, and a popup anchor with the wrong box and outline).
const ORIGIN = 'https://liquidglass.test'

const html = `<!doctype html><html style="background:#fff"><head><link rel="stylesheet" href="/glass.css"></head>
<body style="margin:0;background:#fff;font-family:Arial,sans-serif">
<canvas id="scene" width="600" height="400" style="position:absolute;left:0;top:0;width:600px;height:400px"></canvas>
<button id="plain" type="button" data-glass data-glass-button style="position:absolute;left:60px;top:60px;width:48px;padding:0;border-radius:9999px">...</button>
<div id="own" role="button" tabindex="0" data-glass data-glass-button style="position:absolute;left:260px;top:60px;width:140px;height:48px;border-radius:24px">Own element</div>
<div id="menu"><button id="item" data-glass-menu-item>Copy</button><button data-glass-menu-item>Cut</button></div>
<div id="pop"><p>Words.</p></div>
<script type="module">
  import * as lg from '/core.mjs'
  const ctx = document.getElementById('scene').getContext('2d')
  for (const [x, c] of [[0, '#ff0000'], [200, '#00ff00'], [400, '#0000ff']]) {
    ctx.fillStyle = c
    ctx.fillRect(x, 0, 200, 400)
  }
  const scene = document.getElementById('scene')
  for (const id of ['plain', 'own']) lg.createGlass(document.getElementById(id), { backdrop: scene, interactive: true })
  lg.createMenu(document.getElementById('menu'), { trigger: document.getElementById('plain'), over: 'center' })
  lg.createPopover(document.getElementById('pop'), { trigger: document.getElementById('own') })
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
  await p.setViewportSize({ width: 600, height: 400 })
  await p.goto(`${ORIGIN}/`)
  await p.waitForSelector('body[data-ready]', { state: 'attached' })
  await p.waitForFunction(() =>
    ['#plain', '#own'].every((s) => document.querySelector<HTMLElement>(s)?.dataset['glassTier'] === 'webgl2'),
  )
}

/**
 * How far the canvas's middle is from the host's, and the difference of their sizes' halves on each side, in px of the
 * host's own box. A hovered or open trigger swells (HOVER_SCALE 1.04, a spring that overshoots to about 1.043 in
 * Firefox), and the room round the glass swells with it: 26 px of room below is 27.04 px at the full swell, and more
 * mid-spring, which is not a canvas that lies elsewhere. So the sizes are measured as the layout gives them.
 */
const concentric = async (
  p: Page,
  selector: string,
): Promise<{ dx: number; dy: number; roomX: number; roomY: number }> => {
  const raw = await p.evaluate((s) => {
    const host = document.querySelector(s) as HTMLElement
    const canvas = host.querySelector('[data-glass-canvas]') as HTMLElement
    const [h, c] = [host.getBoundingClientRect(), canvas.getBoundingClientRect()]
    const scale = h.width / host.offsetWidth
    return {
      dx: (c.left + c.width / 2 - (h.left + h.width / 2)) / scale,
      dy: (c.top + c.height / 2 - (h.top + h.height / 2)) / scale,
      roomX: (c.width - h.width) / 2 / scale,
      roomY: (c.height - h.height) / 2 / scale,
    }
  }, selector)
  return {
    dx: Math.round(raw.dx * 10) / 10,
    dy: Math.round(raw.dy * 10) / 10,
    roomX: Math.round(raw.roomX * 10) / 10,
    roomY: Math.round(raw.roomY * 10) / 10,
  }
}

for (const selector of ['#plain', '#own']) {
  test.describe(`the glass of ${selector}, a trigger`, () => {
    test('lies where it does at rest when hovered and with its popup open', async ({ page: p }) => {
      await drawn(p)
      const rest = await concentric(p, selector)
      // Centred on its host: an offset that is the same in every state would pass what follows.
      expect(Math.abs(rest.dx)).toBeLessThanOrEqual(1)
      // (Its room is not even all round: the shadow takes more below.) Hovered, the host and its canvas swell together.
      expect(rest.roomX).toBeGreaterThan(0)
      expect(rest.roomY).toBeGreaterThan(0)
      await p.hover(selector)
      await expect
        .poll(() => p.evaluate((s) => document.querySelector<HTMLElement>(s)?.style.scale ?? '', selector))
        .not.toBe('')
      const hovered = await concentric(p, selector)
      for (const key of ['dx', 'dy', 'roomX', 'roomY'] as const)
        expect(Math.abs(hovered[key] - rest[key])).toBeLessThanOrEqual(1)
      await p.click(selector)
      await p.waitForFunction((s) => document.querySelector(s)?.getAttribute('aria-expanded') === 'true', selector)
      const open = await concentric(p, selector)
      for (const key of ['dx', 'dy', 'roomX', 'roomY'] as const)
        expect(Math.abs(open[key] - rest[key])).toBeLessThanOrEqual(1)
    })
  })
}
