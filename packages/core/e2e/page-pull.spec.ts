import { expect, test, type Page } from '@playwright/test'

import { frames } from './backdrop-page.ts'
import { gathers, mountEffects, recordGathers, type EffectsWindow, type GatherWindow } from './page-effects.ts'

// pullPage: the page leans in as a slide is pulled, and the sweep strikes from where the slide left it; and
// `tune.sink`: what was pressed goes in with the page. The test page is page-effects.ts's, with a box in it that says
// how far along it is as a slide to confirm does (`data-glass-value`), and a real one.

type PullWindow = GatherWindow & { stop?: () => void; release?: () => void; changed: number }

/** A slide of 200 × 48 px at 300, 276, that the page is pulled by. */
async function mountPull(page: Page): Promise<void> {
  await recordGathers(page)
  await mountEffects(page)
  await page.evaluate(() => {
    const w = window as unknown as PullWindow
    w.changed = 0
    const slide = document.createElement('div')
    slide.id = 'pull'
    slide.tabIndex = 0
    slide.dataset['glassValue'] = '0'
    slide.style.cssText = 'position:absolute;left:300px;top:276px;width:200px;height:48px;background:#888'
    document.body.append(slide)
    w.stop = w.fx.pullPage(slide, 'center')
  })
}

const say = (page: Page, type: string): Promise<void> =>
  page.evaluate((name) => {
    document
      .querySelector('#pull')
      ?.dispatchEvent(new PointerEvent(name, { bubbles: true, button: 0, isPrimary: true }))
  }, type)
const along = (page: Page, value: number): Promise<void> =>
  page.evaluate((to) => {
    const slide = document.querySelector<HTMLElement>('#pull')
    if (slide !== null) slide.dataset['glassValue'] = String(to)
  }, value)
const fields = (page: Page): Promise<number> => page.locator('canvas[data-page-lean]').count()
const last = async (page: Page): Promise<number> => (await gathers(page)).at(-1) ?? 0

/** Starts a sweep from the slide whose work is held until `release`; whether it plays. */
const sweep = (page: Page, tune: Record<string, unknown>): Promise<boolean> =>
  page.evaluate((numbers) => {
    const w = window as unknown as PullWindow
    const slide = document.querySelector('#pull')
    if (slide === null) throw new Error('no slide')
    return w.fx.sweepPage({
      ...w.fx.sweepFrom(slide, 'center'),
      tune: numbers,
      work: new Promise<void>((resolve) => {
        w.release = resolve
      }),
      change: () => {
        w.changed++
      },
    })
  }, tune)
const release = (page: Page): Promise<void> =>
  page.evaluate(() => {
    ;(window as unknown as PullWindow).release?.()
  })
const over = (page: Page): Promise<unknown> =>
  page.waitForFunction(
    () =>
      document.querySelector('[data-sweep-band], [data-page-lean]') === null &&
      document.documentElement.dataset['sweep'] === undefined,
    undefined,
    { timeout: 30_000 },
  )
/** Quick numbers: what is compared is how far in the page is, whatever the pace. */
const QUICK = { gather: 60, snap: 200, run: 300, wave: { travel: 0.4 } }

