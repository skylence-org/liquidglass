import { readdirSync } from 'node:fs'

import { expect, test, type Page } from '@playwright/test'

import { dominant, frames, mount, pixel, tierOf, type TestWindow } from './backdrop-page.ts'

// A CSS selector as the backdrop, as Liquid Glass UI's GlassLayer takes it: the glass pictures what its closest ancestor
// that matches holds behind it (the middle chip of their date reel shows the tinted chips beside it, #114).

/** A stage with a green block in it, and #glass over the block, after both in the document. */
async function stage(page: Page): Promise<void> {
  // The painter is a chunk of its own.
  const chunks = readdirSync('packages/core/dist').filter((file) => /^dom-snapshot-.*\.mjs$/u.test(file))
  await Promise.all(
    chunks.map((name) =>
      page.route(`https://liquidglass.test/${name}`, (route) =>
        route.fulfill({ path: `packages/core/dist/${name}`, contentType: 'text/javascript' }),
      ),
    ),
  )
  await mount(page)
  await page.evaluate(() => {
    document.querySelector('#scene')?.remove()
    document.querySelector('#foreign')?.remove()
    document.body.insertAdjacentHTML(
      'afterbegin',
      '<div id="stage" style="position:absolute;left:0;top:0;width:400px;height:400px;background:#fff">' +
        '<div id="block" style="position:absolute;left:80px;top:80px;width:240px;height:240px;background:#00ff00"></div></div>',
    )
    const glass = document.querySelector<HTMLElement>('#glass')
    if (glass === null) throw new Error('missing element')
    document.querySelector('#stage')?.append(glass)
  })
}

const glassOverStage = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const w = window as unknown as TestWindow
    const glass = document.querySelector<HTMLElement>('#glass')
    if (glass === null) throw new Error('missing element')
    w.glass = w.lg.createGlass(glass, { backdrop: '#stage' })
  })

/** What the middle of the glass shows. */
const middle = async (page: Page): Promise<string> => dominant(await pixel(page, 200, 200))

/** What #glass's picture of the page (the first one made) holds at a point of the page. */
const pictured = (page: Page, x: number, y: number): Promise<number[]> =>
  page.evaluate(
    ([px, py]) => {
      const picture = document.querySelector<HTMLCanvasElement>('canvas[data-glass-backdrop]')
      const ctx = picture?.getContext('2d')
      if (picture === null || ctx === null || ctx === undefined || picture.width === 0) return []
      const box = picture.getBoundingClientRect()
      const scale = picture.width / box.width
      return [...ctx.getImageData((px - box.x) * scale, (py - box.y) * scale, 1, 1).data].slice(0, 3)
    },
    [x, y] as const,
  )

/** Counts what is painted into the pictures there are, from here on (`paints`). */
const countPaints = (page: Page): Promise<void> =>
  page.evaluate(() => {
    for (const picture of document.querySelectorAll<HTMLCanvasElement>('canvas[data-glass-backdrop]')) {
      const ctx = picture.getContext('2d')
      if (ctx === null) continue
      const fill = ctx.fillRect.bind(ctx)
      ctx.fillRect = (...box) => {
        document.body.dataset['paints'] = String(Number(document.body.dataset['paints'] ?? 0) + 1)
        fill(...box)
      }
    }
  })

const paints = (page: Page): Promise<number> => page.evaluate(() => Number(document.body.dataset['paints'] ?? 0))

test('a selector backdrop shows what the DOM holds behind the glass, and follows it', async ({ page }) => {
  await stage(page)
  await glassOverStage(page)
  // The first draw of a browser that has just started can take over 5 s in WebKit on CI, and this test comes first.
  await expect.poll(() => tierOf(page), { timeout: 15_000 }).toBe('webgl2')
  await expect.poll(() => middle(page)).toBe('green')
  await page.evaluate(() => {
    const block = document.querySelector<HTMLElement>('#block')
    if (block !== null) block.style.background = '#0000ff'
  })
  await expect.poll(() => middle(page)).toBe('blue')
})

