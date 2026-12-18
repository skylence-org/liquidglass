// Records a slider on Playwright's clock (16 ms frames, the same in both pages): every Lens block
// its glass shader is given, frame by frame, and a picture of its canvas at the end.
//
//   node slider.mjs <theirs|ours> <sequence> <out> [dpr] [light|dark]
//
// theirs: Liquid Glass UI's RangeSlider from the harness (HARNESS=, default http://localhost:5199,
//         its slider.html). ours: createSlider from packages/core/dist (npm run build first).
// sequence: rest | press (held down on the thumb until it rests) | drag (pressed on the thumb,
//           dragged 60 px right over 304 ms and held 208 ms: mid-drag) | release (the drag, let
//           go, then 1.5 s) | jump (a press on the track 80 px right of the thumb, held 1 s) |
//           key (the input focused, PageUp, then 1.5 s) | arrow (focused, ArrowRight x3, 1.5 s).
// Environment: W (track px, default 320), VALUE (default 50), SIZE (sm | md | lg | xl), COLOR,
// FROST (restFrost), SCALE (lensScale).
// Writes <out>.json (the frames) and <out>.png (the slider's canvas, 40, 40 in the page).
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const [who, sequence, out, dpr = '1', scheme = 'light'] = process.argv.slice(2)
const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '')
const ORIGIN = 'https://liquidglass.test'
const HARNESS = process.env.HARNESS ?? 'http://localhost:5199'
const w = Number(process.env.W ?? 320)
const value = Number(process.env.VALUE ?? 50)
const size = process.env.SIZE ?? 'md'
const color = process.env.COLOR
const frost = process.env.FROST
const scale = process.env.SCALE
const unit = { sm: 8, md: 12, lg: 18, xl: 26 }[size] / 32
const areaH = 68 * unit + 8
// The canvas: 80 units beside the track, 80 above its middle and 220 below.
const canvas = { x: 40, y: 40, width: w + 160 * unit, height: 300 * unit }
const length = w / unit
const thumb = {
  x: canvas.x + (80 + Math.min(length - 66, Math.max(66, (value / 100) * length))) * unit,
  y: canvas.y + 80 * unit,
}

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
    w: String(w),
    value: String(value),
    ...(color ? { color } : {}),
    ...(frost ? { frost } : {}),
    ...(scale ? { scale } : {}),
  })
  await page.goto(`${HARNESS}/slider.html?${q}`)
} else {
  const options = {
    ...(color ? { color } : {}),
    ...(frost ? { restFrost: Number(frost) } : {}),
    ...(scale ? { lensScale: Number(scale) } : {}),
  }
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
<div data-theme="${scheme}" style="position:absolute;left:${canvas.x + 80 * unit}px;top:${canvas.y + 80 * unit - areaH / 2}px;width:${w}px">
<span id="slider" data-glass-slider data-glass-size="${size}" style="width:${w}px"><input type="range" value="${value}"></span></div>
<script type="module">
  import { createSlider } from '/core.mjs'
  createSlider(document.getElementById('slider'), ${JSON.stringify(options)})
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
  await page.mouse.move(thumb.x, thumb.y)
  await page.mouse.down()
  for (let i = 1; i <= 19; i++) {
    await page.mouse.move(thumb.x + 60 * (i / 19), thumb.y)
    await step('drag')
  }
  await run(208, 'hold')
}
const focus = () => page.evaluate(() => document.querySelector('input[type="range"]')?.focus())
if (sequence === 'rest') await run(160, 'rest')
if (sequence === 'press') {
  await page.mouse.move(thumb.x, thumb.y)
  await page.mouse.down()
  await run(1200, 'press')
}
if (sequence === 'drag') await drag()
if (sequence === 'release') {
  await drag()
  await page.mouse.up()
  await run(1500, 'release')
}
if (sequence === 'jump') {
  await page.mouse.move(thumb.x + 80, thumb.y)
  await page.mouse.down()
  await run(1000, 'jump')
}
if (sequence === 'key' || sequence === 'arrow') {
  await focus()
  await run(160, 'focus')
  for (const key of sequence === 'key' ? ['PageUp'] : ['ArrowRight', 'ArrowRight', 'ArrowRight']) {
    await page.keyboard.press(key)
    await step(key)
  }
  await run(1500, 'settle')
}
await page.screenshot({ path: `${out}.png`, clip: canvas })
const state = await page.evaluate(() => {
  const input = document.querySelector('input[type="range"]')
  return input ? input.value : null
})
writeFileSync(
  `${out}.json`,
  JSON.stringify({ who, sequence, dpr: Number(dpr), scheme, size, w, value, state, first, frames }),
)
const drawn = frames.filter((f) => f.blocks.length > 0)
console.log(JSON.stringify({ frames: frames.length, drawn: drawn.length, state, logs: logs.slice(0, 5) }))
await browser.close()
