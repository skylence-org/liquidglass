import { expect, test, type Page } from '@playwright/test'

import { canvasStyle, counts, glass, mount, run, scaleOf } from './interactive-page.ts'

// The pull of a held glass (createGlass with `interactive: true, pull: true`), in every engine, on
// the page's clock. The numbers are Liquid Glass UI's: recorded from its button glass with
// tools/reference/trace.mjs (`drag`), where ours and theirs agree on every frame.

/** The element's CSS translate, along x and y (0 where none is set). */
async function translateOf(page: Page, id: string): Promise<[number, number]> {
  const value = await page.evaluate((i) => document.querySelector<HTMLElement>(`#${i}`)?.style.translate ?? '', id)
  const [x = 0, y = 0] = value === '' ? [] : value.split(' ').map((v) => Number(v.replace('px', '')))
  return [x, y]
}

/** The element's CSS scale, along x and y. */
async function scalesOf(page: Page, id: string): Promise<[number, number]> {
  const value = await page.evaluate((i) => document.querySelector<HTMLElement>(`#${i}`)?.style.scale ?? '', id)
  const [x = 1, y = x] = value === '' ? [] : value.split(' ').map(Number)
  return [x, y]
}

/** Presses at (x, y) and drags `dx` px right over 19 frames (304 ms), then holds for 208 ms. */
async function drag(page: Page, x: number, y: number, dx: number): Promise<void> {
  await page.mouse.move(x, y)
  await page.mouse.down()
  // One step of the mouse a frame, in order: each frame must see the one before it.
  for (let i = 1; i <= 19; i++) {
    // oxlint-disable-next-line no-await-in-loop
    await page.mouse.move(x + (dx * i) / 19, y)
    // oxlint-disable-next-line no-await-in-loop
    await run(page, 16)
  }
  await run(page, 208)
}

/**
 * Lets go, and runs `ms` with the mouse moved to where it is before each frame, as the recording
 * does (glass that swings back from under a resting mouse hears it leave on the browser's own timer
 * otherwise), then runs 1.5 s more for the springs' last ripple.
 */
async function letGo(page: Page, x: number, y: number, ms: number): Promise<void> {
  await page.mouse.up()
  for (let at = 0; at < ms; at += 16) {
    // oxlint-disable-next-line no-await-in-loop
    await page.mouse.move(x, y)
    // oxlint-disable-next-line no-await-in-loop
    await run(page, 16)
  }
  await run(page, 1500)
}

test("a held glass follows the drag, stretched along it, and swings back to rest, on Liquid Glass UI's numbers", async ({
  page,
}) => {
  // Small glass (64 × 40) follows the pointer from where it was pressed.
  await mount(page, { small: [100, 180, 64, 40] }, '#fff', { skipDraws: true })
  await glass(page, ['small'], { pull: true })
  await drag(page, 132, 200, 40)
  const [x, y] = await translateOf(page, 'small')
  expect(x).toBeCloseTo(8.399, 2)
  // (Firefox gives -0.001 px here: its box on screen is that far from the one the others give.)
  expect(y).toBeCloseTo(0, 2)
  const [sx, sy] = await scalesOf(page, 'small')
  expect(sx).toBeCloseTo(1.15015, 3)
  expect(sy).toBeCloseTo(1.04556, 3)
  // The canvas undoes the stretch about the glass's centre, and keeps the room of the longest pull.
  expect(await canvasStyle(page, 'small')).toContain('width:88px;height:86px;scale:0.9384')
  await letGo(page, 172, 200, 800)
  expect(await translateOf(page, 'small')).toEqual([0, 0])
  expect(await scaleOf(page, 'small')).toBe(1)
  const rested = await counts(page)
  await run(page, 500)
  expect((await counts(page)).frames).toBe(rested.frames)
  expect(await canvasStyle(page, 'small')).toBe('left:-8px;top:-10px;width:80px;height:86px')
})

test('larger glass moves only once the pointer is past its edge, by how far past', async ({ page }) => {
  await mount(page, { wide: [80, 160, 240, 80] }, '#fff', { skipDraws: true })
  await glass(page, ['wide'], { pull: true })
  // 10 px inside the right edge, then 30 px past it.
  await drag(page, 310, 200, 40)
  const [x] = await translateOf(page, 'wide')
  expect(x).toBeCloseTo(6.175, 2)
  const [sx, sy] = await scalesOf(page, 'wide')
  expect(sx).toBeCloseTo(1.06358, 3)
  expect(sy).toBeCloseTo(1.04328, 3)
  await letGo(page, 350, 200, 800)
  expect(await translateOf(page, 'wide')).toEqual([0, 0])
})

test('a press that does not move clicks and moves nothing; the keys move nothing', async ({ page }) => {
  await mount(page, { small: [100, 180, 64, 40] }, '#fff', { skipDraws: true })
  await glass(page, ['small'], { pull: true })
  await page.evaluate(() => {
    const w = window as unknown as { clicks: number }
    w.clicks = 0
    document.querySelector('#small')?.addEventListener('click', () => {
      w.clicks++
    })
  })
  await page.mouse.move(132, 200)
  await page.mouse.down()
  await run(page, 300)
  expect(await translateOf(page, 'small')).toEqual([0, 0])
  await page.mouse.up()
  await run(page, 100)
  expect(await page.evaluate(() => (window as unknown as { clicks: number }).clicks)).toBe(1)
  await page.focus('#small')
  await page.keyboard.down(' ')
  await run(page, 300)
  expect(await translateOf(page, 'small')).toEqual([0, 0])
  await page.keyboard.up(' ')
})

test("the pull adds to the element's own translate, and gives it back", async ({ page }) => {
  await mount(page, { small: [100, 180, 64, 40] }, '#fff', { skipDraws: true })
  await page.addStyleTag({ content: '#small { translate: 10px 0 }' })
  await glass(page, ['small'], { pull: true })
  const box = async (): Promise<number> => (await page.locator('#small').boundingBox())?.x ?? Number.NaN
  const rest = await box()
  expect(rest).toBe(110)
  await drag(page, 142, 200, 40)
  // The pull is added to it (a browser may fold the sum into one length).
  expect(await page.evaluate(() => document.querySelector<HTMLElement>('#small')?.style.translate)).toMatch(/^calc\(/u)
  // Pulled 8.4 px further, and stretched about its centre.
  expect((await box()) - rest).toBeGreaterThan(2)
  await letGo(page, 182, 200, 800)
  expect(await page.evaluate(() => document.querySelector<HTMLElement>('#small')?.style.translate)).toBe('')
  expect(await box()).toBe(rest)
})

test('under reduced motion nothing is pulled', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mount(page, { still: [100, 180, 64, 40] }, '#fff', { skipDraws: true })
  await glass(page, ['still'], { pull: true })
  await drag(page, 132, 200, 40)
  expect(await translateOf(page, 'still')).toEqual([0, 0])
  expect(await scaleOf(page, 'still')).toBe(1)
  await page.mouse.up()
})

test('without the option nothing is pulled', async ({ page }) => {
  await mount(page, { plain: [100, 180, 64, 40] }, '#fff', { skipDraws: true })
  await glass(page, ['plain'])
  await drag(page, 132, 200, 40)
  expect(await translateOf(page, 'plain')).toEqual([0, 0])
  await page.mouse.up()
})