test('a selector backdrop shows the glass beside it, drawn after it', async ({ page }) => {
  await stage(page)
  await glassOverStage(page)
  await expect.poll(() => tierOf(page)).toBe('webgl2')
  await expect.poll(() => middle(page)).toBe('green')
  // Tinted glass under the glass: its colour is on its canvas alone (its own fill is hidden once it draws).
  const own = await page.evaluate(async () => {
    const w = window as unknown as TestWindow
    const beside = document.createElement('div')
    beside.style.cssText =
      'position:absolute;left:120px;top:160px;width:160px;height:80px;border-radius:40px;background:#ff0000'
    document.querySelector('#block')?.after(beside)
    w.lg.createGlass(beside, { material: 'tinted' })
    // Its first frame, read back before the poll below starts to count: the first draw of tinted glass in a run blocks the
    // page for 3 s and more in Firefox and WebKit on CI (a software GPU). Later ones take no time to speak of.
    await new Promise((resolve) => {
      requestAnimationFrame(resolve)
    })
    const canvas = beside.querySelector<HTMLCanvasElement>('canvas[data-glass-canvas]')
    const ctx = canvas?.getContext('2d')
    if (canvas === null || ctx === null || ctx === undefined) throw new Error('not drawn')
    return [...ctx.getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data].slice(0, 3)
  })
  expect(dominant(own)).toBe('red')
  await expect.poll(() => middle(page)).toBe('red')
})

test('glass that CSS carries out of its picture is given the one of where it is, on the way', async ({ page }) => {
  await stage(page)
  await page.evaluate(() => {
    Object.assign(document.querySelector<HTMLElement>('#glass')!.style, { left: '0', width: '40px', height: '40px' })
  })
  await glassOverStage(page)
  await expect.poll(() => tierOf(page)).toBe('webgl2')
  await expect.poll(async () => (await pictured(page, 20, 120)).join()).toBe('255,255,255')
  expect(await pictured(page, 270, 120)).toEqual([0, 0, 0])
  // Half way at once, and all but still there: 500 px in 1000 s.
  await page.evaluate(() => {
    const glass = document.querySelector<HTMLElement>('#glass')!
    glass.style.transition = 'translate 1000s linear'
    getComputedStyle(glass).getPropertyValue('translate')
    glass.style.translate = '500px 0'
    for (const animation of glass.getAnimations()) animation.currentTime = 500_000
  })
  await expect.poll(async () => (await pictured(page, 270, 120)).join()).toBe('0,255,0')
  await expect.poll(async () => dominant(await pixel(page, 270, 120))).toBe('green')
})

test('the picture leaves the glass itself out, and goes with the glass', async ({ page }) => {
  await stage(page)
  await page.evaluate(() => {
    document
      .querySelector('#glass')
      ?.insertAdjacentHTML('beforeend', '<span style="display:block;height:200px;background:#ff00ff"></span>')
  })
  await glassOverStage(page)
  await expect.poll(async () => (await pictured(page, 200, 200)).join()).toBe('0,255,0')
  await page.evaluate(() => {
    ;(window as unknown as TestWindow).glass?.destroy()
  })
  expect(await page.locator('canvas[data-glass-backdrop]').count()).toBe(0)
})

test('two such glasses side by side come to rest: nothing is painted while the page is still', async ({ browser }) => {
  // (One device px per CSS px, in WebKit too: a large picture goes to the GPU over several frames, told apart by the
  // document's timeline, which the test's clock does not move.)
  const page = await browser.newPage({ deviceScaleFactor: 1 })
  // The clock is the test's: a glass is drawn once more into a new buffer 500 ms after its last draw (pictures.ts), and
  // a few frames on a fast machine end before that.
  await page.clock.install()
  await stage(page)
  await page.evaluate(() => {
    const w = window as unknown as TestWindow
    const glass = document.querySelector<HTMLElement>('#glass')
    if (glass === null) throw new Error('missing element')
    const beside = document.createElement('div')
    beside.style.cssText = 'position:absolute;left:100px;top:250px;width:200px;height:60px;border-radius:30px'
    glass.after(beside)
    w.lg.createGlass(glass, { backdrop: '#stage' })
    w.lg.createGlass(beside, { backdrop: '#stage' })
  })
  await expect.poll(() => middle(page)).toBe('green')
  await countPaints(page)
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 10_000))
  /** What is painted while the clock runs `ms`. */
  const painted = async (ms: number): Promise<number> => {
    const before = await paints(page)
    await page.clock.runFor(ms)
    return (await paints(page)) - before
  }
  // (A loop between the two paints in every second: each glass's new buffer had the other's picture painted again.)
  await expect.poll(() => painted(1000)).toBe(0)
  // Past the rest of both (4 s at most).
  expect(await painted(5000)).toBe(0)
  await page.close()
})

