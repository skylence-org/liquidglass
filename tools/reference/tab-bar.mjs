// Pictures of Liquid Glass UI's GlassTabBar, or ours, at fixed moments on Playwright's clock (16 ms frames, the same in
// both pages), and the uniforms its lens is drawn with at each.
//
//   node tab-bar.mjs <theirs|ours> <out folder> [dpr] [light|dark]
//
// theirs: GlassTabBar on their liquid glass, from the harness (HARNESS=, default http://localhost:5199, its
//         tab-bar.html). Their 4.0.3 loses the counter-stretch of the bar's canvas: stepPull (engine.ts) writes 1, 1
//         over what stretchGlass has set on the same frame, and the bar comes out 3 to 4% small inside the lens. The
//         reference pictures are of a copy where stepPull leaves it (before `const at = v.pulled`:
//         `if (v.pull !== true && v.pulled) return moving`).
// ours: createTabBar from packages/core/dist (npm run build first).
// Writes <moment>.png (400 x 160 CSS px of the page, from 20, 120) for each of MOMENTS, and lens.json: for each, the
// frame it is on and the uniforms of the lens's draw. The labels have no text and the icons are filled boxes.
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const [who, out, dpr = '2', scheme = 'light'] = process.argv.slice(2)
const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '')
const ORIGIN = 'https://liquidglass.test'
const HARNESS = process.env.HARNESS ?? 'http://localhost:5199'

const line = (n, from, to) =>
  Array.from({ length: n }, (_, i) => [
    from[0] + ((to[0] - from[0]) * (i + 1)) / n,
    from[1] + ((to[1] - from[1]) * (i + 1)) / n,
  ])
/** What is done to the bar, one pointer move a frame, and the frames until the picture. */
export const MOMENTS = [
  { name: 'press', down: [90, 200], frames: 6 },
  { name: 'hold', frames: 40 },
  { name: 'drag', moves: line(20, [90, 200], [230, 200]) },
  { name: 'past', moves: line(20, [230, 200], [530, 240]), frames: 10 },
  { name: 'land', up: true, frames: 10 },
  { name: 'rest', frames: 120 },
]

const browser = await chromium.launch()
const page = await browser.newPage({
  viewport: { width: 800, height: 600 },
  deviceScaleFactor: Number(dpr),
  colorScheme: scheme,
})
const logs = []
page.on('console', (m) => logs.push(m.type() + ' ' + m.text()))
page.on('pageerror', (e) => logs.push('pageerror ' + e.message))
await page.clock.install({ time: 1_700_000_000_000 })
await page.clock.pauseAt(1_700_000_000_096)
await page.addInitScript(() => {
  const names = new WeakMap()
  const given = new WeakMap()
  let program = null
  window.__lens = null
  const P = WebGL2RenderingContext.prototype
  const wrap = (name, before) => {
    const original = P[name]
    P[name] = function (...args) {
      const result = original.apply(this, args)
      before.call(this, args, result)
      return result
    }
  }
  wrap('getUniformLocation', ([p, name], at) => at && names.set(at, [p, name]))
  wrap('useProgram', ([p]) => (program = p))
  for (const name of Object.getOwnPropertyNames(P).filter((n) => /^uniform[1-4][fi]v?$/.test(n)))
    wrap(name, ([at, ...v]) => {
      const known = at && names.get(at)
      if (!known) return
      if (!given.has(known[0])) given.set(known[0], {})
      const list = ArrayBuffer.isView(v[0]) || Array.isArray(v[0]) ? Array.from(v[0]) : v
      given.get(known[0])[known[1]] = list.length === 1 ? list[0] : list
    })
  wrap('drawArrays', function () {
    const values = program && given.get(program)
    if (values?.uTab?.[0] > 0 && this.getParameter(this.FRAMEBUFFER_BINDING) === null) window.__lens = { ...values }
  })
})
if (who === 'ours') {
  const box = '<span style="display:block;border-radius:8px;background:currentColor"></span>'
  const tab = (value) =>
    `<button type="button" role="tab" data-value="${value}"><span data-glass-icon aria-hidden="true">${box}</span><span data-glass-label>&nbsp;</span></button>`
  await page.route(`${ORIGIN}/glass.css`, (r) =>
    r.fulfill({ path: `${ROOT}/packages/core/glass.css`, contentType: 'text/css' }),
  )
  await page.route(`${ORIGIN}/core.mjs`, (r) =>
    r.fulfill({ path: `${ROOT}/packages/core/dist/index.mjs`, contentType: 'text/javascript' }),
  )
  await page.route(`${ORIGIN}/`, (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html${scheme === 'dark' ? ' class="dark"' : ''}><head><link rel="stylesheet" href="/glass.css">
<style>html,body{margin:0;background:${scheme === 'dark' ? '#09090b' : '#fff'}}</style></head><body>
<canvas id="page" width="400" height="400" style="display:block"></canvas>
<div style="position:absolute;left:40px;top:170px;width:360px"><div id="bar" data-glass data-glass-tab-bar style="width:360px">${['home', 'search', 'inbox', 'profile'].map(tab).join('')}</div></div>
<script type="module">
  import { createTabBar } from '/core.mjs'
  const backdrop = document.getElementById('page')
  const x = backdrop.getContext('2d')
  for (const [i, colour] of ['#e11d48', '#2563eb', '#16a34a', '#f59e0b'].entries()) {
    x.fillStyle = colour
    x.fillRect((i % 2) * 200, (i >> 1) * 200, 200, 200)
  }
  createTabBar(document.getElementById('bar'), { backdrop, value: 'home' })
</script></body></html>`,
    }),
  )
}
const URLS = { ours: `${ORIGIN}/`, theirs: `${HARNESS}/tab-bar.html?blank=1${scheme === 'dark' ? '&theme=dark' : ''}` }
await page.goto(URLS[who], { waitUntil: 'networkidle' })
let frame = 0
const run = async (n) => {
  for (let i = 0; i < n; i++) await page.clock.runFor(16)
  frame += n
}
await run(30)
frame = 0
mkdirSync(out, { recursive: true })
const lens = []
for (const { name, down, moves = [], up, frames = 0 } of MOMENTS) {
  if (down) {
    await page.mouse.move(...down)
    await page.mouse.down()
  }
  for (const to of moves) {
    await page.mouse.move(...to)
    await run(1)
  }
  if (up) await page.mouse.up()
  await run(frames)
  await page.screenshot({ path: `${out}/${name}.png`, clip: { x: 20, y: 120, width: 400, height: 160 } })
  lens.push({ name, frame, values: await page.evaluate(() => window.__lens) })
}
writeFileSync(`${out}/lens.json`, JSON.stringify(lens) + '\n')
console.log(logs.filter((l) => !l.startsWith('debug')).join('\n') || 'no messages')
await browser.close()
