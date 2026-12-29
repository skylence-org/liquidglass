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

/** Turns the page to a theme as a site does: a class on <html>. */
const theme = (page: Page, scheme: 'light' | 'dark'): Promise<void> =>
  page.evaluate((s) => {
    document.documentElement.className = `scheme-${s}`
  }, scheme)

/** The page's own rules, over the glass's. */
const css = (page: Page, rules: string): Promise<unknown> => page.addStyleTag({ content: rules })

const WHITE = [255, 255, 255]
const DARK = [38, 38, 38]

/** The colour the middle of each glass is drawn in, 0 to 255. */
async function fills(page: Page, ids: string[]): Promise<Record<string, number[]>> {
  const found: Record<string, number[]> = {}
  // One screenshot at a time.
  /* oxlint-disable no-await-in-loop */
  for (const id of ids) {
    const box = await page.locator(`#${id}`).boundingBox()
    if (box === null) throw new Error('missing ' + id)
    found[id] = await pixel(page, Math.round(box.x + box.width / 2), Math.round(box.y + box.height / 2))
  }
  /* oxlint-enable no-await-in-loop */
  return found
}

/** Expects each glass to be drawn in this colour, but for its shading (white is drawn in 231,231,238 at its middle). */
async function expectFills(page: Page, expected: Record<string, number[]>): Promise<void> {
  const drawn = await fills(page, Object.keys(expected))
  for (const [id, colour] of Object.entries(expected)) {
    const off = Math.max(...colour.map((v, i) => Math.abs(v - (drawn[id]?.[i] ?? -999))))
    expect(off, `#${id} is drawn in ${String(drawn[id])}, not ${String(colour)}`).toBeLessThan(30)
  }
}

test('tinted glass, a button group and an action button follow the theme of the page', async ({ page }) => {
  await mount(page, { t: [80, 40, 240, 80] })
  await css(
    page,
    `.scheme-light :is(#t, #g, #b) { background: #fff; border: 1px solid #ff0000 }
    .scheme-dark :is(#t, #g, #b) { background: #262626; border: 1px solid #00ff00 }
    #g, #b { position: absolute; left: 80px; width: 240px; height: 60px }
    #g { top: 160px }
    #b { top: 260px }`,
  )
  await theme(page, 'light')
  await page.evaluate(() => {
    document.body.insertAdjacentHTML(
      'beforeend',
      `<div id="g" role="toolbar" aria-label="Tools"><button type="button" data-glass-item aria-label="One"></button></div>
      <button id="b" type="button" aria-label="Save"></button>`,
    )
    const { lg } = window as unknown as { lg: typeof import('../src/index.ts') }
    const group = document.querySelector<HTMLElement>('#g')
    const button = document.querySelector<HTMLButtonElement>('#b')
    if (group === null || button === null) throw new Error('setup')
    lg.createButtonGroup(group, { material: 'tinted' })
    lg.createActionButton(button, { material: 'tinted', onAction: () => Promise.resolve() })
  })
  await page.waitForFunction(() => document.querySelectorAll('[data-glass-tier="webgl2"]').length === 2)
  await glass(page, ['t'], { material: 'tinted' })
  await run(page, 1000)
  await expectFills(page, { t: WHITE, g: WHITE, b: WHITE })
  await theme(page, 'dark')
  await run(page, 1000)
  await expectFills(page, { t: DARK, g: DARK, b: DARK })
  // (The border is read with the fill.)
  expect(await uniform(page, 'uBorder')).toEqual([0, 1, 0])
  await theme(page, 'light')
  await run(page, 1000)
  await expectFills(page, { t: WHITE, g: WHITE, b: WHITE })
})

