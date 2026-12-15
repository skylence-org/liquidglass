import { chromium } from 'playwright'

// node shot.mjs <url> <out.png> [dpr] [light|dark]; PRESS=x,y to hover and hold down the glass first.
const [url, out, dpr = '1', scheme = 'light'] = process.argv.slice(2)
const browser = await chromium.launch()
const page = await browser.newPage({
  viewport: { width: 800, height: 600 },
  deviceScaleFactor: Number(dpr),
  colorScheme: scheme,
})
const logs = []
page.on('console', (m) => logs.push(m.type() + ' ' + m.text()))
page.on('pageerror', (e) => logs.push('pageerror ' + e.message))
await page.goto(url)
await page.waitForTimeout(2500)
// PRESS=x,y: the mouse goes there, rests, and holds down until the glass has come to rest.
if (process.env.PRESS !== undefined) {
  const [x, y] = process.env.PRESS.split(',').map(Number)
  await page.mouse.move(x, y)
  await page.waitForTimeout(1500)
  await page.mouse.down()
  await page.waitForTimeout(2500)
}
await page.screenshot({ path: out, clip: { x: 0, y: 0, width: 420, height: 420 } })
console.log(
  JSON.stringify({
    logs: logs.slice(0, 10),
    canvases: await page.evaluate(() => document.querySelectorAll('canvas').length),
  }),
)
await browser.close()
