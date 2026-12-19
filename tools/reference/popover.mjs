// Takes Liquid Glass UI's Popover from the harness (popover.html) or ours, open over four quadrants of 400 x 300 in the
// 800 x 600 window, once its way in has settled.
//
//   node popover.mjs <theirs|ours> <out> [dpr] [light|dark]
//
// theirs: HARNESS= (default http://localhost:5199) /popover.html, with the query in QUERY (?empty=1 is a 120 px spacer
// where the words and buttons go, ?over=edge|center, ?side=top|bottom, ?bg=1c1c1e the page colour, ?x=, ?y= where the
// trigger stands). ours: createPopover from packages/core/dist over the same page (npm run build first); TRIGGER=w,h
// is the size of the trigger it lies against (their button's, 48 high, as theirs measured it). Writes <out>.png (the
// popover and the room its shadow takes, 440 x 300 at 180, 150 in the window) and <out>.json (the popover's box, their
// trigger's, and every uniform the glass shader was last given, by name).
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const [who, out, dpr = '1', scheme = 'light'] = process.argv.slice(2)
const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '')
const ORIGIN = 'https://liquidglass.test'
const HARNESS = process.env.HARNESS ?? 'http://localhost:5199'
const query = process.env.QUERY ?? ''
const [triggerWidth, triggerHeight] = (process.env.TRIGGER ?? '132,48').split(',').map(Number)

/** Our page: the same four quadrants on a canvas (the backdrop the glass draws from), and the popover the harness page opens. */
function oursPage(query) {
  const q = new URLSearchParams(query)
  const empty = q.get('empty') === '1'
  const bg = q.get('bg') ? '#' + q.get('bg') : '#fff'
  const x = Number(q.get('x') ?? 300)
  const y = Number(q.get('y') ?? 200)
  const options = { over: q.get('over') ?? 'edge', side: q.get('side') ?? 'bottom', sideOffset: 0 }
  const body = empty
    ? '<div style="height:120px"></div>'
    : `<h2 data-glass-popover-title>Remind me</h2>
       <p data-glass-popover-description>Pick a time.</p>
       <button data-glass-popover-close>In an hour</button>
       <button data-glass-popover-close data-variant="solid">Tomorrow morning</button>`
  return `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"></head>
<body style="margin:0;background:${bg};font-family:ui-sans-serif,system-ui,sans-serif,'Apple Color Emoji','Segoe UI Emoji','Segoe UI Symbol','Noto Color Emoji';line-height:1.5">
<canvas id="scene" style="position:absolute;left:0;top:0;width:800px;height:600px"></canvas>
<button id="trigger" style="position:absolute;left:${x}px;top:${y}px;width:${triggerWidth}px;height:${triggerHeight}px;padding:0;border:0;opacity:0"></button>
<div id="popover">${body}</div>
<script type="module">
  import { createPopover } from '/core.mjs'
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
  // TIER= css or svg: the material over arbitrary content, no backdrop; else the webgl2 tier from the quadrants.
  const tier = ${JSON.stringify(process.env.TIER ?? '')}
  if (tier === '') options.backdrop = scene
  else options.tier = tier
  options.trigger = document.getElementById('trigger')
  // Opened by a click on its trigger, as a visitor opens one.
  createPopover(document.getElementById('popover'), options)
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
  await page.goto(HARNESS + '/popover.html' + query)
} else {
  await page.route(ORIGIN + '/core.mjs', (r) =>
    r.fulfill({ path: ROOT + '/packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await page.route(ORIGIN + '/glass.css', (r) =>
    r.fulfill({ path: ROOT + '/packages/core/glass.css', contentType: 'text/css' }),
  )
  await page.route(ORIGIN + '/', (r) => r.fulfill({ contentType: 'text/html', body: oursPage(query) }))
  await page.goto(ORIGIN + '/')
  await page.click('#trigger', { force: true })
}
await page.waitForTimeout(1500)
// Its way in is a spring: on a busy machine it ends later than it should.
await page.waitForFunction(() => document.getAnimations().length === 0, null, { timeout: 30000 })
await page.waitForTimeout(500)
const box = await page.evaluate(() => {
  const pop =
    document.querySelector('[data-glass-popup], [data-glass-popover]') ?? document.querySelector('[role=dialog]')
  const trigger = document.querySelector('[data-glass-host], #trigger')
  return {
    pane: pop?.getBoundingClientRect().toJSON(),
    trigger: trigger?.getBoundingClientRect().toJSON(),
    uniforms: window.__uniforms,
  }
})
await page.screenshot({ path: out + '.png', clip: { x: 180, y: 150, width: 440, height: 300 } })
writeFileSync(out + '.json', JSON.stringify(box, null, 1))
console.log(
  JSON.stringify({
    pane: box.pane,
    trigger: box.trigger,
    logs: logs.filter((l) => !l.startsWith('debug') && !l.includes('DevTools') && !l.includes('GPU stall')),
  }),
)
await browser.close()