test.describe('at 2 device px per CSS px', () => {
  test.use({ deviceScaleFactor: 2 })

  // Each picture is over 2 million px, which go to the GPU in two halves (sources.ts).
  test('two such glasses with large pictures come to rest too', async ({ page }) => {
    await stage(page)
    await page.evaluate(() => {
      const w = window as unknown as TestWindow
      const glass = document.querySelector<HTMLElement>('#glass')
      if (glass === null) throw new Error('missing element')
      const beside = document.createElement('div')
      beside.style.cssText = 'position:absolute;left:320px;top:100px;width:200px;height:200px'
      glass.after(beside)
      w.lg.createGlass(glass, { backdrop: '#stage' })
      w.lg.createGlass(beside, { backdrop: '#stage' })
    })
    // One look at both once they are drawn, and not a poll: on CI's software GPU the first draw of pictures this large
    // holds the page's pixels back for longer than the 5 s a poll waits. (The tier is there before the GPU is done.)
    await page.waitForFunction(() => document.querySelectorAll('[data-glass-tier="webgl2"]').length === 2)
    expect(await middle(page)).toBe('green')
    const smallest = (): Promise<number> =>
      page.evaluate(() => {
        const pictures = [...document.querySelectorAll<HTMLCanvasElement>('canvas[data-glass-backdrop]')]
        return Math.min(...pictures.map(({ width, height }) => width * height))
      })
    await expect.poll(smallest).toBeGreaterThan(2_000_000)
    await countPaints(page)
    const painted = async (count: number): Promise<number> => {
      const before = await paints(page)
      await frames(page, count)
      return (await paints(page)) - before
    }
    // (Each had the other painted again for ever, every few frames.)
    await expect.poll(() => painted(30), { timeout: 15_000 }).toBe(0)
  })
})

test('a selector backdrop is not painted while its glass is off screen, and is once the glass is back', async ({
  page,
}) => {
  await stage(page)
  await glassOverStage(page)
  await expect.poll(() => middle(page)).toBe('green')
  await countPaints(page)
  /** Scrolls the page (3000 px tall) and lets the frames run that hear it and paint for it. */
  const scrollTo = async (top: number): Promise<void> => {
    await page.evaluate((y) => {
      window.scrollTo(0, y)
    }, top)
    await frames(page)
  }
  // The glass, 300 px down the page, and all its rim reaches are above the screen from here on.
  await scrollTo(1500)
  const before = await paints(page)
  await scrollTo(1800)
  await scrollTo(2100)
  // What changes behind it meanwhile is not painted either.
  await page.evaluate(() => {
    const block = document.querySelector<HTMLElement>('#block')
    if (block !== null) block.style.background = '#0000ff'
  })
  await frames(page)
  expect(await paints(page)).toBe(before)
  // Back on screen it shows the page as it is now.
  await scrollTo(0)
  await expect.poll(() => middle(page)).toBe('blue')
  expect(await paints(page)).toBeGreaterThan(before)
})

/** Scrolls the page by `step` px on each of `count` frames of its (stopped) clock, and looks at each. */
async function scrollBy(page: Page, step: number, count: number, look?: () => Promise<void>): Promise<void> {
  for (let i = 0; i < count; i++) {
    // One frame after the other, in order.
    // oxlint-disable-next-line no-await-in-loop
    await page.evaluate(
      (by) =>
        new Promise<void>((resolve) => {
          window.addEventListener(
            'scroll',
            () => {
              resolve()
            },
            { once: true },
          )
          window.scrollBy(0, by)
        }),
      step,
    )
    // oxlint-disable-next-line no-await-in-loop
    await page.clock.runFor(16)
    // oxlint-disable-next-line no-await-in-loop
    await look?.()
  }
}

test('a scroll that carries the glass along with the page paints no picture on the way, and one at its end', async ({
  page,
}) => {
  await page.clock.install()
  await stage(page)
  await glassOverStage(page)
  await expect.poll(() => middle(page)).toBe('green')
  await rest(page)
  await countPaints(page)
  await scrollBy(page, 3, 40)
  expect(await paints(page)).toBe(0)
  expect(dominant(await pixel(page, 200, 80))).toBe('green')
  await page.clock.runFor(5000)
  expect(await paints(page)).toBe(1)
})

