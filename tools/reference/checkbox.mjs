// Records a checkbox on Playwright's clock (16 ms frames, the same in both pages): every Lens block
// its glass shader is given, frame by frame, and a picture of its canvas at the end.
//
//   node checkbox.mjs <theirs|ours> <sequence> <out> [dpr] [light|dark]
//
// theirs: Liquid Glass UI's Checkbox from the harness (HARNESS=, default http://localhost:5199,
//         its checkbox.html). ours: createCheckbox from packages/core/dist (npm run build first).
// sequence: rest | press (held down on the box until it rests) | toggle (a click, then 1.5 s) |
//           key (Space down and up on the focused box, then 1.5 s).
// Environment: CHECKED=1 (starts checked), SIZE (sm | md | lg), SHAPE (rounded | circle), COLOR.
// Writes <out>.json (the frames) and <out>.png (the checkbox's canvas, 40, 40 in the page).
// Their shader takes its uniforms as one std140 block (bufferSubData): this reads the block back by
// the offsets the program reports for each member, as switch.mjs does.
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const [who, sequence, out, dpr = '1', scheme = 'light'] = process.argv.slice(2)
const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '')
const ORIGIN = 'https://liquidglass.test'
const HARNESS = process.env.HARNESS ?? 'http://localhost:5199'
const checked = process.env.CHECKED === '1'
const size = process.env.SIZE ?? 'md'
const shape = process.env.SHAPE ?? 'rounded'
const color = process.env.COLOR
const unit = { sm: 18, md: 22, lg: 28 }[size] / 100
// The canvas: 40 units beside and above the 100-unit box, 120 below.
const canvas = { x: 40, y: 40, width: 180 * unit, height: 260 * unit }
const box = { x: canvas.x + 90 * unit, y: canvas.y + 90 * unit }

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
    ...(shape === 'circle' ? { shape } : {}),
    ...(checked ? { checked: '1' } : {}),
    ...(color ? { color } : {}),
  })
  await page.goto(`${HARNESS}/checkbox.html?${q}`)
} else {
  await page.route(`${ORIGIN}/glass.css`, (r) =>
    r.fulfill({ path: `${ROOT}/packages/core/glass.css`, contentType: 'text/css' }),
  )
  await page.route(`${ORIGIN}/core.mjs`, (r) =>
    r.fulfill({ path: `${ROOT}/packages/core/dist/index.mjs`, contentType: 'text/javascript' }),
  )
  const options = { size, ...(shape === 'circle' ? { shape } : {}), ...(color ? { color } : {}) }
  await page.route(`${ORIGIN}/`, (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"></head><body style="margin:0">
<span data-theme="${scheme}" style="display:flex;position:absolute;left:${canvas.x + 40 * unit}px;top:${canvas.y + 40 * unit}px">
<span id="checkbox" data-glass-checkbox><input type="checkbox"${checked ? ' checked' : ''}></span></span>
<script type="module">
  import { createCheckbox } from '/core.mjs'
  createCheckbox(document.getElementById('checkbox'), ${JSON.stringify(options)})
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
if (sequence === 'rest') await run(160, 'rest')
if (sequence === 'press') {
  await page.mouse.move(box.x, box.y)
  await page.mouse.down()
  await run(1200, 'press')
}
if (sequence === 'toggle') {
  await page.mouse.move(box.x, box.y)
  await page.mouse.down()
  await step('down')
  await page.mouse.up()
  await run(1500, 'toggle')
}
if (sequence === 'set') {
  await page.evaluate(() => {
    const input = document.querySelector('input[type="checkbox"]')
    input.checked = !input.checked
  })
  await run(1500, 'set')
}
if (sequence === 'key') {
  await page.focus('[role="checkbox"], input[type="checkbox"]')
  await page.keyboard.down(' ')
  await step('down')
  await page.keyboard.up(' ')
  await run(1500, 'key')
}
await page.screenshot({ path: `${out}.png`, clip: canvas })
const state = await page.evaluate(() => {
  const input = document.querySelector('input[type="checkbox"]:not([aria-hidden="true"]), [role="checkbox"]')
  return input
    ? (input.getAttribute('aria-checked') ?? input.getAttribute('data-state') ?? String(input.checked))
    : null
})
writeFileSync(
  `${out}.json`,
  JSON.stringify({ who, sequence, dpr: Number(dpr), scheme, size, shape, checked, state, first, frames }),
)
const drawn = frames.filter((f) => f.blocks.length > 0)
console.log(JSON.stringify({ frames: frames.length, drawn: drawn.length, state, logs: logs.slice(0, 5) }))
await browser.close()
