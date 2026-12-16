import { expect, test } from '@playwright/test'

import {
  canvasStyle,
  counts,
  edge,
  glass,
  hold,
  mount,
  run,
  scaleOf,
  uniform,
  type TestWindow,
} from './interactive-page.ts'

// Interactive glass (createGlass with `interactive: true`) on the webgl2 tier, in every engine:
// the swell, the lights, the frame loop and the scaled host. Once the glass has drawn, the page's
// clock stands still and each test moves it on (`run`): the springs then step the same 16 ms frames
// on a slow machine as on a fast one.

test('interactive glass swells under a hover and a press, lights up, and comes back to rest', async ({ page }) => {
  // It steps hover, press and rest frame by frame; CI's software GL draws each one slowly.
  test.setTimeout(60_000)
  await mount(page, { glass: [80, 160, 240, 80] })
  await glass(page, ['glass'])
  const rest = await canvasStyle(page, 'glass')
  expect(await scaleOf(page, 'glass')).toBe(1)
  expect(await uniform(page, 'uHalf')).toEqual([180, 60])
  await page.mouse.move(230, 190)
  await run(page, 2500)
  expect(await scaleOf(page, 'glass')).toBe(1.04)
  expect((await uniform(page, 'uHalf'))[1]).toBeGreaterThan(60)
  await page.mouse.down()
  await run(page, 2500)
  expect(await scaleOf(page, 'glass')).toBe(1.05)
  expect((await uniform(page, 'uGlow'))[3]).toBeCloseTo(3.55, 2)
  expect((await uniform(page, 'uLight'))[3]).toBeCloseTo(0.3, 2)
  expect(await uniform(page, 'uBevel')).toEqual([62])
  await page.mouse.up()
  await page.mouse.move(600, 500)
  await run(page, 3000)
  expect(await scaleOf(page, 'glass')).toBe(1)
  expect(await uniform(page, 'uGlow')).toEqual([0, 0, 0, 0])
  expect(await uniform(page, 'uLight')).toEqual([0, 0, 1, 0])
  expect(await uniform(page, 'uHalf')).toEqual([180, 60])
  expect(await canvasStyle(page, 'glass')).toBe(rest)
})

test('glass without the option never moves, and asks for no frame under the pointer', async ({ page }) => {
  await mount(page, { glass: [80, 160, 240, 80] })
  await glass(page, ['glass'], { interactive: false })
  await run(page, 200)
  const before = await counts(page)
  await page.mouse.move(230, 190)
  await page.mouse.down()
  await run(page, 300)
  await page.mouse.up()
  await page.mouse.move(600, 500)
  await run(page, 300)
  expect(await scaleOf(page, 'glass')).toBe(1)
  expect((await counts(page)).frames).toBe(before.frames)
  expect(await uniform(page, 'uLightMix')).toEqual([0])
})

test('the frame loop stops once the glass rests', async ({ page }) => {
  await mount(page, { glass: [80, 160, 240, 80] })
  await glass(page, ['glass'])
  await page.mouse.move(230, 190)
  await page.mouse.down()
  await run(page, 200)
  await page.mouse.up()
  await page.mouse.move(600, 500)
  await run(page, 3000)
  expect(await scaleOf(page, 'glass')).toBe(1)
  const settled = await counts(page)
  await run(page, 500)
  expect((await counts(page)).frames).toBe(settled.frames)
})

test('the frame loop also rests while the glass is hovered, and while it is held down', async ({ page }) => {
  await mount(page, { glass: [80, 160, 240, 80] })
  await glass(page, ['glass'])
  await page.mouse.move(230, 190)
  await run(page, 3000)
  const hovered = await counts(page)
  await run(page, 500)
  expect((await counts(page)).frames).toBe(hovered.frames)
  await page.mouse.down()
  await run(page, 3000)
  const held = await counts(page)
  await run(page, 500)
  expect((await counts(page)).frames).toBe(held.frames)
  expect(await scaleOf(page, 'glass')).toBe(1.05)
  await page.mouse.up()
})

test('glasses of two sizes swell without reading styles or making pictures again', async ({ page }) => {
  // Two glasses step frame by frame; CI's software GL draws them slowly (it ran past 30 s once).
  test.setTimeout(60_000)
  await mount(page, { a: [40, 40, 240, 80], b: [40, 300, 120, 48] })
  await glass(page, ['a', 'b'])
  const press = async (x: number, y: number): Promise<void> => {
    await page.mouse.move(x, y)
    await page.mouse.down()
    await run(page, 150)
    await page.mouse.up()
    await run(page, 150)
  }
  const round = async (): Promise<void> => {
    await press(160, 80)
    await press(100, 324)
    await page.mouse.move(600, 500)
    await run(page, 3000)
    expect(await scaleOf(page, 'a')).toBe(1)
    expect(await scaleOf(page, 'b')).toBe(1)
  }
  await round()
  const first = await counts(page)
  await round()
  const second = await counts(page)
  expect(second.frames).toBeGreaterThan(first.frames)
  expect(second.styles).toBe(first.styles)
  // A glass that rests gives its pictures back (pictures.ts, Kept): each round makes the two of
  // each glass again once, never one per frame of a swell.
  expect(second.textures - first.textures).toBeLessThanOrEqual(4)
})