/** #stage made 3000 px tall, in bands of 500 px (red, green, blue), and #glass fixed over it. */
const fixedOverBands = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const stageOf = document.querySelector<HTMLElement>('#stage')
    const glass = document.querySelector<HTMLElement>('#glass')
    if (stageOf === null || glass === null) throw new Error('missing element')
    stageOf.style.height = '3000px'
    document.querySelector('#block')?.remove()
    for (let i = 0; i < 6; i++) {
      const band = document.createElement('div')
      band.style.cssText = `position:absolute;left:0;top:${i * 500}px;width:400px;height:500px;background:${['#ff0000', '#00ff00', '#0000ff'][i % 3]}`
      stageOf.prepend(band)
    }
    Object.assign(glass.style, { position: 'fixed', height: '80px' })
  })

test('glass that stays while the page scrolls under it reads one picture for many frames, with no gap', async ({
  page,
}) => {
  await page.clock.install()
  await stage(page)
  await fixedOverBands(page)
  await glassOverStage(page)
  // The middle of the glass is 140 px down the window.
  await expect.poll(async () => dominant(await pixel(page, 200, 140))).toBe('red')
  await rest(page)
  await countPaints(page)
  // A fast scroll, 60 px a frame: on each of them the picture holds what is on screen above, behind and below the glass.
  let top = 0
  await scrollBy(page, 60, 30, async () => {
    top += 60
    for (const y of [90, 140, 190]) {
      const colour = ['red', 'green', 'blue'][Math.floor((top + y) / 500) % 3]
      // oxlint-disable-next-line no-await-in-loop
      expect(dominant(await pictured(page, 200, y)), `${y} px down the window at ${top}`).toBe(colour)
    }
  })
  // The glass's middle is 1940 px down the page: in the fourth band.
  expect(dominant(await pixel(page, 200, 140))).toBe('red')
  expect(await paints(page)).toBeLessThanOrEqual(6)
})

test('what stays on screen between the glass and a page that scrolls is pictured where it is', async ({ page }) => {
  await page.clock.install()
  await stage(page)
  await fixedOverBands(page)
  await page.evaluate(() => {
    // A bar behind the upper part of the glass, which stays at the top of the window as a sticky header does.
    const bar = document.createElement('div')
    bar.style.cssText = 'position:sticky;top:0;width:400px;height:150px;background:#0000ff;z-index:1'
    document.querySelector('#stage')?.prepend(bar)
    document.querySelector<HTMLElement>('#glass')!.style.zIndex = '2'
  })
  await glassOverStage(page)
  await expect.poll(async () => dominant(await pixel(page, 200, 140))).toBe('blue')
  await rest(page)
  await scrollBy(page, 40, 10, async () => {
    expect(dominant(await pictured(page, 200, 140))).toBe('blue')
  })
  expect(dominant(await pixel(page, 200, 140))).toBe('blue')
  // Below the bar the page has gone by: 570 px down it is the green band.
  expect(dominant(await pictured(page, 200, 170))).toBe('green')
})

/**
 * Stops the page's clock and runs it until every glass rests: drawn into its new buffer, its pictures given back (4 s at
 * most). (Stopped 10 s on: the clock runs in real time until then, and WebKit on CI can take over a second to answer.)
 */
async function rest(page: Page): Promise<void> {
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 10_000))
  await page.clock.runFor(5000)
}

/** #glass made 80 px tall, and an element put below it on the stage, clear of it, around (200, 240). */
const besideGlass = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const glass = document.querySelector<HTMLElement>('#glass')
    if (glass === null) throw new Error('missing element')
    glass.style.height = '80px'
    const beside = document.createElement('div')
    beside.id = 'beside'
    beside.style.cssText =
      'position:absolute;left:120px;top:200px;width:160px;height:80px;--glass-blur:0px;--glass-tint:transparent;--glass-shadow:none'
    glass.after(beside)
  })

