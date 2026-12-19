import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
// node px.mjs a.png [b.png] -- samples points; with b, diff stats (and the box round the pixels more than 2 apart).
const [a, b] = process.argv.slice(2)
const points = [
  [150, 150],
  [250, 150],
  [150, 250],
  [250, 250],
  [104, 150],
  [196, 150],
  [200, 104],
  [200, 296],
  [110, 110],
  [290, 290],
  [200, 200],
]
const browser = await chromium.launch()
const page = await browser.newPage()
const out = await page.evaluate(
  async ({ a, b, points }) => {
    const load = async (b64) => {
      const img = await createImageBitmap(
        new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: 'image/png' }),
      )
      const c = new OffscreenCanvas(img.width, img.height)
      const x = c.getContext('2d')
      x.drawImage(img, 0, 0)
      return x.getImageData(0, 0, img.width, img.height)
    }
    const A = await load(a)
    const at = (I, x, y) => Array.from(I.data.slice((y * I.width + x) * 4, (y * I.width + x) * 4 + 3))
    const res = { size: [A.width, A.height], a: points.map(([x, y]) => [x, y, at(A, x, y)]) }
    if (b) {
      const B = await load(b)
      res.b = points.map(([x, y]) => [x, y, at(B, x, y)])
      let max = 0,
        sum = 0,
        over = 0
      let x0 = Infinity,
        y0 = Infinity,
        x1 = -1,
        y1 = -1
      for (let i = 0; i < A.data.length; i += 4)
        for (let k = 0; k < 3; k++) {
          const d = Math.abs(A.data[i + k] - B.data[i + k])
          max = Math.max(max, d)
          sum += d
          if (d > 2) {
            over++
            const p = (i / 4) | 0
            x0 = Math.min(x0, p % A.width)
            x1 = Math.max(x1, p % A.width)
            y0 = Math.min(y0, (p / A.width) | 0)
            y1 = Math.max(y1, (p / A.width) | 0)
          }
        }
      res.diff = { max, mean: sum / ((A.data.length / 4) * 3), over2: over, box: over > 0 ? [x0, y0, x1, y1] : null }
    }
    return res
  },
  { a: readFileSync(a).toString('base64'), b: b ? readFileSync(b).toString('base64') : null, points },
)
console.log(JSON.stringify(out))
await browser.close()
