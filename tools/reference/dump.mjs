import { chromium } from 'playwright'
import { writeFileSync } from 'node:fs'
// node dump.mjs <url> <out.json> [dpr] [light|dark]; MOUSE=x,y rests the mouse there first (the cursor light).
const [url, out, dpr = '1', scheme = 'light'] = process.argv.slice(2)
const browser = await chromium.launch()
const page = await browser.newPage({
  viewport: { width: 800, height: 600 },
  deviceScaleFactor: Number(dpr),
  colorScheme: scheme,
})
await page.addInitScript(() => {
  const names = new WeakMap()
  const values = {}
  window.__uniforms = values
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
})
await page.goto(url)
if (process.env.MOUSE !== undefined) {
  const [x, y] = process.env.MOUSE.split(',').map(Number)
  await page.mouse.move(x, y)
}
await page.waitForTimeout(2500)
const data = await page.evaluate(() => {
  const c = document.querySelector('canvas')
  const host = document.querySelector('[data-glass-host]')
  return {
    uniforms: window.__uniforms,
    canvas: c && { w: c.width, h: c.height, style: c.getAttribute('style') },
    host: host && host.getBoundingClientRect().toJSON(),
  }
})
writeFileSync(out, JSON.stringify(data, null, 1))
console.log(JSON.stringify(data))
await browser.close()
