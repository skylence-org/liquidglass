import type { Page } from '@playwright/test'

/**
 * Makes the page's WebGL2 draws and mipmaps do nothing, for tests that read no pixels: the frame
 * loop, the springs, the uniforms and the hand-off still run, and the software rasterizer (the cost
 * of a fake frame on CI) is skipped. Add it before any script that wraps these calls to count them:
 * a script added later wraps the stub, so it still sees every call. Tests that read pixels keep the
 * real draws.
 */
export async function skipDraws(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const P = WebGL2RenderingContext.prototype
    P.drawArrays = function () {}
    P.generateMipmap = function () {}
  })
}
