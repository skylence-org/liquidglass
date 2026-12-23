import type { Page } from '@playwright/test'

const LATE = 'skipDraws() goes before the scripts that wrap the draws: after them it takes their wrappers off'

/**
 * Makes the page's WebGL2 draws and mipmaps do nothing, for tests that read no pixels: the frame
 * loop, the springs, the uniforms and the hand-off still run, and the software rasterizer (the cost
 * of a fake frame on CI) is skipped. A script that wraps these calls to count them wraps the stub, so
 * it still sees every call; added before this one it would count nothing, and the test fails on it.
 * Tests that read pixels keep the real draws.
 */
export async function skipDraws(page: Page): Promise<void> {
  // What an init script throws is the page's error alone: thrown again here, it is the test's.
  page.on('pageerror', (error) => {
    if (error.message.includes(LATE)) throw error
  })
  await page.addInitScript((late) => {
    const P = WebGL2RenderingContext.prototype
    for (const name of ['drawArrays', 'generateMipmap'] as const) {
      if (!Function.prototype.toString.call(P[name]).includes('[native code]')) throw new Error(late)
      P[name] = (): void => {}
    }
  }, LATE)
}
