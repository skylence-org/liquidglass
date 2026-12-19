// Takes a picture of a badge, theirs (Liquid Glass UI's GlassBadge from the harness) or ours
// (createBadge from packages/core/dist), on Playwright's clock (16 ms frames, the same in both pages):
//
//   node badge.mjs <theirs|ours> <still|flow|move|trace|hover> <out.png|out.json> [dpr] [light|dark]
//
// still: reduced motion (centred text); flow: the flow at rest (`speed` 0: the row as it begins);
// move: the flow running at its own speed for MOVE ms (default 1000) from its first frame.
// Environment: TEXT (default New), SPEED, TINT, WIDTH (px, theirs and ours), BG (hex, the page's
// colour), HARNESS (default http://localhost:5199; their badge.html), PLAIN=0 for the four squares.
// The picture is the 140 × 90 around the badge, which is at 80, 160 on a plain page.
// trace, hover: no picture, but <out.json>: where the first "text" of the row is drawn (fillText's x) on each of 150
// frames of 16 ms after the first 500 ms, the flow's place as a function of time. hover: the mouse goes onto the badge's positioned parent on frame 40, which speeds the flow up.
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const [who, sequence, out, dpr = '1', scheme = 'light'] = process.argv.slice(2)
const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '')
const ORIGIN = 'https://liquidglass.test'
const HARNESS = process.env.HARNESS ?? 'http://localhost:5199'
const text = process.env.TEXT ?? 'New'
const speed = sequence === 'flow' || sequence === 'still' ? '0' : process.env.SPEED
const tint = process.env.TINT
const width = process.env.WIDTH
const bg = process.env.BG
const plain = process.env.PLAIN !== '0'
const move = Number(process.env.MOVE ?? 1000)

const browser = await chromium.launch()
const page = await browser.newPage({
  viewport: { width: 800, height: 600 },
  deviceScaleFactor: Number(dpr),
  colorScheme: scheme,
  reducedMotion: sequence === 'still' ? 'reduce' : 'no-preference',
})
const logs = []
page.on('console', (m) => logs.push(m.type() + ' ' + m.text()))
page.on('pageerror', (e) => logs.push('pageerror ' + e.message))
// The flow's place is read off the row's first "text": fillText's x, 12 px being the badge's size (their
// page picture paints the page's own text too, at its own).
if (process.env.NOHOOK === undefined)
  await page.addInitScript((text) => {
    window.__x = []
    const fill = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (t, x, ...rest) {
      if (t === text && this.font.includes('12px')) window.__x.push([performance.now(), x])
      return fill.call(this, t, x, ...rest)
    }
  }, text)
await page.clock.install()
if (who === 'theirs') {
  const q = new URLSearchParams({ text })
  if (plain) q.set('plain', '')
  if (speed !== undefined) q.set('speed', speed)
  if (tint) q.set('tint', tint)
  if (width) q.set('w', width)
  if (bg) q.set('bg', bg)
  await page.goto(`${HARNESS}/badge.html?${q}`)
  await page.waitForFunction(() => document.querySelector('[data-glass-ready]') !== null)
} else {
  await page.route(`${ORIGIN}/glass.css`, (r) =>
    r.fulfill({ path: `${ROOT}/packages/core/glass.css`, contentType: 'text/css' }),
  )
  await page.route(`${ORIGIN}/core.mjs`, (r) =>
    r.fulfill({ path: `${ROOT}/packages/core/dist/index.mjs`, contentType: 'text/javascript' }),
  )
  const options = {
    label: text,
    ...(speed === undefined ? {} : { speed: Number(speed) }),
    ...(tint ? { tint: Number(tint) } : {}),
  }
  await page.route(`${ORIGIN}/`, (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"></head><body style="margin:0;font-family:ui-sans-serif,system-ui,sans-serif,'Apple Color Emoji','Segoe UI Emoji','Segoe UI Symbol','Noto Color Emoji'${bg ? ';background:#' + bg : ''}">
<div style="position:relative;width:400px;height:400px">
<span id="badge" data-glass-badge style="position:absolute;left:80px;top:160px${width ? ';width:' + width + 'px' : ''}"></span></div>
<script type="module">
  import { createBadge } from '/core.mjs'
  createBadge(document.getElementById('badge'), ${JSON.stringify(options)})
</script></body></html>`,
    }),
  )
  await page.goto(`${ORIGIN}/`)
  await page.waitForFunction(() => document.querySelector('#badge')?.dataset.glassTier === 'webgl2')
}
await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000)
// (Their page is unstyled until a little of the clock has run: 500 ms, as every sequence lets go by.)
if (sequence === 'frames' || sequence === 'trace' || sequence === 'hover') await page.clock.runFor(500)
if (sequence === 'frames') {
  // <out> is a folder: a picture of each of 40 frames of 16 ms (f00.png ...), the flow at its own speed.
  mkdirSync(out, { recursive: true })
  for (let i = 0; i < 40; i++) {
    await page.clock.runFor(16)
    await page.screenshot({
      path: `${out}/f${String(i).padStart(2, '0')}.png`,
      clip: { x: 40, y: 130, width: 140, height: 90 },
    })
  }
  await browser.close()
  process.exit(0)
}
if (sequence === 'trace' || sequence === 'hover') {
  await page.evaluate(() => (window.__x = []))
  for (let i = 0; i < 150; i++) {
    if (sequence === 'hover' && i === 40) await page.mouse.move(300, 300)
    await page.clock.runFor(16)
  }
  const frames = []
  for (const [t, x] of await page.evaluate(() => window.__x)) if (frames.at(-1)?.[0] !== t) frames.push([t, x])
  if (frames.length === 0) console.error('no 12 px text drawn')
  writeFileSync(out, JSON.stringify({ who, sequence, text, speed: speed ?? 0.4, frames }))
  console.log(JSON.stringify({ who, sequence, frames: frames.length }))
  await browser.close()
  process.exit(0)
}
if (sequence === 'move') for (let at = 0; at < move; at += 16) await page.clock.runFor(16)
else await page.clock.runFor(500)
await page.screenshot({ path: out, clip: { x: 40, y: 130, width: 140, height: 90 } })
console.log(JSON.stringify({ who, sequence, logs: logs.slice(0, 5) }))
await browser.close()
