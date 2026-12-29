// Records Liquid Glass UI's GlassTabs lens, or ours, on Playwright's clock (16 ms frames, the same in
// both pages): every uniform the glass shader is given on each draw, by name, and a picture of the
// tabs with the lens over it at the end.
//
//   node tabs.mjs <theirs|ours> <sequence> <out> [dpr] [light|dark]
//
// theirs: GlassTabs from the harness (HARNESS=, default http://localhost:5199, its tabs.html).
// ours: createTabs from packages/core/dist (npm run build first).
// sequence: rest | press (held on the selected tab until the lens rests) | travel (a click on the last
//           tab, then 1.5 s) | key (ArrowRight on the focused selected tab, then 1.5 s) | glide (that click, pictured
//           six frames on) | hold (a press on the last tab, held 400 ms) | settle (the same, held 1.9 s, until it is still).
// Environment: VALUE (the selected tab's value, default week), LABELS (comma list), SIZE (sm | md | lg),
//              ORIENTATION (vertical), BG (page colour, hex), BLANK=1 (labels are empty boxes 8 px wide for each
//              letter: no text, so the pictures do not depend on a font).
// Writes <out>.json (the frames: { t, values }) and <out>.png (the page, 420 x 220 from the top left).
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const [who, sequence, out, dpr = '1', scheme = 'light'] = process.argv.slice(2)
const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '')
const ORIGIN = 'https://liquidglass.test'
const HARNESS = process.env.HARNESS ?? 'http://localhost:5199'
const labels = (process.env.LABELS ?? 'Day,Week,Month').split(',')
const value = process.env.VALUE ?? labels[1].toLowerCase()
const size = process.env.SIZE ?? 'md'
const orientation = process.env.ORIENTATION === 'vertical' ? 'vertical' : 'horizontal'
const blank = process.env.BLANK === '1'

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
  window.__tabs = { frames: [], draws: 0 }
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
      if (n)
        values[n] =
          v.length === 1 && (ArrayBuffer.isView(v[0]) || Array.isArray(v[0]))
            ? Array.from(v[0])
            : v.length === 1
              ? v[0]
              : v
      return orig.call(this, loc, ...v)
    }
  }
  const draw = P.drawArrays
  P.drawArrays = function (...args) {
    // The glass shader has uHalf; the blit and the frost passes do not.
    if (values.uHalf && this.getParameter(this.FRAMEBUFFER_BINDING) === null) {
      const copy = {}
      for (const k in values) copy[k] = Array.isArray(values[k]) ? values[k].slice() : values[k]
      window.__tabs.frames.push({
        t: performance.now(),
        viewport: Array.from(this.getParameter(this.VIEWPORT)),
        values: copy,
      })
      window.__tabs.draws++
    }
    return draw.apply(this, args)
  }
})

await page.clock.install({ time: 1_700_000_000_000 })
// (The clock runs on in real time between the steps. A picture of a lens on its way needs it stopped, as tabs-page.ts does.)
if (sequence === 'glide') await page.clock.pauseAt(1_700_000_000_096)
if (who === 'theirs') {
  const q = new URLSearchParams({
    value,
    labels: labels.join(','),
    size,
    orientation,
    theme: scheme,
    ...(blank ? { blank: '1' } : {}),
    ...(process.env.BG ? { bg: process.env.BG } : {}),
  })
  await page.goto(HARNESS + '/tabs.html?' + q)
} else {
  await page.route(ORIGIN + '/glass.css', (r) =>
    r.fulfill({ path: ROOT + '/packages/core/glass.css', contentType: 'text/css' }),
  )
  await page.route(ORIGIN + '/core.mjs', (r) =>
    r.fulfill({ path: ROOT + '/packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await page.route(ORIGIN + '/', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"><style>html,body{margin:0;background:${process.env.BG ? '#' + process.env.BG : scheme === 'dark' ? '#09090b' : '#fff'}}</style></head><body>
<div data-theme="${scheme}" style="position:absolute;left:40px;top:40px" class="${scheme}">
<div id="tabs" data-glass-tabs data-glass-size="${size}" ${orientation === 'vertical' ? 'data-orientation="vertical"' : ''}>
${labels.map((l) => `<button type="button" role="tab" data-value="${l.toLowerCase()}">${blank ? `<span style="display:inline-block;width:${8 * l.length}px;height:1em"></span>` : l}</button>`).join('')}
</div></div>
<script type="module">
  import { createTabs } from '/core.mjs'
  const t = createTabs(document.getElementById('tabs'), { value: '${value}', size: '${size}', orientation: '${orientation}', 'aria-label': 'Range' })
</script></body></html>`,
    }),
  )
  await page.goto(ORIGIN + '/')
}
const frame = async (n = 1) => {
  for (let i = 0; i < n; i++) await page.clock.runFor(16)
}
await frame(30)
const geometry = await page.evaluate(() => {
  const root = document.querySelector('[role=radiogroup],[role=tablist]')
  const items = [...root.querySelectorAll('[role=radio],[role=tab]')].map((e) => {
    const b = e.getBoundingClientRect()
    return {
      x: b.x,
      y: b.y,
      w: b.width,
      h: b.height,
      selected: e.getAttribute('aria-checked') === 'true' || e.getAttribute('aria-selected') === 'true',
    }
  })
  return { root: root.getBoundingClientRect().toJSON(), items }
})
const selected = geometry.items.find((i) => i.selected)
const last = geometry.items.at(-1)
const centre = (i) => [i.x + i.w / 2, i.y + i.h / 2]
page.on('console', () => {})
if (sequence === 'press') {
  await page.mouse.move(...centre(selected))
  await frame(3)
  await page.mouse.down()
  await frame(120)
} else if (sequence === 'travel') {
  await page.mouse.move(...centre(last))
  await frame(3)
  await page.mouse.down()
  await frame(2)
  await page.mouse.up()
  await frame(95)
} else if (sequence === 'glide') {
  // The travel, pictured on its way: the lens is between two tabs.
  await page.mouse.move(...centre(last))
  await frame(3)
  await page.mouse.down()
  await frame(2)
  await page.mouse.up()
  await frame(6)
} else if (sequence === 'hold') {
  await page.mouse.move(...centre(last))
  await frame(3)
  await page.mouse.down()
  await frame(25)
} else if (sequence === 'settle') {
  // The hold, left to settle: the glass is still while it is pictured.
  await page.mouse.move(...centre(last))
  await frame(3)
  await page.mouse.down()
  await frame(120)
} else if (sequence === 'key') {
  await page.keyboard.press('Tab')
  await frame(3)
  await page.keyboard.press('ArrowRight')
  await frame(95)
}
const data = await page.evaluate(() => window.__tabs)
const clip = { x: 0, y: 0, width: 420, height: 220 }
await page.screenshot({ path: out + '.png', clip })
writeFileSync(
  out + '.json',
  JSON.stringify({
    who,
    sequence,
    dpr: Number(dpr),
    scheme,
    geometry,
    draws: data.draws,
    frames: data.frames,
    logs: logs.filter((l) => !/GL Driver/.test(l)),
  }),
)
console.log(
  JSON.stringify({
    draws: data.draws,
    geometry: geometry.items.length,
    logs: logs.filter((l) => !/GL Driver|vite|DevTools/.test(l)),
  }),
)
await browser.close()
