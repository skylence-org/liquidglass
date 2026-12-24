// Records a slide to confirm on Playwright's clock (16 ms frames, the same in both pages): every
// draw of the glass shader (its uniforms, by name, and its viewport), frame by frame, a picture of
// the canvas the thumb is drawn into, and the picture of the track it refracts.
//
//   node slide.mjs <theirs|ours> <sequence> <out> [dpr] [light|dark]
//
// theirs: Liquid Glass UI's GlassSlideToConfirm from the harness (HARNESS=, default
//         http://localhost:5199, its slide.html). ours: createSlideToConfirm from
//         packages/core/dist (npm run build first).
// sequence: rest | hover | focus (Tab) | key (Tab, Enter held, 3.2 s) | press (held on the thumb) | drag (held,
//           moved 120 px right over 12 frames, then held still) | success (dragged to the end over 12 frames,
//           then 3.2 s) | release (held, moved 120 px, let go, 1 s) | quick (dragged to the end over 12 frames and
//           let go there, with an action that is done at once, then 1.6 s).
// Environment: SIZE (sm | md | lg | xl), FILL=0 (a bare track), SETTLE (real ms before the picture, default
//         500: the thumb's colour is a CSS transition, which runs on the real clock), NOCANVAS=1 (the
//         glass's canvas hidden), ONLYCANVAS=1 (only the canvas, on a transparent page), HIDESTATUS=1,
//         SHOTS (for `quick`: ms after the release, `48,96`, at which a picture <out>-<ms>.png is taken too).
// Writes <out>.json (the frames), <out>.png (the page's top left 420 x 160) and <out>-back.png (the
// picture of the track the lens last read, where the page gives one).
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const [who, sequence, out, dpr = '1', scheme = 'light'] = process.argv.slice(2)
const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '')
const ORIGIN = 'https://liquidglass.test'
const HARNESS = process.env.HARNESS ?? 'http://localhost:5199'
const size = process.env.SIZE ?? 'md'
const fill = process.env.FILL !== '0'
const bg = scheme === 'dark' ? '000000' : 'ffffff'
// How long the action takes (ms): `quick` is done while the light of the press still fades.
const wait = sequence === 'quick' ? 0 : 600
const shots = (process.env.SHOTS ?? '').split(',').filter(Boolean).map(Number)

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
  const draws = []
  window.__glass = { draws, values }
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
  const draw = P.drawArrays
  P.drawArrays = function (...args) {
    if (values.uRefract !== undefined && values.uHalf !== undefined) {
      const viewport = Array.from(this.getParameter(this.VIEWPORT))
      draws.push({ viewport, values: JSON.parse(JSON.stringify(values)) })
    }
    return draw.apply(this, args)
  }
  // The last canvas uploaded as a texture: what the lens refracts.
  for (const fn of ['texImage2D', 'texSubImage2D']) {
    const orig = P[fn]
    P[fn] = function (...args) {
      const source = args.find((a) => a instanceof HTMLCanvasElement && a.width > 1)
      if (source) window.__glass.back = source
      return orig.apply(this, args)
    }
  }
})

