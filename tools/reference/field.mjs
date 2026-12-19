// Records, frame by frame, what their GlassInput sends to its glass shader while a scripted pointer
// hovers and presses it, on Playwright's clock (16 ms frames), and a picture of the page at the end.
//
//   node field.mjs <theirs|ours> <sequence> <out> [dpr] [light|dark]
//
// theirs: Liquid Glass UI's GlassInput from the harness (HARNESS=, default http://localhost:5199,
//         its input.html). ours: createGlass(element, { kind: 'field', ... }) from packages/core/dist
//         (npm run build first), over the same scene.
// sequence: rest | hover (the mouse moves onto the field, 1 s) | press (hover, then held 1.5 s) |
//           click (a press and a release, then 1 s) | focus (the field is focused by a key, 1 s).
// Environment: SIZE (sm | md | lg), BG (the page's colour, hex), VALUE (text in the field),
//              AT=x,y (where the pointer goes, in the page; default 30 px right of the centre).
// Writes <out>.json (the uniforms of every frame) and <out>.png (the page's 400 x 150 around the field).
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const [who, sequence, out, dpr = '1', scheme = 'light'] = process.argv.slice(2)
const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '')
const ORIGIN = 'https://liquidglass.test'
const HARNESS = process.env.HARNESS ?? 'http://localhost:5199'
const size = process.env.SIZE ?? 'md'
const bg = process.env.BG ?? 'ffffff'
const value = process.env.VALUE
const height = { sm: 32, md: 40, lg: 48 }[size]
const field = { x: 40, y: 160, width: 288, height }
/** What the pictures show: the field and the room of its shadow, over the four squares. */
const CLIP = { x: 0, y: 130, width: 400, height: 150 }
const [px, py] = (process.env.AT ?? `${field.x + field.width / 2 + 30},${field.y + field.height / 2 - 4}`)
  .split(',')
  .map(Number)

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
  const programs = new Map()
  let current = null
  window.__glass = { values: null, draws: 0 }
  const P = WebGL2RenderingContext.prototype
  const gul = P.getUniformLocation
  P.getUniformLocation = function (program, name) {
    const loc = gul.call(this, program, name)
    if (loc) names.set(loc, { program, name })
    return loc
  }
  const use = P.useProgram
  P.useProgram = function (program) {
    current = program
    return use.call(this, program)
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
      if (n) {
        if (!programs.has(n.program)) programs.set(n.program, {})
        programs.get(n.program)[n.name] =
          v.length === 1 && (ArrayBuffer.isView(v[0]) || Array.isArray(v[0])) ? Array.from(v[0]) : v
      }
      return orig.call(this, loc, ...v)
    }
  }
  const draw = P.drawArrays
  P.drawArrays = function (...args) {
    const values = programs.get(current)
    if (values && 'uHalf' in values) {
      window.__glass.values = structuredClone(values)
      window.__glass.draws++
    }
    return draw.apply(this, args)
  }
})

await page.clock.install()
if (who === 'theirs') {
  await page.goto(
    `${HARNESS}/input.html?x=${field.x}&y=${field.y}&size=${size}&bg=${bg}${value === undefined ? '' : '&value=' + encodeURIComponent(value)}`,
  )
} else {
  await page.route(`${ORIGIN}/glass.css`, (r) =>
    r.fulfill({ path: `${ROOT}/packages/core/glass.css`, contentType: 'text/css' }),
  )
  await page.route(`${ORIGIN}/core.mjs`, (r) =>
    r.fulfill({ path: `${ROOT}/packages/core/dist/index.mjs`, contentType: 'text/javascript' }),
  )
  await page.route(`${ORIGIN}/`, (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html style="background:#${bg}"><head><link rel="stylesheet" href="/glass.css"></head><body style="margin:0;background:#${bg};font-family:ui-sans-serif,system-ui,sans-serif,'Apple Color Emoji','Segoe UI Emoji','Segoe UI Symbol','Noto Color Emoji';line-height:1.5;-webkit-text-size-adjust:100%">
<canvas id="scene" width="${400 * Number(dpr)}" height="${400 * Number(dpr)}" style="position:absolute;left:0;top:0;width:400px;height:400px"></canvas>
<div style="position:absolute;left:${field.x}px;top:${field.y}px"><div id="field"><input aria-label="Email" placeholder="Email"${value === undefined ? '' : ' value=' + JSON.stringify(value)}><button type="button" data-glass-clear aria-label="Clear"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg></button></div></div>
<script type="module">
  import { createInput } from '/core.mjs'
  const ctx = document.getElementById('scene').getContext('2d')
  ctx.scale(${Number(dpr)}, ${Number(dpr)})
  for (const [x, y, c] of [[0, 0, '#ff0000'], [200, 0, '#00ff00'], [0, 200, '#0000ff'], [200, 200, '#ffff00']]) {
    ctx.fillStyle = c
    ctx.fillRect(x, y, 200, 200)
  }
  createInput(document.getElementById('field'), { size: '${size}', backdrop: document.getElementById('scene') })
<\/script></body></html>`,
    }),
  )
  await page.goto(`${ORIGIN}/`)
}
await page.waitForTimeout(1500)
await page.waitForFunction(() => window.__glass.draws > 0)
const start = await page.evaluate(() => Date.now())
await page.clock.pauseAt(start + 1000)

const frames = []
const snap = async (label) =>
  frames.push(
    await page.evaluate((label) => {
      const host = document.querySelector('[data-glass-host], [data-glass-field]')
      const canvas = host?.querySelector('canvas')
      return {
        t: performance.now(),
        label,
        draws: window.__glass.draws,
        scale: host?.style.scale ?? '',
        translate: host?.style.translate ?? '',
        canvas: canvas ? canvas.getAttribute('style') : null,
        tone: host?.dataset.glassTone ?? null,
        values: window.__glass.values,
      }
    }, label),
  )
const run = async (ms, label) => {
  for (let at = 0; at < ms; at += 16) {
    await page.clock.runFor(16)
    await snap(label)
  }
}
await snap('rest')
const steps = {
  rest: [['run', 480, 'rest']],
  hover: [['move'], ['run', 1008, 'hover']],
  press: [['move'], ['run', 304, 'hover'], ['down'], ['run', 1504, 'press']],
  click: [['move'], ['run', 304, 'hover'], ['down'], ['run', 96, 'press'], ['up'], ['run', 1008, 'release']],
  focus: [
    ['key', 'Tab'],
    ['run', 1008, 'focus'],
  ],
}[sequence]
for (const [what, ms, label] of steps) {
  if (what === 'move') await page.mouse.move(px, py)
  if (what === 'down') await page.mouse.down()
  if (what === 'up') await page.mouse.up()
  if (what === 'key') await page.keyboard.press(ms)
  if (what === 'run') await run(ms, label)
}
writeFileSync(out + '.json', JSON.stringify({ who, sequence, field, px, py, dpr, bg, frames, logs }))
await page.screenshot({ path: out + '.png', clip: CLIP })
const last = frames.at(-1)
console.log(
  JSON.stringify({
    frames: frames.length,
    draws: last.draws,
    scale: last.scale,
    canvas: last.canvas,
    tone: last.tone,
    logs: logs.slice(0, 5),
  }),
)
await browser.close()
