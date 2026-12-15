import { test, type Page } from '@playwright/test'

// Throwaway feasibility probe for the WebGL2 tier. Removed before merging.
async function redPixel(page: Page): Promise<number[]> {
  const shot = await page.screenshot({ clip: { x: 20, y: 20, width: 1, height: 1 } })
  return page.evaluate(
    async (bytes) => {
      const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
      const c = new OffscreenCanvas(1, 1)
      const ctx = c.getContext('2d')
      ctx?.drawImage(image, 0, 0)
      return Array.from(ctx?.getImageData(0, 0, 1, 1).data ?? [])
    },
    [...shot],
  )
}

test('probe one context in a screenshot', async ({ page, browserName }) => {
  await page.setContent('<body style="margin:0"><canvas width="100" height="50" style="display:block"></canvas></body>')
  const info = await page.evaluate(() => {
    const gl = document.querySelector('canvas')?.getContext('webgl2')
    if (!gl) return { context: false }
    gl.clearColor(1, 0, 0, 1)
    gl.clear(gl.COLOR_BUFFER_BIT)
    return { context: true, version: String(gl.getParameter(gl.VERSION)) }
  })
  await page.waitForTimeout(200)
  console.log('PROBE1', browserName, JSON.stringify({ ...info, pixel: await redPixel(page) }))
})

test('probe how many contexts stay alive', async ({ page, browserName }) => {
  await page.setContent('<body style="margin:0"></body>')
  const result = await page.evaluate(async () => {
    const canvases = Array.from({ length: 24 }, () => document.createElement('canvas'))
    const made = canvases.map((c) => c.getContext('webgl2')).filter((g) => g !== null)
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 300)
    })
    return { made: made.length, alive: made.filter((g) => !g.isContextLost()).length }
  })
  console.log('PROBE2', browserName, JSON.stringify(result))
})
