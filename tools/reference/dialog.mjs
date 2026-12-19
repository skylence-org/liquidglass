// Takes Liquid Glass UI's Dialog from the harness (dialog.html) or ours, open over four quadrants of 400 x 300 in the
// 800 x 600 window, once its way in has settled.
//
//   node dialog.mjs <theirs|ours> <out> [dpr] [light|dark]
//
// theirs: HARNESS= (default http://localhost:5199) /dialog.html, with the query in QUERY (?empty=1 is a 120 px spacer
// where the words and buttons go, ?alert=1, ?bg=1c1c1e the page colour, ?h=, ?dim=, ?tint=, ?blur=). ours: createDialog from
// packages/core/dist over the same page (npm run build first). Writes <out>.png (the pane and the room its shadow takes,
// 600 x 380 at 100, 140 in the window) and <out>.json (the pane's box and every uniform the glass shader was last given, by
// name).
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const [who, out, dpr = '1', scheme = 'light'] = process.argv.slice(2)
const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '')
const ORIGIN = 'https://liquidglass.test'
const HARNESS = process.env.HARNESS ?? 'http://localhost:5199'
const query = process.env.QUERY ?? ''

/** Our page: the same four quadrants on a canvas (the backdrop the glass draws from), and the dialog the harness page opens. */
function oursPage(query) {
  const q = new URLSearchParams(query)
  const empty = q.get('empty') === '1'
  const alert = q.get('alert') === '1'
  const bg = q.get('bg') ? '#' + q.get('bg') : '#fff'
  const options = { alert, backdrop: 'scene' }
  for (const name of ['dim', 'tint', 'blur']) if (q.get(name) !== null) options[name] = Number(q.get(name))
  const body = empty
    ? `<div style="height:${Number(q.get('h') ?? 120)}px"></div>`
    : `<h2 data-glass-dialog-title>Rename Board</h2>
       <p data-glass-dialog-description>Everyone on the team will see the new name.</p>
       <div data-glass-dialog-footer><button data-glass-dialog-close>Cancel</button><button data-glass-dialog-close data-variant="solid">Save</button></div>`
  return `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"></head>
<body style="margin:0;background:${bg};font-family:ui-sans-serif,system-ui,sans-serif,'Apple Color Emoji','Segoe UI Emoji','Segoe UI Symbol','Noto Color Emoji';line-height:1.5">
<canvas id="scene" style="position:absolute;left:0;top:0;width:800px;height:600px"></canvas>
<button id="trigger" style="position:absolute;left:0;top:0;width:10px;height:10px;padding:0;border:0;opacity:0"></button>
<dialog id="dialog">${body}</dialog>
<script type="module">
  import { createDialog } from '/core.mjs'
  const scene = document.getElementById('scene')
  // One canvas pixel to a device pixel, as the page behind theirs is painted.
  const dpr = window.devicePixelRatio
  scene.width = 800 * dpr
  scene.height = 600 * dpr
  const ctx = scene.getContext('2d')
  ctx.scale(dpr, dpr)
  for (const [x, y, colour] of [[0, 0, '#ff0000'], [400, 0, '#00ff00'], [0, 300, '#0000ff'], [400, 300, '#ffff00']]) {
    ctx.fillStyle = colour
    ctx.fillRect(x, y, 400, 300)
  }
  const options = ${JSON.stringify(options)}
  options.backdrop = scene
  // Opened by a click on a button, as a visitor opens one: focus then moves without a ring, as it does for them.
  const dialog = createDialog(document.getElementById('dialog'), options)
  document.getElementById('trigger').addEventListener('click', () => dialog.show(), { once: true })
</script></body></html>`
}

const browser = await chromium.launch()
const page = await browser.newPage({
  viewport: { width: 800, height: 600 },
  deviceScaleFactor: Number(dpr),
  colorScheme: scheme,
})
const logs = []
page.on('console', (m) => logs.push(m.type() + ' ' + m.text()))
page.on('pageerror', (e) => logs.push('pageerror ' + e.message))
await page.addInitScript(() => {
  const names = new WeakMap()
  const values = {}
  window.__uniforms = values
  const P = WebGL2RenderingContext.prototype
  const gul = P.getUniformLocation
  P.getUniformLocation = function (program, name) {
    const loc = gul.call(this, program, name)
    if (loc) names.set(loc, name)
    return loc
  }
  for (const fn of [
    'uniform1f',
    'uniform2f',
    'uniform3f',
    'uniform4f',
    'uniform1i',
    'uniform1fv',
    'uniform2fv',
    'uniform3fv',
    'uniform4fv',
  ]) {
    const orig = P[fn]
    P[fn] = function (loc, ...v) {
      const n = loc && names.get(loc)
      if (n) values[n] = v.length === 1 && (ArrayBuffer.isView(v[0]) || Array.isArray(v[0])) ? Array.from(v[0]) : v
      return orig.call(this, loc, ...v)
    }
  }
})
if (who === 'theirs') {
  await page.goto(HARNESS + '/dialog.html' + query)
} else {
  await page.route(ORIGIN + '/core.mjs', (r) =>
    r.fulfill({ path: ROOT + '/packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await page.route(ORIGIN + '/glass.css', (r) =>
    r.fulfill({ path: ROOT + '/packages/core/glass.css', contentType: 'text/css' }),
  )
  await page.route(ORIGIN + '/', (r) => r.fulfill({ contentType: 'text/html', body: oursPage(query) }))
  await page.goto(ORIGIN + '/')
  await page.mouse.click(5, 5)
}
await page.waitForTimeout(1500)
// Its way in is a spring: on a busy machine it ends later than it should.
await page.waitForFunction(() => document.getAnimations().length === 0, null, { timeout: 30000 })
await page.waitForTimeout(500)
const box = await page.evaluate(() => {
  const el = document.querySelector('dialog, [data-glass-host]')
  const r = el?.getBoundingClientRect()
  return { pane: r && r.toJSON(), uniforms: window.__uniforms }
})
// The pane and the room its shadow takes, cut out of the window: 600 x 380 at 100, 140.
await page.screenshot({ path: out + '.png', clip: { x: 100, y: 140, width: 600, height: 380 } })
writeFileSync(out + '.json', JSON.stringify(box, null, 1))
console.log(
  JSON.stringify({
    pane: box.pane,
    logs: logs.filter((l) => !l.startsWith('debug') && !l.includes('DevTools') && !l.includes('GPU stall')),
  }),
)
await browser.close()
