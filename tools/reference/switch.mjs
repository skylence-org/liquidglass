// Records a switch on Playwright's clock (16 ms frames, the same in both pages): every Lens block
// its glass shader is given, frame by frame, and a picture of its canvas at the end.
//
//   node switch.mjs <theirs|ours> <sequence> <out> [dpr] [light|dark]
//
// theirs: Liquid Glass UI's Switch from the harness (HARNESS=, default http://localhost:5199,
//         its switch.html). ours: createSwitch from packages/core/dist (npm run build first).
// sequence: rest | press (held down on the knob until it rests) | drag (pressed on the knob, dragged
//           half its travel right over 304 ms and held 208 ms: mid-drag) | toggle (a click, then
//           1.5 s) | release (the drag, let go, then 1.5 s).
// Environment: CHECKED=1 (starts on), SIZE (sm | md | lg), COLOR (the track's colour while on).
// Writes <out>.json (the frames) and <out>.png (the switch's canvas, 40, 40 in the page).
// Their shader takes its uniforms as one std140 block (bufferSubData), so dump.mjs sees none of
// them: this reads the block back by the offsets the program reports for each member.
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const [who, sequence, out, dpr = '1', scheme = 'light'] = process.argv.slice(2)
const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '')
const ORIGIN = 'https://liquidglass.test'
const HARNESS = process.env.HARNESS ?? 'http://localhost:5199'
const checked = process.env.CHECKED === '1'
const size = process.env.SIZE ?? 'md'
const color = process.env.COLOR
const unit = { sm: 22, md: 28, lg: 36 }[size] / 60
// The canvas: 60 units beside the track, 50 above and 130 below; the track 137 x 60, the knob 81 wide.
const canvas = { x: 40, y: 40, width: 257 * unit, height: 240 * unit }
const knob = { x: canvas.x + (checked ? 60 + 4.5 + 47 + 40.5 : 60 + 4.5 + 40.5) * unit, y: canvas.y + 80 * unit }
const travel = 47 * unit

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 800, height: 600 }, deviceScaleFactor: Number(dpr) })
const logs = []
page.on('console', (m) => logs.push(m.type() + ' ' + m.text()))
page.on('pageerror', (e) => logs.push('pageerror ' + e.message))
await page.addInitScript(() => {
  const VEC = {
    uSize: 2,
    uCenter: 2,
    uStretch: 2,
    uHalf: 2,
    uShift: 2,
    uLightDir: 2,
    uSurface: 3,
    uFrostCenter: 3,
    uFrostEdge: 3,
    uLight: 4,
  }
  const layouts = new WeakMap()
  let current = null
  let block = null
  window.__lens = { frames: [], blocks: [], draws: 0 }
  const P = WebGL2RenderingContext.prototype
  const indices = P.getUniformIndices
  P.getUniformIndices = function (program, names) {
    const result = indices.call(this, program, names)
    if (names.includes('uHalf') && result) {
      const offsets = this.getActiveUniforms(program, result, this.UNIFORM_OFFSET)
      layouts.set(
        program,
        names.map((name, i) => [name, offsets[i] / 4, VEC[name] ?? 1]),
      )
    }
    return result
  }
  const use = P.useProgram
  P.useProgram = function (program) {
    current = program
    return use.call(this, program)
  }
  const sub = P.bufferSubData
  P.bufferSubData = function (target, offset, data, ...rest) {
    if (target === this.UNIFORM_BUFFER && offset === 0 && data instanceof Float32Array) block = Float32Array.from(data)
    return sub.call(this, target, offset, data, ...rest)
  }
  const draw = P.drawArrays
  P.drawArrays = function (...args) {
    const layout = current && layouts.get(current)
    if (layout && block) {
      const viewport = Array.from(this.getParameter(this.VIEWPORT))
      const values = Object.fromEntries(
        layout.map(([name, at, n]) => [name, n === 1 ? block[at] : Array.from(block.subarray(at, at + n))]),
      )
      window.__lens.blocks.push({ viewport, values })
      window.__lens.last = { viewport, values }
      window.__lens.draws++
    }
    return draw.apply(this, args)
  }
})

await page.clock.install()
if (who === 'theirs') {
  const q = new URLSearchParams({
    size,
    theme: scheme,
    ...(checked ? { checked: '1' } : {}),
    ...(color ? { color } : {}),
  })
  await page.goto(`${HARNESS}/switch.html?${q}`)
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
      body: `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"></head><body style="margin:0">
<span data-theme="${scheme}" style="position:absolute;left:${canvas.x + 60 * unit}px;top:${canvas.y + 50 * unit}px">
<span id="switch" data-glass-switch data-size="${size}"><input type="checkbox" role="switch"${checked ? ' checked' : ''}></span></span>
<script type="module">
  import { createSwitch } from '/core.mjs'
  createSwitch(document.getElementById('switch')${color ? `, { color: '${color}' }` : ''})
</script></body></html>`,
    }),
  )
  await page.goto(`${ORIGIN}/`)
}
await page.waitForTimeout(1500)
await page.waitForFunction(() => window.__lens.draws > 0)
await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000)
await page.clock.runFor(500)
const first = await page.evaluate(() => {
  window.__lens.blocks = []
  return window.__lens.last
})

const frames = []
const step = async (label) => {
  await page.clock.runFor(16)
  frames.push(
    await page.evaluate((label) => {
      const blocks = window.__lens.blocks
      window.__lens.blocks = []
      return { t: performance.now(), label, blocks }
    }, label),
  )
}
const run = async (ms, label) => {
  for (let at = 0; at < ms; at += 16) await step(label)
}
const drag = async () => {
  await page.mouse.move(knob.x, knob.y)
  await page.mouse.down()
  for (let i = 1; i <= 19; i++) {
    await page.mouse.move(knob.x + ((checked ? -travel : travel) / 2) * (i / 19), knob.y)
    await step('drag')
  }
  await run(208, 'hold')
}
if (sequence === 'rest') await run(160, 'rest')
if (sequence === 'press') {
  await page.mouse.move(knob.x, knob.y)
  await page.mouse.down()
  await run(1200, 'press')
}
if (sequence === 'drag') await drag()
if (sequence === 'release') {
  await drag()
  await page.mouse.up()
  await run(1500, 'release')
}
if (sequence === 'toggle') {
  await page.mouse.move(knob.x, knob.y)
  await page.mouse.down()
  await step('down')
  await page.mouse.up()
  await run(1500, 'toggle')
}
await page.screenshot({ path: `${out}.png`, clip: canvas })
const state = await page.evaluate(() => {
  const input = document.querySelector('input[role="switch"], button[role="switch"], [role="switch"]')
  return input ? (input.getAttribute('aria-checked') ?? String(input.checked)) : null
})
writeFileSync(
  `${out}.json`,
  JSON.stringify({ who, sequence, dpr: Number(dpr), scheme, size, checked, state, first, frames }),
)
const drawn = frames.filter((f) => f.blocks.length > 0)
console.log(JSON.stringify({ frames: frames.length, drawn: drawn.length, state, logs: logs.slice(0, 5) }))
await browser.close()
