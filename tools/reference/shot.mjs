import { chromium } from 'playwright'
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
await page.screenshot({ path: out, clip: { x: 0, y: 0, width: 420, height: 420 } })
console.log(
  JSON.stringify({
    logs: logs.slice(0, 10),
    canvases: await page.evaluate(() => document.querySelectorAll('canvas').length),
  }),
)
await browser.close()
