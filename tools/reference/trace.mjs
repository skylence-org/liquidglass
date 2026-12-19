// Records, frame by frame, what a glass page sends to its glass shader while a scripted pointer
// hovers and presses it, on Playwright's clock so that every page steps the same 16 ms frames.
//
//   node trace.mjs <theirs|ours> <sequence> <out.json> [x] [y] [w] [h] [px] [py] [dpr]
//
// theirs: Liquid Glass UI's button glass from the harness (http://localhost:5199/button.html).
// ours:   createGlass(element, { backdrop, interactive: true }) over the same scene, from
//         packages/core/dist (npm run build first).
// sequence: hover-press | double | hover | press | reduced (hover-press under reduced motion) | pulse
//           (the glass's pulse, at rest) | pulse-hover (the same under the mouse; HOLD= seconds, default 1.2) |
//           drag (press, 40 px right over 300 ms, hold 200 ms, let go, 800 ms with the mouse moved
//           to where it is before each frame: the pull of a held button; the only sequence that
//           leaves theirs its pull, and gives ours `pull: true`)
// px, py: where the pointer goes, in the page (default: 30 px right of the glass's centre, 10 above).
// Environment: R (corner radius, px; default a pill), BG (the page's colour, hex without #), FILL
// (a CSS colour: tinted glass in that background colour, which ours draws without a backdrop),
// DRAG (how far the drag goes, `dx,dy` in px; default 40,0).
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const [who, sequence, out, ...rest] = process.argv.slice(2)
const [x = 80, y = 160, w = 240, h = 80] = rest.slice(0, 4).map(Number)
const px = rest[4] === undefined ? x + w / 2 + 30 : Number(rest[4])
const py = rest[5] === undefined ? y + h / 2 - 10 : Number(rest[5])
const dpr = Number(rest[6] ?? 1)
const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '')
const ORIGIN = 'https://liquidglass.test'
const radius = process.env.R === undefined ? 9999 : Number(process.env.R)
const bg = process.env.BG ?? 'ffffff'
const fill = process.env.FILL
// The seconds a pulse holds the glass swollen (ours: `glass.pulse(hold)`, theirs: `pulseHold`).
const hold = Number(process.env.HOLD ?? 1.2)
const pull = sequence === 'drag'
const [dragX, dragY] = (process.env.DRAG ?? '40,0').split(',').map(Number)

const browser = await chromium.launch()
const page = await browser.newPage({
  viewport: { width: 800, height: 600 },
  deviceScaleFactor: dpr,
  reducedMotion: sequence === 'reduced' ? 'reduce' : 'no-preference',
})
await page.addInitScript(() => {
  // Every uniform each program was last given, by name, and how often the glass was drawn.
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
      window.__glass.values = values
      window.__glass.draws++
    }
    return draw.apply(this, args)
  }
})

await page.clock.install()
if (who === 'theirs') {
  const r =
    (process.env.R === undefined ? '' : `&r=${process.env.R}`) + (sequence.startsWith('pulse') ? `&hold=${hold}` : '')
  const tinted = fill === undefined ? '' : `&material=tinted&fill=${encodeURIComponent(fill)}`
  await page.goto(
    `http://localhost:5199/button.html?x=${x}&y=${y}&w=${w}&h=${h}&bg=${bg}${pull ? '' : '&pull=0'}${r}${tinted}`,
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
      body: `<!doctype html><html style="background:#${bg}"><head><link rel="stylesheet" href="/glass.css"></head><body style="margin:0;background:#${bg}">
<canvas id="scene" width="400" height="400" style="position:absolute;left:0;top:0;width:400px;height:400px"></canvas>
<div data-glass-host id="glass" data-glass style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:${radius}px${fill === undefined ? '' : `;background:${fill}`}"></div>
<script type="module">
  import { createGlass } from '/core.mjs'
  const ctx = document.getElementById('scene').getContext('2d')
  for (const [x, y, c] of [[0, 0, '#ff0000'], [200, 0, '#00ff00'], [0, 200, '#0000ff'], [200, 200, '#ffff00']]) {
    ctx.fillStyle = c
    ctx.fillRect(x, y, 200, 200)
  }
  const glass = createGlass(document.getElementById('glass'), {
    ${fill === undefined ? "backdrop: document.getElementById('scene')," : "material: 'tinted',"}
    interactive: true,
    pull: ${pull},
  })
  window.__pulse = () => glass.pulse(${hold})
</script></body></html>`,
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
      const host = document.querySelector('[data-glass-host]')
      const canvas = host?.querySelector('canvas')
      return {
        t: performance.now(),
        label,
        draws: window.__glass.draws,
        translate: host?.style.translate ?? '',
        bend: host?.style.getPropertyValue('--glass-bend') ?? '',
        translate: host?.style.translate ?? '',
        canvas: canvas ? canvas.getAttribute('style') : null,
        tone: host?.dataset.glassTone ?? null,
        values: structuredClone(window.__glass.values),
      }
    }, label),
  )
