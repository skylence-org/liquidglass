import { expect, test, type Page } from '@playwright/test'

import { glass, mount, run, scaleOf, uniform } from './interactive-page.ts'

// Tinted glass (createGlass with `material: 'tinted'`), in every engine: glass in the element's own
// background colour, drawn with no backdrop, over the four-colour scene (which must not show
// through it).

const BLUE = 'background:#3b82f6'

/** The colour of the page at (x, y), 0 to 255, from a screenshot. */
async function pixel(page: Page, x: number, y: number): Promise<number[]> {
  const shot = await page.screenshot({ clip: { x, y, width: 1, height: 1 } })
  return page.evaluate(
    async (bytes) => {
      const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
      const canvas = new OffscreenCanvas(1, 1)
      const ctx = canvas.getContext('2d')
      ctx?.drawImage(image, 0, 0, 1, 1)
      return [...(ctx?.getImageData(0, 0, 1, 1).data ?? [])].slice(0, 3)
    },
    [...shot],
  )
}

const tierOf = (page: Page, id: string): Promise<string | undefined> =>
  page.evaluate((i) => document.querySelector<HTMLElement>(`#${i}`)?.dataset['glassTier'], id)

test("tinted glass draws on the webgl2 tier with no backdrop, in the element's own colour", async ({ page }) => {
  // Over the red | green edge at x = 200: nothing behind it shows through.
  await mount(page, { t: [80, 120, 240, 80, BLUE] })
  await glass(page, ['t'], { material: 'tinted', interactive: false })
  expect(await tierOf(page, 't')).toBe('webgl2')
  const element = await page.evaluate(() => {
    const t = document.querySelector<HTMLElement>('#t')
    const s = t === null ? null : getComputedStyle(t)
    return { tone: t?.dataset['glassTone'], fill: s?.backgroundColor, material: t?.dataset['glassMaterial'] }
  })
  // Its own fill is hidden (the canvas paints it), and it says no tone: its text is yours.
  expect(element).toEqual({ tone: undefined, fill: 'rgba(0, 0, 0, 0)', material: 'tinted' })
  expect(await uniform(page, 'uColor')).toEqual([0.2314, 0.5098, 0.9647])
  expect(await uniform(page, 'uTextured')).toEqual([0])
  const left = await pixel(page, 190, 160)
  const right = await pixel(page, 210, 160)
  for (const [r, g, b] of [left, right]) {
    expect(b).toBeGreaterThan(200)
    expect(r).toBeLessThan(110)
    expect(g).toBeLessThan(170)
  }
  expect(Math.max(...left.map((v, i) => Math.abs(v - (right[i] ?? 0))))).toBeLessThan(6)
})

/**
 * The mouse comes onto #t, or leaves it, and a hover rule's colour with it. Both are made in the page: the real pointer
 * (on CI Firefox has one, over the middle of its window) can take a real :hover away between two steps. Heard or not, it
 * changes no colour here.
 */
const hover = (page: Page, on: boolean): Promise<void> =>
  page.evaluate((over) => {
    const rule = document.querySelector<HTMLStyleElement>('#hover')
    if (rule?.sheet) rule.sheet.disabled = !over
    const type = over ? 'pointerenter' : 'pointerleave'
    document.querySelector('#t')?.dispatchEvent(new PointerEvent(type, { pointerType: 'mouse' }))
  }, on)

test('a new colour cross-fades in, and a hover with a colour of its own is taken', async ({ page }) => {
  await mount(page, { t: [80, 160, 240, 80, BLUE] }, '#fff', { skipDraws: true })
  // (Important: the colour set on the element's style below would win over a hover rule otherwise.)
  await page.evaluate(() => {
    const rule = Object.assign(document.createElement('style'), { id: 'hover' })
    rule.textContent = '#t { background: #ef4444 !important }'
    document.head.append(rule)
    if (rule.sheet) rule.sheet.disabled = true
  })
  await glass(page, ['t'], { material: 'tinted' })
  await page.evaluate(() => {
    document.querySelector<HTMLElement>('#t')?.style.setProperty('background', '#22c55e')
  })
  await run(page, 32)
  const between = await uniform(page, 'uColor')
  // Two frames in, on its way from blue to green.
  expect(between[1]).toBeGreaterThan(0.51)
  expect(between[1]).toBeLessThan(0.77)
  await run(page, 600)
  expect(await uniform(page, 'uColor')).toEqual([0.1333, 0.7725, 0.3686])
  await hover(page, true)
  await run(page, 1000)
  expect(await uniform(page, 'uColor')).toEqual([0.9373, 0.2667, 0.2667])
  await hover(page, false)
  await run(page, 1000)
  expect(await uniform(page, 'uColor')).toEqual([0.1333, 0.7725, 0.3686])
})

test('interactive tinted glass swells and lights up under a press, as clear glass does', async ({ page }) => {
  await mount(page, { t: [80, 160, 240, 80, BLUE] }, '#fff', { skipDraws: true })
  await glass(page, ['t'], { material: 'tinted' })
  await page.mouse.move(230, 190)
  await page.mouse.down()
  await run(page, 2500)
  expect(await scaleOf(page, 't')).toBe(1.05)
  expect((await uniform(page, 'uLight'))[3]).toBeCloseTo(0.3, 2)
  expect(await uniform(page, 'uBevel')).toEqual([62])
  await page.mouse.up()
  await page.mouse.move(600, 500)
  await run(page, 3000)
  expect(await scaleOf(page, 't')).toBe(1)
})

test('tinted glass it cannot paint (a background image) stays on the tier below', async ({ page }) => {
  // Beside one it can paint: once that one has drawn, both have had their frames.
  await mount(
    page,
    {
      t: [80, 160, 240, 80, 'background:linear-gradient(#3b82f6, #ef4444)'],
      ok: [80, 300, 240, 80, BLUE],
    },
    '#fff',
    { skipDraws: true },
  )
  await page.evaluate(() => {
    const w = window as unknown as { lg: typeof import('../src/index.ts') }
    for (const id of ['t', 'ok']) {
      const element = document.querySelector<HTMLElement>(`#${id}`)
      if (element !== null) w.lg.createGlass(element, { material: 'tinted' })
    }
  })
  await page.waitForFunction(() => document.querySelector<HTMLElement>('#ok')?.dataset['glassTier'] === 'webgl2')
  expect(await tierOf(page, 't')).not.toBe('webgl2')
  // It drops to the gradient's own look: nothing hides it.
  const fill = await page.evaluate(
    () => getComputedStyle(document.querySelector('#t') ?? document.body).backgroundImage,
  )
  expect(fill).toContain('linear-gradient')
})