await page.clock.install()
if (who === 'theirs') {
  await page.goto(`${HARNESS}/slide.html?size=${size}&bg=${bg}&wait=${wait}${fill ? '' : '&fill=0'}`)
} else {
  await page.route(`${ORIGIN}/glass.css`, (r) =>
    r.fulfill({ path: `${ROOT}/packages/core/glass.css`, contentType: 'text/css' }),
  )
  await page.route(`${ORIGIN}/core.mjs`, (r) =>
    r.fulfill({ path: `${ROOT}/packages/core/dist/index.mjs`, contentType: 'text/javascript' }),
  )
  // (The page's painter is a chunk beside the core's file.)
  await page.route(`${ORIGIN}/dom-snapshot-*.mjs`, (r) =>
    r.fulfill({
      path: `${ROOT}/packages/core/dist/${new URL(r.request().url()).pathname.slice(1)}`,
      contentType: 'text/javascript',
    }),
  )
  await page.route(`${ORIGIN}/`, (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"></head><body style="margin:0;background:#${bg};font-family:ui-sans-serif,system-ui,sans-serif,'Apple Color Emoji','Segoe UI Emoji','Segoe UI Symbol','Noto Color Emoji';line-height:1.5">
<div id="slide" style="position:absolute;left:40px;top:40px;width:320px">Slide to send $240</div>
<script type="module">
  import { createSlideToConfirm } from '/core.mjs'
  window.__slide = createSlideToConfirm(document.getElementById('slide'), { size: '${size}', fill: ${fill}, shimmer: false, hint: false, pendingLabel: 'Sending', successLabel: 'Sent', onConfirm: () => new Promise((done) => setTimeout(done, ${wait})) })
</script></body></html>`,
    }),
  )
  await page.goto(`${ORIGIN}/`)
}
await page.waitForTimeout(1500)
// Animations that run on the real clock (a swapped label's rise, the spinner's turn) end where they end: both pages are taken without them.
await page.addStyleTag({ content: '[data-glass-in], [data-glass-spin] { animation: none !important }' })
if (process.env.HIDESTATUS)
  await page.addStyleTag({ content: '[data-glass-slide="status"] { visibility: hidden !important }' })
await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000)
await page.clock.runFor(500)
const thumb = await page.evaluate(() => {
  const r = document.querySelector('[data-glass-slide="thumb"]').getBoundingClientRect()
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }
})
await page.evaluate(() => {
  window.__glass.draws.length = 0
})

const frames = []
const step = async (label) => {
  await page.clock.runFor(16)
  frames.push(
    await page.evaluate((label) => {
      const draws = window.__glass.draws.splice(0)
      return { t: performance.now(), label, draws }
    }, label),
  )
}
const run = async (ms, label) => {
  for (let at = 0; at < ms; at += 16) await step(label)
}
// CSS transitions (the thumb's colour) run on the real clock, not Playwright's.
const shoot = async (path) => {
  await page.waitForTimeout(Number(process.env.SETTLE ?? 500))
  await page.screenshot({
    path,
    clip: { x: 0, y: 0, width: 420, height: 160 },
    omitBackground: Boolean(process.env.ONLYCANVAS),
  })
}
const drag = async (to, label) => {
  for (let i = 1; i <= 12; i++) {
    await page.mouse.move(thumb.x + (to * i) / 12, thumb.y)
    await step(label)
  }
}
if (sequence === 'rest') await run(160, 'rest')
if (sequence === 'hover') {
  await page.mouse.move(thumb.x, thumb.y)
  await run(640, 'hover')
}
if (sequence === 'focus') {
  await page.keyboard.press('Tab')
  await run(640, 'focus')
}
if (sequence === 'key') {
  await page.keyboard.press('Tab')
  await run(160, 'focus')
  await page.keyboard.down('Enter')
  await run(3200, 'key')
}
if (['press', 'drag', 'success', 'release', 'quick'].includes(sequence)) {
  await page.mouse.move(thumb.x, thumb.y)
  await step('hover')
  await page.mouse.down()
  await run(480, 'press')
}
if (sequence === 'drag') {
  await drag(120, 'drag')
  await run(800, 'held')
}
if (sequence === 'success') {
  await drag(400, 'drag')
  await run(3200, 'success')
}
if (sequence === 'quick') {
  await drag(400, 'drag')
  await page.mouse.up()
  for (let at = 16; at <= 1600; at += 16) {
    await step('quick')
    if (shots.includes(at)) await shoot(`${out}-${at}.png`)
  }
}
if (sequence === 'release') {
  await drag(120, 'drag')
  await page.mouse.up()
  await run(1000, 'release')
}
if (process.env.ONLYCANVAS)
  await page.addStyleTag({
    content:
      '* { visibility: hidden } canvas { visibility: visible !important } html, body { background: transparent !important }',
  })
if (process.env.NOCANVAS) await page.addStyleTag({ content: 'canvas { visibility: hidden !important }' })
await shoot(`${out}.png`)
const back = await page.evaluate(() => window.__glass.back?.toDataURL() ?? null)
if (back) writeFileSync(`${out}-back.png`, Buffer.from(back.split(',')[1], 'base64'))
const drawn = frames.filter((f) => f.draws.length > 0)
const layout = await page.evaluate(() =>
  Object.fromEntries(
    [...document.querySelectorAll('[data-glass-slide]')].map((el) => {
      const r = el.getBoundingClientRect()
      return [el.dataset.glassSlide, [r.left, r.top, r.width, r.height].map((v) => +v.toFixed(2))]
    }),
  ),
)
const canvases = await page.evaluate(() =>
  [...document.querySelectorAll('canvas')].map((c) => {
    const r = c.getBoundingClientRect()
    const s = getComputedStyle(c)
    return [
      r.left,
      r.top,
      r.width,
      r.height,
      c.width,
      c.height,
      s.zIndex,
      s.position,
      s.opacity,
      s.mixBlendMode,
      c.parentElement?.dataset.glassSlide ?? c.parentElement?.className.slice(0, 30),
    ]
  }),
)
const statusBox = await page.evaluate(() => {
  const s = document.querySelector('[data-glass-slide="status"]')
  const box = (el) => {
    const r = el.getBoundingClientRect()
    return [
      r.left,
      r.top,
      r.width,
      r.height,
      getComputedStyle(el).transform,
      getComputedStyle(el).filter,
      el.outerHTML.slice(0, 120),
    ]
  }
  return { status: box(s), inner: [...s.querySelectorAll('*')].map(box) }
})
const styles = await page.evaluate(() =>
  Object.fromEntries(
    ['thumb', 'disc', 'mark', 'glyph', 'ink', 'check', 'check svg', 'check path', 'bed', 'fill'].map((k) => {
      const el = document.querySelector(
        k.includes(' ') ? k.replace(/^(\w+)/, '[data-glass-slide="$1"]') : `[data-glass-slide="${k}"]`,
      )
      const c = el && getComputedStyle(el)
      return [
        k,
        c && {
          clip: el.style.clipPath,
          d: el.getAttribute('d'),
          box: [el.getBoundingClientRect().width, el.getBoundingClientRect().height],
          color: c.color,
          opacity: c.opacity,
          filter: c.filter,
          scale: c.scale,
          translate: c.translate,
          stroke: c.strokeWidth,
        },
      ]
    }),
  ),
)
writeFileSync(
  `${out}.json`,
  JSON.stringify({
    who,
    sequence,
    dpr: Number(dpr),
    scheme,
    size,
    fill,
    thumb,
    layout,
    styles,
    statusBox,
    canvases,
    frames,
  }),
)
console.log(JSON.stringify({ frames: frames.length, drawn: drawn.length, back: back !== null, logs: logs.slice(0, 5) }))
await browser.close()
