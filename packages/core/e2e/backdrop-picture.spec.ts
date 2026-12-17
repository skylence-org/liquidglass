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

/** Records, in the page, the textures an ImageData was uploaded into (and on which frame), and the textures deleted. */
async function spyTextures(page: Parameters<typeof mount>[0]): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as TestWindow & {
      spy?: { loaded: WebGLTexture[]; frames: number[]; whole: number; deleted: WebGLTexture[] }
    }
    const spy = { loaded: [] as WebGLTexture[], frames: [] as number[], whole: 0, deleted: [] as WebGLTexture[] }
    w.spy = spy
    const proto = WebGL2RenderingContext.prototype
    // They are applied with the context as `this` below.
    // oxlint-disable-next-line typescript/unbound-method
    const sub = proto.texSubImage2D
    // oxlint-disable-next-line typescript/unbound-method
    const full = proto.texImage2D
    // oxlint-disable-next-line typescript/unbound-method
    const drop = proto.deleteTexture
    // It runs in the page (page.evaluate), where nothing from this module's scope exists.
    // oxlint-disable-next-line unicorn/consistent-function-scoping
    const bound = (gl: WebGL2RenderingContext): WebGLTexture => gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture
    proto.texSubImage2D = function (this: WebGL2RenderingContext, ...args: unknown[]) {
      if (args.at(-1) instanceof ImageData) {
        spy.loaded.push(bound(this))
        spy.frames.push(Number(document.timeline.currentTime))
      }
      Reflect.apply(sub, this, args)
    }
    proto.texImage2D = function (this: WebGL2RenderingContext, ...args: unknown[]) {
      if (args.at(-1) instanceof ImageData) {
        spy.loaded.push(bound(this))
        spy.whole++
      }
      Reflect.apply(full, this, args)
    }
    proto.deleteTexture = function (this: WebGL2RenderingContext, texture: WebGLTexture | null) {
      if (texture !== null) spy.deleted.push(texture)
      drop.call(this, texture)
    }
  })
}

type Spied = TestWindow & { spy?: { loaded: WebGLTexture[]; frames: number[]; whole: number; deleted: WebGLTexture[] } }

test('a large backdrop is uploaded in two halves, on two frames', async ({ page }) => {
  await mount(page)
  await spyTextures(page)
  // 2400 x 1800: over the size that is split.
  expect(await overPicture(page, 3)).toBe('webgl2')
  const spy = await page.evaluate(() => {
    const s = (window as unknown as Spied).spy
    return { whole: s?.whole, halves: s?.frames.length, frames: new Set(s?.frames).size }
  })
  expect(spy).toEqual({ whole: 0, halves: 2, frames: 2 })
  expect(dominant(await pixel(page, 150, 150))).toBe('red')
  expect(dominant(await pixel(page, 250, 250))).toBe('yellow')
})

test("a backdrop's texture goes with its last glass", async ({ page }) => {
  await mount(page)
  await spyTextures(page)
  await overPicture(page, 1)
  const freed = await page.evaluate(async () => {
    const w = window as unknown as Spied
    // Another glass keeps the renderer alive.
    const other = document.createElement('div')
    other.style.cssText = 'position:absolute;left:500px;top:100px;width:100px;height:100px'
    document.body.append(other)
    const scene = document.querySelector<HTMLCanvasElement>('#scene')
    if (scene === null || w.spy === undefined) throw new Error('missing')
    w.lg.createGlass(other, { backdrop: scene })
    const texture = w.spy.loaded[0]
    w.glass?.destroy()
    // oxlint-disable-next-line unicorn/consistent-function-scoping
    const frame = (): Promise<number> =>
      new Promise((resolve) => {
        requestAnimationFrame(resolve)
      })
    await frame()
    await frame()
    return texture !== undefined && w.spy.deleted.includes(texture)
  })
  expect(freed).toBe(true)
})

test('two glasses on one large backdrop still take it in two frames', async ({ page }) => {
  await mount(page)
  await spyTextures(page)
  await page.evaluate(async () => {
    const w = window as unknown as Spied
    const scene = document.querySelector<HTMLCanvasElement>('#scene')
    const element = document.querySelector<HTMLElement>('#glass')
    if (scene === null || element === null) throw new Error('missing element')
    // 2400 x 1800: over the size that is split.
    const picture = new OffscreenCanvas(innerWidth * 3, innerHeight * 3)
    const ctx = picture.getContext('2d')
    if (ctx === null) throw new Error('no 2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, picture.width, picture.height)
    ctx.drawImage(scene, 0, 0, 1200, 1200)
    const data = ctx.getImageData(0, 0, picture.width, picture.height)
    const other = document.createElement('div')
    other.style.cssText = 'position:absolute;left:500px;top:100px;width:100px;height:100px'
    document.body.append(other)
    // Both glasses, drawn on the same frames.
    w.lg.createGlass(element, { backdrop: data })
    w.lg.createGlass(other, { backdrop: data })
    // oxlint-disable-next-line unicorn/consistent-function-scoping
    const frame = (): Promise<number> =>
      new Promise((resolve) => {
        requestAnimationFrame(resolve)
      })
    await frame()
    await frame()
    await frame()
  })
  const spy = await page.evaluate(() => {
    const s = (window as unknown as Spied).spy
    return { halves: s?.frames.length, frames: new Set(s?.frames).size }
  })
  expect(spy).toEqual({ halves: 2, frames: 2 })
  expect(await page.locator('[data-glass-tier="webgl2"]').count()).toBe(2)
})

test('a large canvas backdrop is uploaded in two halves too', async ({ page }) => {
  await mount(page)
  await page.evaluate(() => {
    const w = window as unknown as TestWindow
    const scene = document.querySelector<HTMLCanvasElement>('#scene')
    const element = document.querySelector<HTMLElement>('#glass')
    if (scene === null || element === null) throw new Error('missing element')
    // 2400 x 1800 device px over the 800 x 600 viewport: over the size that is split.
    const big = document.createElement('canvas')
    big.width = 2400
    big.height = 1800
    big.style.cssText = 'position:fixed;left:0;top:0;width:800px;height:600px;visibility:hidden'
    document.body.append(big)
    const ctx = big.getContext('2d')
    if (ctx === null) throw new Error('no 2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, 2400, 1800)
    ctx.drawImage(scene, 0, 0, 1200, 1200)
    scene.style.visibility = 'hidden'
    w.glass = w.lg.createGlass(element, { backdrop: big })
  })
  await page.waitForSelector('#glass[data-glass-tier="webgl2"]', { timeout: 3000 })
  expect(dominant(await pixel(page, 150, 150))).toBe('red')
  expect(dominant(await pixel(page, 250, 250))).toBe('yellow')
})

test('an error left by other GL work does not refuse the backdrop', async ({ page }) => {
  await mount(page)
  await page.evaluate(() => {
    const w = window as unknown as TestWindow
    const scene = document.querySelector<HTMLCanvasElement>('#scene')
    const element = document.querySelector<HTMLElement>('#glass')
    if (scene === null || element === null) throw new Error('missing element')
    w.glass = w.lg.createGlass(element, { backdrop: scene })
    // Before the glass's first frame, the shared context is left with an error of someone else's.
    w.gl?.enable(0x1234)
  })
  await page.waitForSelector('#glass[data-glass-tier="webgl2"]', { timeout: 3000 })
})
