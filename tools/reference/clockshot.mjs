// Takes a 420 × 420 picture of Liquid Glass UI's button glass from the harness, on Playwright's
// clock (16 ms frames, as the tests step theirs and ours), after a scripted pointer:
//
//   node clockshot.mjs <query> <out.png> <sequence> [dpr]
//
// query: the harness's own (`x=40&y=150&material=tinted&fill=%233b82f6&bg=1c1c1e&pull=0`). PAGE= picks
// another harness page than button.html (`PAGE=` alone: `/`, their Card).
// sequence: rest | press (hover 1.5 s at PRESS=x,y, then held down 2.5 s) | drag (pressed at
// PRESS=x,y, dragged 40 px right over 304 ms, held 208 ms: the end of trace.mjs's hold).
import { chromium } from 'playwright'

const [query, out, sequence = 'rest', dpr = '1'] = process.argv.slice(2)
const [px, py] = (process.env.PRESS ?? '200,180').split(',').map(Number)
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 800, height: 600 }, deviceScaleFactor: Number(dpr) })
await page.clock.install()
await page.goto(`http://localhost:5199/${process.env.PAGE ?? 'button.html'}?${query}`)
await page.waitForFunction(() => document.querySelector('[data-glass-ready]') !== null)
await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000)
if (sequence === 'press') {
  await page.mouse.move(px, py)
  await page.clock.runFor(1500)
  await page.mouse.down()
  await page.clock.runFor(2500)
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
