import { expect, test } from '@playwright/test'

import { dominant, frames, mount, pixel, tierOf, type TestWindow } from './backdrop-page.ts'

// An ImageData backdrop: a picture of the viewport (what the page-picture export makes), not an element on the page.

/** Puts glass on #glass over an ImageData of the viewport at `scale` device px per CSS px, the scene hidden. */
async function overPicture(page: Parameters<typeof mount>[0], scale: number): Promise<string | undefined> {
  await page.evaluate((s) => {
    const w = window as unknown as TestWindow & { picture?: ImageData }
    const scene = document.querySelector<HTMLCanvasElement>('#scene')
    const element = document.querySelector<HTMLElement>('#glass')
    if (scene === null || element === null) throw new Error('missing element')
    // The picture: the page as it is (white, the scene at the top left), at scale s.
    const picture = new OffscreenCanvas(Math.round(innerWidth * s), Math.round(innerHeight * s))
    const ctx = picture.getContext('2d')
    if (ctx === null) throw new Error('no 2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, picture.width, picture.height)
    ctx.drawImage(scene, 0, 0, 400 * s, 400 * s)
    w.picture = ctx.getImageData(0, 0, picture.width, picture.height)
    scene.style.visibility = 'hidden'
    w.glass = w.lg.createGlass(element, { backdrop: w.picture })
  }, scale)
  await frames(page)
  return tierOf(page)
}

for (const scale of [1, 2]) {
  test(`an ImageData at scale ${scale} is a picture of the viewport`, async ({ page }) => {
    await mount(page)
    expect(await overPicture(page, scale)).toBe('webgl2')
    expect(dominant(await pixel(page, 150, 150))).toBe('red')
    expect(dominant(await pixel(page, 250, 150))).toBe('green')
    expect(dominant(await pixel(page, 150, 250))).toBe('blue')
    expect(dominant(await pixel(page, 250, 250))).toBe('yellow')
  })
}

test('redrawBackdrop uploads a changed ImageData again', async ({ page }) => {
  await mount(page)
  await overPicture(page, 1)
  expect(dominant(await pixel(page, 150, 150))).toBe('red')
  await page.evaluate(() => {
    const w = window as unknown as TestWindow & { picture?: ImageData }
    const picture = w.picture
    if (picture === undefined) throw new Error('no picture')
    // The top left quadrant turns green in place, as a retake would draw it.
    for (let y = 0; y < 200; y++) {
      for (let x = 0; x < 200; x++) picture.data.set([0, 255, 0, 255], (y * picture.width + x) * 4)
    }
    w.lg.redrawBackdrop(picture)
  })
  await frames(page)
  expect(dominant(await pixel(page, 150, 150))).toBe('green')
})