test("a tinted group with no colour is white in the dark too, as Liquid Glass UI's is; one with a colour per theme takes it by --glass-scheme", async ({
  page,
}) => {
  await mount(page, { t: [80, 40, 240, 80] })
  await css(
    page,
    `.scheme-dark { --glass-scheme: dark }
    @container style(--glass-scheme: dark) { #own { background: #262626 } }
    [role='toolbar'] { position: absolute; left: 80px; width: 240px; height: 60px }
    #plain { top: 160px }
    #own { top: 260px }`,
  )
  await theme(page, 'light')
  await page.evaluate(() => {
    const { lg } = window as unknown as { lg: typeof import('../src/index.ts') }
    for (const id of ['plain', 'own']) {
      const group = document.createElement('div')
      group.id = id
      group.ariaLabel = id
      group.innerHTML = '<button type="button" data-glass-item aria-label="One"></button>'
      document.body.append(group)
      lg.createButtonGroup(group, { material: 'tinted' })
    }
  })
  await page.waitForFunction(() => document.querySelectorAll('[data-glass-tier="webgl2"]').length === 2)
  await glass(page, ['t'], { material: 'tinted' })
  await run(page, 1000)
  await expectFills(page, { t: WHITE, plain: WHITE, own: WHITE })
  await theme(page, 'dark')
  await run(page, 1000)
  // (#t has no colour of its own: it is drawn in the material's dark fill, 36% of rgb(30 30 32) on the white page.)
  await expectFills(page, { t: [174, 174, 175], plain: WHITE, own: DARK })
  await theme(page, 'light')
  await run(page, 1000)
  await expectFills(page, { t: WHITE, plain: WHITE, own: WHITE })
})

test('tinted glass ends in the colours of the new theme where they fade in', async ({ page }) => {
  // A fill that fades itself, one that is given a colour that fades, and one that lets a panel show that fades.
  await mount(page, { own: [80, 40, 240, 80], given: [80, 160, 240, 80] })
  await css(
    page,
    `@property --fill { syntax: '<color>'; inherits: true; initial-value: #fff }
    .scheme-light { --fill: #fff }
    .scheme-dark { --fill: #262626 }
    .scheme-light :is(#own, #panel) { background: #fff }
    .scheme-dark :is(#own, #panel) { background: #262626 }
    #given { background: var(--fill) }
    #panel { position: absolute; left: 60px; top: 260px; width: 280px; height: 120px }
    #on { position: absolute; inset: 20px; background: rgb(38 38 38 / 0.5) }`,
  )
  await theme(page, 'light')
  await page.evaluate(() => {
    document.body.insertAdjacentHTML('beforeend', '<div id="panel"><div id="on" data-glass></div></div>')
  })
  await glass(page, ['own', 'given', 'on'], { material: 'tinted' })
  await run(page, 1000)
  await expectFills(page, { own: WHITE, given: WHITE, on: [147, 147, 147] })
  // (Important, as the rule a site puts on everything while its theme turns often is.)
  await css(
    page,
    `html { transition: --fill 300ms linear }
    #own, #panel { transition: background-color 300ms linear !important }`,
  )
  // The fades stand still half way (CSS transitions do not run on the page's clock), however long the glass has.
  await page.evaluate(() => {
    document.documentElement.className = 'scheme-dark'
    for (const fade of document.getAnimations()) {
      fade.pause()
      fade.currentTime = 150
    }
  })
  await run(page, 1000)
  const between = await fills(page, ['given', 'on'])
  expect(between['given']?.[0]).toBeGreaterThan(100)
  expect(between['on']?.[0]).toBeGreaterThan(70)
  expect(await tierOf(page, 'own')).toBe('webgl2')
  await expectFills(page, { own: DARK })
  await page.evaluate(async () => {
    const fades = document.getAnimations()
    const ended = new Promise<void>((resolve) => {
      let left = fades.length
      document.addEventListener('transitionend', () => {
        if (--left === 0) resolve()
      })
    })
    for (const fade of fades) fade.finish()
    await ended
  })
  await run(page, 1000)
  await expectFills(page, { own: DARK, given: DARK, on: DARK })
})
