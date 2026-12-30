// Records a popup that grows out of its button, frame by frame, from Liquid Glass UI's harness (popup.html) or from ours,
// on Playwright's clock: every drawn frame of the glass shader (the control's canvas and the popup's), where the two boxes
// are, and what the frame wrote on the label and the list. With SHOTS=, pictures of the window at those times too.
//
//   node popup.mjs <theirs|ours> <out> [steps] [dpr] [light|dark]
//
// steps: what happens and for how many ms, e.g. `open:1600,close:800` (the default) or `open:160,close:112,open:1200`
// (reversed half way); `press` opens with the mouse where PRESS=x,y says (default the middle of the trigger).
// QUERY: the harness page's (?kind=menu, dropdown, popover or select, ?over=, ?side=, ?align=, ?x=, ?y=, ?w=, ?h=, ?blank=1, ?bg=). HARNESS (default http://localhost:5199).
// SHOTS: ms from the first step, by commas: <out>-<ms>.png. CLIP=x,y,w,h: what they show of the 800 x 600 window.
// ours: createMenu from packages/core/dist (npm run build first), its trigger a glass button over the same quadrants.
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const [who, out, steps = 'open:1600,close:800', dpr = '2', scheme = 'light'] = process.argv.slice(2)
const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '')
const ORIGIN = 'https://liquidglass.test'
const HARNESS = process.env.HARNESS ?? 'http://localhost:5199'
const query = new URLSearchParams(process.env.QUERY ?? '')
const shots = (process.env.SHOTS ?? '').split(',').filter(Boolean).map(Number)
const [cx, cy, cw, ch] = (process.env.CLIP ?? '0,0,800,600').split(',').map(Number)
const FRAME = 16

function oursPage() {
  const at = (name, fallback) => Number(query.get(name) ?? fallback)
  const bg = '#' + (query.get('bg') ?? 'ffffff')
  const words = (word) => (query.get('blank') === '1' ? '' : word)
  const rows = ['Rename', 'Duplicate', 'Archive', 'Delete']
  const options = { side: query.get('side') ?? 'bottom', align: query.get('align') ?? 'start' }
  const kind = query.get('kind') ?? 'menu'
  const box = `position:absolute;left:${at('x', 300)}px;top:${at('y', 120)}px;width:${kind === 'select' ? 256 : at('w', 132)}px`
  const pop =
    query.get('blank') === '1'
      ? '<div style="height:120px"></div>'
      : '<h2 data-glass-popover-title>Remind me</h2><button data-glass-popover-close>In an hour</button><button data-glass-popover-close data-variant="solid">Tomorrow morning</button>'
  const over = query.get('over') ?? (kind === 'popover' ? 'center' : null)
  if (over !== null) options.over = over
  if (kind === 'popover') options.align = 'center'
  const item = kind === 'dropdown' ? 'data-glass-dropdown-menu-item' : 'data-glass-menu-item'
  const button = `<button id="trigger" data-glass data-glass-button style="${box};height:${at('h', 48)}px;padding:0"><span>${words('Actions')}</span></button>
<div id="menu">${kind === 'popover' ? pop : rows.map((row) => `<div ${item}>${words(row)}</div>`).join('')}</div>`
  const select = `<div style="${box}"><select id="select" aria-label="Action"><option value="" hidden>${words('Actions')}</option>${rows.map((row) => `<option value="${row}">${words(row)}</option>`).join('')}</select></div>`
  return `<!doctype html><html style="background:${bg}"><head><link rel="stylesheet" href="/glass.css"></head>
<body style="margin:0;background:${bg};font-family:ui-sans-serif,system-ui,sans-serif;line-height:1.5">
<canvas id="scene" style="position:absolute;left:0;top:0;width:800px;height:600px"></canvas>
${kind === 'select' ? select : button}
<script type="module">
  import { createDropdownMenu, createGlass, createMenu, createPopover, createSelect } from '/core.mjs'
  const scene = document.getElementById('scene')
  const dpr = window.devicePixelRatio
  scene.width = 800 * dpr
  scene.height = 600 * dpr
  const ctx = scene.getContext('2d')
  ctx.scale(dpr, dpr)
  for (const [x, y, colour] of [[0, 0, '#ff0000'], [400, 0, '#00ff00'], [0, 300, '#0000ff'], [400, 300, '#ffff00']]) {
    ctx.fillStyle = colour
    ctx.fillRect(x, y, 400, 300)
  }
  const kind = ${JSON.stringify(kind)}
  if (kind === 'select') {
    createSelect(document.getElementById('select'), { backdrop: scene }).trigger.id = 'trigger'
  } else {
    const trigger = document.getElementById('trigger')
    createGlass(trigger, { backdrop: scene, interactive: true })
    const create = { dropdown: createDropdownMenu, popover: createPopover }[kind] ?? createMenu
    const menu = create(document.getElementById('menu'), { trigger, ...${JSON.stringify(options)} })
    window.__open = (open) => (open ? menu.show() : menu.close())
  }
</script></body></html>`
}