test('under reduced motion the glass neither swells nor flashes, and the light under a press comes at once', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mount(page, { glass: [80, 160, 240, 80] })
  await glass(page, ['glass'])
  await page.mouse.move(230, 190)
  await run(page, 300)
  expect(await scaleOf(page, 'glass')).toBe(1)
  await page.mouse.down()
  await run(page, 50)
  expect(await uniform(page, 'uLight')).toEqual([45, -15, 270, 0.3])
  expect(await scaleOf(page, 'glass')).toBe(1)
  expect(await uniform(page, 'uGlow')).toEqual([0, 0, 0, 0])
  expect(await uniform(page, 'uHalf')).toEqual([180, 60])
  await page.mouse.up()
  await run(page, 50)
  expect(await uniform(page, 'uLight')).toEqual([0, 0, 1, 0])
})

test('pressed glass shows what lies behind it from where it is, scaled about its centre', async ({ page }) => {
  // Two clear glasses over the red | green edge at x = 200: one centred on it, one whose centre is
  // 40 px left of it. At rest the edge shows where it is on the page, along the rows through their
  // centres.
  await mount(page, { centred: [80, 120, 240, 80], beside: [40, 10, 240, 80] })
  await glass(page, ['centred', 'beside'], { tint: 0 })
  expect(await edge(page, 160, 150, 260)).toBe(200)
  expect(await edge(page, 50, 150, 260)).toBe(200)
  // (Each frame draws two glasses: on CI's software GL a second of them takes a few seconds.)
  test.setTimeout(60_000)
  const pressed = async (id: string, x: number, y: number, centre: number): Promise<number> => {
    await page.mouse.move(x, y)
    await page.mouse.down()
    await run(page, 1200)
    expect(await scaleOf(page, id)).toBe(1.05)
    const at = await edge(page, y, 150, 260)
    await page.mouse.up()
    // How far the edge is from where it shows through glass scaled 1.05 about its centre.
    return Math.abs(at - (centre + (200 - centre) * 1.05))
  }
  expect(await pressed('centred', 150, 160, 200)).toBeLessThanOrEqual(1)
  expect(await pressed('beside', 100, 50, 160)).toBeLessThanOrEqual(1)
})

test('the glass says whether it is light or dark, for the text on it', async ({ page }) => {
  await mount(page, { glass: [80, 160, 240, 80] }, '#1c1c1e')
  await glass(page, ['glass'], { interactive: false })
  const tone = (): Promise<string | undefined> =>
    page.evaluate(() => document.querySelector<HTMLElement>('#glass')?.dataset['glassTone'])
  expect(await tone()).toBe('dark')
  await page.evaluate(() => {
    document.documentElement.style.background = '#fff'
    document.body.style.background = '#fff'
  })
  await run(page, 100)
  expect(await tone()).toBe('light')
  await page.evaluate(() => {
    ;(window as unknown as TestWindow).glasses['glass']?.destroy()
  })
  expect(await tone()).toBeUndefined()
})

test('Space on the focused glass lights its centre without scaling it, until the key is up', async ({ page }) => {
  await mount(page, { glass: [80, 160, 240, 80] })
  await glass(page, ['glass'])
  await page.focus('#glass')
  await page.keyboard.down(' ')
  await run(page, 1000)
  expect(await uniform(page, 'uLight')).toEqual([0, 0, 270, 0.3])
  const glow = await uniform(page, 'uGlow')
  expect(glow.slice(0, 2)).toEqual([0, 0])
  expect(glow[3]).toBeGreaterThan(0)
  expect(await scaleOf(page, 'glass')).toBe(1)
  await page.keyboard.up(' ')
  await run(page, 3000)
  expect(await uniform(page, 'uLight')).toEqual([0, 0, 1, 0])
  expect(await uniform(page, 'uGlow')).toEqual([0, 0, 0, 0])
  const rested = await counts(page)
  await run(page, 500)
  expect((await counts(page)).frames).toBe(rested.frames)
})

test('interactive glass over a backdrop it cannot show stays still', async ({ page }) => {
  await mount(page, { glass: [80, 160, 240, 80] })
  await page.waitForFunction(() => document.querySelector<HTMLImageElement>('#foreign')?.complete === true)
  await page.evaluate(() => {
    const w = window as unknown as TestWindow
    const element = document.querySelector<HTMLElement>('#glass')
    const foreign = document.querySelector<HTMLImageElement>('#foreign')
    if (element === null || foreign === null) throw new Error('setup')
    w.glasses['glass'] = w.lg.createGlass(element, { backdrop: foreign, interactive: true })
  })
  await hold(page)
  await run(page, 200)
  expect(await page.evaluate(() => document.querySelector<HTMLElement>('#glass')?.dataset['glassTier'])).not.toBe(
    'webgl2',
  )
  await page.mouse.move(230, 190)
  await page.mouse.down()
  await run(page, 300)
  expect(await scaleOf(page, 'glass')).toBe(1)
  // (The loop runs for about a second after the mouse comes onto the page, as the cursor light comes in.)
  await run(page, 1500)
  const still = await counts(page)
  await run(page, 300)
  expect((await counts(page)).frames).toBe(still.frames)
  await page.mouse.up()
})
