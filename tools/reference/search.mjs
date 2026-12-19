// Records a search field on Playwright's clock (16 ms frames, the same in both pages): every uniform
// its glass shader is given, frame by frame, the droplets' own elements (--glass-drop-*), the host's
// height and a picture of the field at the end.
//
//   node search.mjs <theirs|ours> <sequence> <out> [dpr] [light|dark]
//
// theirs: Liquid Glass UI's GlassSearch from the harness (HARNESS=, default http://localhost:5199, its
//         search.html). ours: not recorded here: packages/core/e2e/search-glass.spec.ts draws ours over the same
//         scene and compares it to the pictures made here.
// sequence: rest | apart (focus, then 3 s: the layers bud off) | type (focus, "no" typed, 2 s) |
//           close (typed, then Escape, 2 s) | layer (apart, then a press on the second droplet, 2 s) |
//           press (the field pressed 60 px right of its start, held 600 ms)
// Environment: LAYERS (2 to 4, default 3), W (the field's width, default 320), AFTER (ms before the
// layers bud off, default theirs' 2000), BG (the page colour, hex without #), BARE=1 (the field's own content
// hidden: the picture is the glass alone).
// Writes <out>.json (the frames) and <out>.png (the field's surroundings, 400 x 400 at the page's corner).
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const [who, sequence, out, dpr = '1', scheme = 'light'] = process.argv.slice(2)
const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '')
const ORIGIN = 'https://liquidglass.test'
const HARNESS = process.env.HARNESS ?? 'http://localhost:5199'
const layers = Number(process.env.LAYERS ?? 3)
const width = Number(process.env.W ?? 320)
const after = process.env.AFTER
const bg = process.env.BG
const bare = process.env.BARE === '1'
const field = { x: 40, y: 120, width, height: 48 }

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
  // Every uniform each program was last given, by name, and how often the glass was drawn.
  const names = new WeakMap()
  const programs = new Map()
  let current = null
  window.__glass = { draws: 0, frames: [] }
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
      window.__glass.draws++
      window.__glass.frames.push(structuredClone(values))
    }
    return draw.apply(this, args)
  }
})

await page.clock.install()
if (who === 'theirs') {
  const q = new URLSearchParams({ x: String(field.x), y: String(field.y), w: String(width), layers: String(layers) })
  if (after !== undefined) q.set('after', after)
  if (bg !== undefined) q.set('bg', bg)
  await page.goto(`${HARNESS}/search.html?${q}`)
} else {
  throw new Error('ours: not written yet')
}
await page.waitForTimeout(1500)
if (bare) {
  await page.addStyleTag({
    content:
      '[data-glass-host] *{color:transparent!important;caret-color:transparent!important;text-shadow:none!important}[data-glass-fallback]{display:none!important}',
  })
}
await page.waitForFunction(() => window.__glass.draws > 0)
await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000)
await page.clock.runFor(500)

const frames = []
const step = async (label) => {
  await page.clock.runFor(16)
  frames.push(
    await page.evaluate((label) => {
      const host = document.querySelector('[data-glass-host]')
      const canvas = host?.querySelector('canvas')
      const drawn = window.__glass.frames
      window.__glass.frames = []
      const style = (el) =>
        ['--glass-drop-x', '--glass-drop-size', '--glass-drop-out'].map((p) => el.style.getPropertyValue(p))
      return {
        t: performance.now(),
        label,
        height: host ? host.getBoundingClientRect().height : null,
        canvas: canvas ? canvas.getAttribute('style') : null,
        tone: host?.dataset.glassTone ?? null,
        drops: [...(host?.querySelectorAll('[data-glass-drop]') ?? [])].map(style),
        values: drawn.at(-1) ?? null,
        draws: drawn.length,
      }
    }, label),
  )
}
const run = async (ms, label) => {
  for (let at = 0; at < ms; at += 16) await step(label)
}
const focus = () => page.focus('input')
if (sequence === 'rest') await run(160, 'rest')
if (sequence === 'apart' || sequence === 'layer') {
  await focus()
  await run(3000, 'apart')
}
if (sequence === 'layer') {
  const [a, b] = await page.evaluate(() => {
    const el = document.querySelectorAll('[data-glass-drop]')[1].getBoundingClientRect()
    return [el.x + el.width / 2, el.y + el.height / 2]
  })
  await page.mouse.move(a, b)
  await page.mouse.down()
  await step('down')
  await page.mouse.up()
  await run(2000, 'layer')
}
if (sequence === 'press') {
  await run(160, 'rest')
  await page.mouse.move(field.x + 60, field.y + 24)
  await page.mouse.down()
  await run(600, 'press')
}
if (sequence === 'type' || sequence === 'close') {
  await focus()
  await page.keyboard.type('no')
  await run(2000, 'type')
}
if (sequence === 'close') {
  await page.keyboard.press('Escape')
  await run(2000, 'close')
}
await page.screenshot({ path: `${out}.png`, clip: { x: 0, y: 0, width: 400, height: 400 } })
writeFileSync(out + '.json', JSON.stringify({ who, sequence, dpr: Number(dpr), scheme, layers, width, field, frames }))
const drawn = frames.filter((f) => f.draws > 0)
console.log(JSON.stringify({ frames: frames.length, drawn: drawn.length, logs: logs.slice(0, 5) }))
await browser.close()