test('the glass beside it whose own backdrop is painted anew is pictured anew', async ({ page }) => {
  await page.clock.install()
  await stage(page)
  await besideGlass(page)
  await glassOverStage(page)
  await page.evaluate(() => {
    const w = window as unknown as TestWindow & { paint: (colour: number[]) => void }
    const beside = document.querySelector<HTMLElement>('#beside')
    if (beside === null) throw new Error('missing element')
    const picture = new ImageData(400, 400)
    w.paint = (colour) => {
      for (let i = 0; i < picture.data.length; i += 4) picture.data.set(colour, i)
      w.lg.redrawBackdrop(picture)
    }
    w.paint([255, 0, 0, 255])
    w.lg.createGlass(beside, { backdrop: picture })
  })
  await expect.poll(async () => dominant(await pictured(page, 200, 240))).toBe('red')
  await rest(page)
  // The same glass in the same place, over other pixels: nothing in the document changes.
  await page.evaluate(() => {
    ;(window as unknown as { paint: (colour: number[]) => void }).paint([0, 0, 255, 255])
  })
  await page.clock.runFor(5000)
  expect(dominant(await pixel(page, 200, 240))).toBe('blue')
  expect(dominant(await pictured(page, 200, 240))).toBe('blue')
})

test('the glass beside it with such a backdrop too is pictured as it is once the page has changed', async ({
  page,
}) => {
  await page.clock.install()
  await stage(page)
  await besideGlass(page)
  await glassOverStage(page)
  await page.evaluate(() => {
    const w = window as unknown as TestWindow
    const beside = document.querySelector<HTMLElement>('#beside')
    if (beside === null) throw new Error('missing element')
    w.lg.createGlass(beside, { backdrop: '#stage' })
  })
  await expect.poll(async () => dominant(await pixel(page, 200, 240))).toBe('green')
  await rest(page)
  await page.evaluate(() => {
    const block = document.querySelector<HTMLElement>('#block')
    if (block !== null) block.style.background = '#0000ff'
  })
  await page.clock.runFor(5000)
  expect(dominant(await pixel(page, 200, 240))).toBe('blue')
  expect(dominant(await pictured(page, 200, 240))).toBe('blue')
})

test('the thumb of a slide beside it is pictured as it is once its light has gone out', async ({ page }) => {
  await page.clock.install()
  await stage(page)
  await besideGlass(page)
  await glassOverStage(page)
  await page.evaluate(() => {
    const w = window as unknown as TestWindow
    const beside = document.querySelector<HTMLElement>('#beside')
    if (beside === null) throw new Error('missing element')
    beside.textContent = 'Slide'
    w.lg.createSlideToConfirm(beside, { hint: false, shimmer: false, onConfirm: () => {} })
  })
  // The first slide of a run compiles its programs before it draws: past 5 s in Firefox on CI (a software GPU), one run
  // in five.
  await expect(page.locator('#beside')).toHaveAttribute('data-glass-tier', 'webgl2', { timeout: 15_000 })
  await page.locator('#beside input').focus()
  await rest(page)
  const { x, y } = await page.locator('#beside [data-glass-slide="thumb"]').evaluate((thumb) => {
    const box = thumb.getBoundingClientRect()
    return { x: box.x + box.width / 4, y: box.y + box.height / 2 }
  })
  const before = await pictured(page, x, y)
  await page.keyboard.down(' ')
  await page.clock.runFor(100)
  await page.keyboard.up(' ')
  await page.clock.runFor(8000)
  expect(await pictured(page, x, y)).toEqual(before)
})

test('the lens of tabs on the stage, which moves its canvas on every frame, does not have it painted again', async ({
  page,
}) => {
  await page.clock.install()
  await stage(page)
  await page.evaluate(() => {
    document
      .querySelector('#block')
      ?.insertAdjacentHTML('afterend', '<canvas id="lens" data-glass-lens></canvas><i id="other"></i>')
  })
  await glassOverStage(page)
  await expect.poll(() => middle(page)).toBe('green')
  await rest(page)
  await countPaints(page)
  const move = async (id: string): Promise<number> => {
    const before = await paints(page)
    await page.evaluate((of) => {
      document.querySelector<HTMLElement>(`#${of}`)!.style.left = '10px'
    }, id)
    await page.clock.runFor(1000)
    return (await paints(page)) - before
  }
  expect(await move('lens')).toBe(0)
  expect(await move('other')).toBeGreaterThan(0)
})