const browser = await chromium.launch()
const page = await browser.newPage({
  viewport: { width: 800, height: 600 },
  deviceScaleFactor: Number(dpr),
  colorScheme: scheme,
})
const logs = []
page.on('pageerror', (e) => logs.push('pageerror ' + e.message))
await page.addInitScript(() => {
  // Every uniform each program was last given, by name; and a copy of them for every draw of the glass shader.
  const names = new WeakMap()
  const programs = new Map()
  let current = null
  window.__draws = []
  window.__drawn = 0
  const P = WebGL2RenderingContext.prototype
  const { getUniformLocation, useProgram, drawArrays } = P
  P.getUniformLocation = function (program, name) {
    const loc = getUniformLocation.call(this, program, name)
    if (loc) names.set(loc, { program, name })
    return loc
  }
  P.useProgram = function (program) {
    current = program
    return useProgram.call(this, program)
  }
  for (const fn of Object.getOwnPropertyNames(P).filter((name) => /^uniform[1-4][fi]v?$/.test(name))) {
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
  P.drawArrays = function (...args) {
    const values = programs.get(current)
    // (Into the surface: a pass into a picture of its own, the frost's, is not the glass.)
    if (values && 'uHalf' in values && this.getParameter(this.FRAMEBUFFER_BINDING) === null) {
      window.__drawn++
      window.__draws.push(structuredClone(values))
    }
    return drawArrays.apply(this, args)
  }
})
await page.clock.install()
if (who === 'theirs') {
  await page.goto(`${HARNESS}/popup.html?${query}`)
} else {
  const files = { 'core.mjs': ['dist/index.mjs', 'text/javascript'], 'glass.css': ['glass.css', 'text/css'] }
  for (const [name, [path, contentType]] of Object.entries(files))
    await page.route(`${ORIGIN}/${name}`, (r) => r.fulfill({ path: `${ROOT}/packages/core/${path}`, contentType }))
  await page.route(`${ORIGIN}/`, (r) => r.fulfill({ contentType: 'text/html', body: oursPage() }))
  await page.goto(`${ORIGIN}/`)
}
await page.waitForFunction(() => window.__drawn > 0, null, { timeout: 60_000 })
await page.waitForTimeout(500)
await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000)

const TRIGGER = '[data-glass-host], #trigger'
const frames = []
const snap = async (label) =>
  frames.push(
    await page.evaluate(
      ([label, TRIGGER]) => {
        const box = (el) => {
          const r = el?.getBoundingClientRect()
          return r && r.width > 0 ? [r.left, r.top, r.width, r.height].map((v) => +v.toFixed(3)) : null
        }
        const trigger = document.querySelector(TRIGGER)
        const popup = document.querySelector('[data-glass-popup]')
        const list = popup?.querySelector('[data-glass-list]')
        const canvases = [trigger, popup].map(
          (el) => [...(el?.children ?? [])].find((c) => c.localName === 'canvas')?.getAttribute('style') ?? null,
        )
        const draws = window.__draws
        window.__draws = []
        return {
          t: performance.now(),
          label,
          trigger: box(trigger),
          popup: box(popup),
          radius: popup ? getComputedStyle(popup).borderTopLeftRadius : null,
          host: trigger?.getAttribute('style') ?? '',
          list: list?.getAttribute('style') ?? '',
          content: popup?.getAttribute('style') ?? '',
          canvases,
          draws,
        }
      },
      [label, TRIGGER],
    ),
  )
const shoot = async (ms) => {
  if (!shots.includes(ms)) return
  await page.screenshot({
    path: `${out}-${String(ms).padStart(4, '0')}.png`,
    clip: { x: cx, y: cy, width: cw, height: ch },
  })
}

const middle = await page.locator(TRIGGER).first().boundingBox()
const [px, py] = (process.env.PRESS ?? `${middle.x + middle.width / 2},${middle.y + middle.height / 2}`)
  .split(',')
  .map(Number)
await page.evaluate(() => (window.__draws = []))
await snap('rest')
let at = 0
await shoot(0)
for (const step of steps.split(',')) {
  const [what, ms] = step.split(':')
  if (what === 'press') await page.mouse.click(px, py)
  else await page.evaluate((open) => window.__open(open), what === 'open')
  for (let i = 0; i < Number(ms); i += FRAME) {
    await page.clock.runFor(FRAME)
    at += FRAME
    await snap(what)
    await shoot(at)
  }
}
writeFileSync(`${out}.json`, JSON.stringify({ who, steps, dpr: Number(dpr), scheme, query: query.toString(), frames }))
console.log(JSON.stringify({ frames: frames.length, draws: frames.reduce((n, f) => n + f.draws.length, 0), logs }))
await browser.close()
