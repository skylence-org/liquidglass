import { expect, test } from '@playwright/test'

// The WebGL2 tier is only tested where an engine gives a WebGL2 context. This guards against a
// test setup that quietly loses it (Firefox on a GPU-less runner without its virtual display).
test('the engine gives a WebGL2 context, and its canvas shows in screenshots', async ({ page }) => {
  await page.setContent('<body style="margin:0"><canvas width="100" height="50" style="display:block"></canvas></body>')
  const context = await page.evaluate(() => {
    // Kept after it is shown, so a screenshot taken a frame later still finds it.
    const gl = document.querySelector('canvas')?.getContext('webgl2', { preserveDrawingBuffer: true })
    if (!gl) return false
    gl.clearColor(1, 0, 0, 1)
    gl.clear(gl.COLOR_BUFFER_BIT)
    return true
  })
  expect(context).toBe(true)
  // Firefox under a virtual display can take a screenshot before it has shown the canvas once:
  // ask again until it has, for up to 5 s.
  await expect
    .poll(
      async () => {
        const shot = await page.screenshot({ clip: { x: 20, y: 20, width: 1, height: 1 } })
        return page.evaluate(
          async (bytes) => {
            const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
            const canvas = new OffscreenCanvas(1, 1)
            const ctx = canvas.getContext('2d')
            ctx?.drawImage(image, 0, 0)
            return Array.from(ctx?.getImageData(0, 0, 1, 1).data ?? [])
          },
          [...shot],
        )
      },
      { timeout: 5000 },
    )
    .toEqual([255, 0, 0, 255])
})
