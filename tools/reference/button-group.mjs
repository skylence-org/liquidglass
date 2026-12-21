// Takes a 420 × 420 picture of a button group on Playwright's clock (16 ms frames, as the tests step
// theirs and ours), after a scripted pointer, and prints nothing else:
//
//   node button-group.mjs <theirs|ours> <out.png> [rest|press|focus|reveal|drag] [dpr] [light|dark]
//
// MATERIAL=tinted without FILL is their default group (white tinted glass: the group-default-* pictures); without MATERIAL
// both are clear glass (the group-rest-*, press, focus, drag pictures).
//
// theirs: Liquid Glass UI's GlassButtonGroup from the harness (HARNESS=, default http://localhost:5199, its
// button-group.html). ours: createButtonGroup from packages/core/dist (npm run build first), on the
// same four squares drawn into a canvas, and the same three icons.
// Environment: SIZE (sm | md | lg), ORIENT (vertical), MATERIAL=tinted with FILL (a CSS colour),
// X, Y (the group's top left corner, default 80, 160), PRESS=x,y (where the pointer goes, default the
// middle of the first icon), WORDS=1 (the first item has the word "Back": 'reveal' hovers it).
// 'press' hovers 1.5 s, then holds the button down 2.5 s; 'focus' is a Tab from the page's start;
// 'reveal' hovers the first item for 0.8 s; 'drag' presses and drags 40 px right over 304 ms, holds 208 ms.
import { chromium } from 'playwright'

const [who, out, sequence = 'rest', dpr = '1', scheme = 'light'] = process.argv.slice(2)
const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '')
const ORIGIN = 'https://liquidglass.test'
const HARNESS = process.env.HARNESS ?? 'http://localhost:5199'
const size = process.env.SIZE ?? 'md'
const vertical = process.env.ORIENT === 'vertical'
const tinted = process.env.MATERIAL === 'tinted'
// (Ours is tinted by default: the clear pictures ask for clear, as theirs does, whose harness is clear without `?material=tinted`.)
const fill = process.env.FILL
const words = process.env.WORDS === '1'
const x = Number(process.env.X ?? 80)
const y = Number(process.env.Y ?? 160)
const [px, py] = (process.env.PRESS ?? `${x + 24},${y + 20}`).split(',').map(Number)
const bg = scheme === 'dark' ? '1c1c1e' : 'ffffff'

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 800, height: 600 }, deviceScaleFactor: Number(dpr) })
await page.emulateMedia({ colorScheme: scheme })
await page.clock.install()
if (who === 'theirs') {
  const q = new URLSearchParams({ x: String(x), y: String(y), size, bg })
  if (vertical) q.set('orientation', 'vertical')
  if (tinted) q.set('material', 'tinted')
  if (fill) q.set('fill', fill)
  if (words) q.set('words', '1')
  await page.goto(`${HARNESS}/button-group.html?${q}`)
  await page.waitForFunction(() => document.querySelector('[data-glass-ready]') !== null)
} else {
  await page.route(`${ORIGIN}/glass.css`, (r) =>
    r.fulfill({ path: `${ROOT}/packages/core/glass.css`, contentType: 'text/css' }),
  )
  await page.route(`${ORIGIN}/core.mjs`, (r) =>
    r.fulfill({ path: `${ROOT}/packages/core/dist/index.mjs`, contentType: 'text/javascript' }),
  )
  const icon = (shape, label, extra = '') =>
    `<button type="button" data-glass-item${extra} aria-label="${label}"><svg viewBox="0 0 16 16">${shape}</svg>${extra ? '<span data-glass-word aria-hidden="true"><span>Back</span></span>' : ''}</button>`
  await page.route(`${ORIGIN}/`, (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html style="background:#${bg}"><head><link rel="stylesheet" href="/glass.css"></head>
<body style="margin:0;background:#${bg};font-family:ui-sans-serif,system-ui,sans-serif">
<canvas id="scene" width="${400 * Number(dpr)}" height="${400 * Number(dpr)}" style="position:absolute;left:0;top:0;width:400px;height:400px"></canvas>
<div style="position:absolute;left:${x}px;top:${y}px">
<div id="g" data-glass data-glass-button-group data-glass-size="${size}"${tinted ? ' data-glass-material="tinted"' : ''} role="toolbar" aria-label="Shapes" style="${fill ? `background:${fill}` : ''}">
${icon('<circle cx="8" cy="8" r="5" fill="currentColor"/>', 'Circle', words ? ' data-glass-reveal' : '')}
<span role="separator" data-glass-separator></span>
${icon('<rect x="3" y="3" width="10" height="10" fill="currentColor"/>', 'Square')}
${icon('<path d="M8 2 L14 13 L2 13 Z" fill="currentColor"/>', 'Triangle')}
</div></div>
<script type="module">
  import { createButtonGroup } from '/core.mjs'
  const ctx = document.getElementById('scene').getContext('2d')
  ctx.scale(${dpr}, ${dpr})
  for (const [x, y, c] of [[0, 0, '#ff0000'], [200, 0, '#00ff00'], [0, 200, '#0000ff'], [200, 200, '#ffff00']]) {
    ctx.fillStyle = c
    ctx.fillRect(x, y, 200, 200)
  }
  createButtonGroup(document.getElementById('g'), {
    backdrop: document.getElementById('scene'),
    orientation: '${vertical ? 'vertical' : 'horizontal'}',
    ${tinted ? "material: 'tinted'" : "material: 'clear'"},
  })
</script></body></html>`,
    }),
  )
  await page.goto(`${ORIGIN}/`)
  await page.waitForFunction(() => document.querySelector('#g')?.dataset.glassTier === 'webgl2')
}
await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000)
if (sequence === 'press') {
  await page.mouse.move(px, py)
  await page.clock.runFor(1500)
  await page.mouse.down()
  await page.clock.runFor(2500)
}
if (sequence === 'reveal') {
  await page.mouse.move(px, py)
  await page.clock.runFor(800)
  await page.waitForTimeout(700)
  // (CSS transitions run on the real clock: the glass draws their end on the page's next frames.)
  await page.clock.runFor(300)
}
if (sequence === 'focus') {
  await page.keyboard.press('Tab')
  await page.clock.runFor(500)
}
if (sequence === 'drag') {
  await page.mouse.move(px, py)
  await page.mouse.down()
  for (let i = 1; i <= 19; i++) {
    await page.mouse.move(px + (40 * i) / 19, py)
    await page.clock.runFor(16)
  }
  await page.clock.runFor(208)
}
if (sequence === 'rest') await page.clock.runFor(500)
await page.screenshot({ path: out, clip: { x: 0, y: 0, width: 420, height: 420 } })
await browser.close()