// `still`: the mouse is moved to where it is before each frame. Glass that moves under a resting
// mouse (a pull swinging back) gets its pointerleave from the browser's own timer otherwise, on a
// frame that differs from run to run.
let mouse = { x: 0, y: 0 }
const run = async (ms, label, still = false) => {
  for (let at = 0; at < ms; at += 16) {
    if (still) await page.mouse.move(mouse.x, mouse.y)
    await page.clock.runFor(16)
    await snap(label)
  }
}

await snap('rest')
const steps = {
  'hover-press': [['move'], ['run', 304, 'hover'], ['down'], ['run', 304, 'press'], ['up'], ['run', 608, 'release']],
  reduced: [['move'], ['run', 304, 'hover'], ['down'], ['run', 304, 'press'], ['up'], ['run', 608, 'release']],
  double: [
    ['move'],
    ['run', 304, 'hover'],
    ['down'],
    ['run', 96, 'press'],
    ['up'],
    ['run', 64, 'between'],
    ['down'],
    ['run', 96, 'press 2'],
    ['up'],
    ['run', 608, 'release'],
  ],
  hover: [['move'], ['run', 2400, 'hover']],
  press: [['move'], ['run', 1200, 'hover'], ['down'], ['run', 2400, 'press']],
  drag: [['move'], ['down'], ['drag', 1, 304, 'drag'], ['run', 208, 'hold'], ['up'], ['still', 800, 'release']],
  pulse: [['pulse'], ['run', 1600, 'pulse']],
  'pulse-hover': [['move'], ['run', 1200, 'hover'], ['pulse'], ['run', 2400, 'pulse']],
}[sequence]
for (const [what, ms, label, more] of steps) {
  if (what === 'move') await page.mouse.move((mouse = { x: px, y: py }).x, py)
  if (what === 'down') await page.mouse.down()
  if (what === 'up') await page.mouse.up()
  if (what === 'pulse') await page.evaluate(() => window.__pulse())
  if (what === 'run' || what === 'still') await run(ms, label, what === 'still')
  // DRAG's way, `ms` times, over `label` ms, a step every 16 ms frame.
  if (what === 'drag') {
    const n = Math.round(label / 16)
    for (let i = 1; i <= n; i++) {
      mouse = { x: px + (dragX * ms * i) / n, y: py + (dragY * ms * i) / n }
      await page.mouse.move(mouse.x, mouse.y)
      await page.clock.runFor(16)
      await snap(more)
    }
  }
}
writeFileSync(out, JSON.stringify({ who, sequence, x, y, w, h, radius, bg, fill, px, py, dpr, hold, frames }))
const last = frames.at(-1)
console.log(
  JSON.stringify({ frames: frames.length, draws: last.draws, scale: last.scale, canvas: last.canvas, tone: last.tone }),
)
await browser.close()