test.describe('pullPage', () => {
  test.setTimeout(90_000)

  test('the page leans in with the slide, and is let go when the slide is back', async ({ page }) => {
    await mountPull(page)
    // Pressed, and not moved yet: nothing to see, and no picture taken.
    await say(page, 'pointerdown')
    await frames(page, 4)
    expect(await fields(page)).toBe(0)
    await along(page, 50)
    // SWEEP.drag of the way at the end of the track, late: by the cube of how far along the slide is.
    await expect.poll(() => last(page), { timeout: 15_000 }).toBeCloseTo(0.2 * 0.5 ** 3, 6)
    expect(await fields(page)).toBe(1)
    await along(page, 100)
    await expect.poll(() => last(page)).toBeCloseTo(0.2, 6)
    // Let go: it goes back as the slide does, and its field is taken away at the start.
    await say(page, 'pointerup')
    await along(page, 40)
    await expect.poll(() => last(page)).toBeCloseTo(0.2 * 0.4 ** 3, 6)
    await along(page, 0)
    await expect.poll(() => fields(page)).toBe(0)
  })

  for (const look of ['wave', 'band'] as const) {
    test(`a ${look} strikes from where the slide left the page, on the same lean`, async ({ page }) => {
      await mountPull(page)
      await say(page, 'pointerdown')
      await along(page, 100)
      await expect.poll(() => last(page), { timeout: 15_000 }).toBeCloseTo(0.2, 6)
      const from = (await gathers(page)).length
      await page.evaluate(() => {
        document.querySelector('canvas[data-page-lean]')?.setAttribute('id', 'pulled')
      })
      // (Let go slowly: on CI, WebKit's frames were over 300 ms apart here, and one has to fall in it.)
      const slow = { run: 3000, release: 3000, letGo: 3000, wave: { travel: 3 } }
      expect(await sweep(page, { ...QUICK, ...slow, look })).toBe(true)
      // The page goes on leaning in while the work runs, up to SWEEP.hold.
      await expect.poll(() => last(page), { timeout: 15_000 }).toBeCloseTo(1.35, 6)
      // One field throughout: the slide's own.
      expect(await page.locator('canvas[data-page-lean]').evaluateAll((all) => all.map((field) => field.id))).toEqual([
        'pulled',
      ])
      await release(page)
      await over(page)
      const series = (await gathers(page)).slice(from)
      const top = series.indexOf(Math.max(...series))
      // Struck in to SWEEP.strike, never let go on the way there, and let go after.
      expect(series[top]).toBeCloseTo(1.8, 6)
      expect(Math.min(...series.slice(0, top))).toBeGreaterThanOrEqual(0.2 - 1e-6)
      expect(series.slice(top).at(-1)).toBeLessThan(1.8)
      expect(await page.evaluate(() => (window as unknown as PullWindow).changed)).toBe(1)
    })
  }

  test('what stops it lets the page go, and no press leans it after', async ({ page }) => {
    await mountPull(page)
    await say(page, 'pointerdown')
    await along(page, 80)
    await expect.poll(() => fields(page), { timeout: 15_000 }).toBe(1)
    await page.evaluate(() => {
      ;(window as unknown as PullWindow).stop?.()
    })
    expect(await fields(page)).toBe(0)
    await say(page, 'pointerdown')
    await frames(page, 12)
    expect(await fields(page)).toBe(0)
  })

  test('a scroll ends the lean, and it does not come back under the same press', async ({ page }) => {
    await mountPull(page)
    await say(page, 'pointerdown')
    await along(page, 80)
    await expect.poll(() => fields(page), { timeout: 15_000 }).toBe(1)
    await page.evaluate(() => window.dispatchEvent(new Event('scroll')))
    await frames(page, 12)
    expect(await fields(page)).toBe(0)
  })

  test('a real slide to confirm pulls the page', async ({ page }) => {
    await mountEffects(page)
    await page.evaluate(() => {
      const w = window as unknown as EffectsWindow
      const element = document.createElement('div')
      element.id = 'real'
      element.textContent = 'Slide to pay'
      element.style.cssText = 'position:absolute;left:100px;top:276px;width:300px'
      document.body.append(element)
      w.lg.createSlideToConfirm(element, { onConfirm: () => 0, hint: false, tier: 'css' })
      w.fx.pullPage(element, 'center')
    })
    await page.mouse.move(124, 300)
    await page.mouse.down()
    // Held still for a moment first: the press alone, which moves the focus, does not let go.
    await frames(page, 4)
    await page.mouse.move(300, 300, { steps: 6 })
    await expect.poll(() => fields(page), { timeout: 15_000 }).toBe(1)
    await page.mouse.move(130, 300, { steps: 6 })
    await page.mouse.up()
    await expect.poll(() => fields(page), { timeout: 15_000 }).toBe(0)
  })

  test('reduced motion: the page stays as it is', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await mountPull(page)
    await say(page, 'pointerdown')
    await along(page, 80)
    await frames(page, 12)
    expect(await fields(page)).toBe(0)
  })
})

/** What the slide's own style says of its transform, and the x and y of its origin (Firefox writes a z of 0 too). */
const style = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const slide = document.querySelector<HTMLElement>('#pull')
    return [slide?.style.transform ?? '', (slide?.style.transformOrigin ?? '').split(' ').slice(0, 2).join(' ')]
  })
const mountStyled = async (page: Page): Promise<void> => {
  await mountPull(page)
  await page.evaluate(() => {
    const slide = document.querySelector<HTMLElement>('#pull')
    if (slide === null) return
    slide.style.transform = 'translateX(0px)'
    slide.style.transformOrigin = '0px 0px'
  })
}

test.describe('tune.sink', () => {
  test.setTimeout(90_000)
  test('what was pressed goes in towards the point with the page, and is as it was after', async ({ page }) => {
    await mountStyled(page)
    const before = await style(page)
    expect(await sweep(page, { ...QUICK, look: 'band', sink: 1 })).toBe(true)
    // The point is the end of the track, 24 px from its right; the page at the point is read 0.16 further out for a lean of 1.
    await expect
      .poll(() => style(page), { timeout: 15_000 })
      .toEqual([`scale(${(1 / (1 + 0.16 * 1.35)).toFixed(4)})`, '176px 24px'])
    await release(page)
    await over(page)
    expect(await style(page)).toEqual(before)
  })

  test('only what the sweep adds to a pull counts', async ({ page }) => {
    await mountStyled(page)
    await say(page, 'pointerdown')
    await along(page, 100)
    await expect.poll(() => last(page), { timeout: 15_000 }).toBeCloseTo(0.2, 6)
    const before = await style(page)
    expect(before[0]).toBe('translateX(0px)')
    expect(await sweep(page, { ...QUICK, sink: 0.5 })).toBe(true)
    await expect
      .poll(async () => (await style(page))[0], { timeout: 15_000 })
      .toBe(`scale(${(1 / (1 + 0.5 * 0.16 * (1.35 - 0.2))).toFixed(4)})`)
    await release(page)
    await over(page)
    expect(await style(page)).toEqual(before)
  })

  test('by default it stays as it is', async ({ page }) => {
    await mountStyled(page)
    const before = await style(page)
    expect(await sweep(page, { ...QUICK, look: 'band' })).toBe(true)
    await expect.poll(() => last(page), { timeout: 15_000 }).toBeCloseTo(1.35, 6)
    expect(await style(page)).toEqual(before)
    await page.evaluate(() => {
      ;(window as unknown as EffectsWindow).fx.endSweep()
    })
    expect(await style(page)).toEqual(before)
  })
})
