import { expect, test, type Page } from '@playwright/test'

import { hold, mount, run, type TestWindow } from './interactive-page.ts'

// Switches drawn by the same renderer as glass (control.ts): glass looks the same with switches
// drawing between its passes, and a switch lives through a lost context.

type LoseWindow = TestWindow & { lose: WEBGL_lose_context | null }

/** Two interactive glasses and a card over the scene, and three switches (`switches`: made, else bare inputs). */
async function page(p: Page, switches: boolean): Promise<void> {
  // The renderer's context's lose extension, taken before it is lost (it is null afterwards).
  await p.addInitScript(() => {
    const w = window as unknown as LoseWindow
    w.lose = null
    for (const proto of [globalThis.OffscreenCanvas?.prototype, HTMLCanvasElement.prototype]) {
      if (proto === undefined) continue
      // Kept to be called with the canvas as `this` below.
      // oxlint-disable-next-line typescript/unbound-method
      const get = proto.getContext as (this: unknown, ...args: unknown[]) => unknown
      Object.defineProperty(proto, 'getContext', {
        configurable: true,
        value(this: unknown, ...args: unknown[]): unknown {
          const context = Reflect.apply(get, this, args)
          if (args[0] === 'webgl2' && context instanceof WebGL2RenderingContext)
            w.lose ??= context.getExtension('WEBGL_lose_context')
          return context
        },
      })
    }
  })
  await mount(p, { g0: [20, 40, 160, 60], g1: [210, 40, 160, 60], g2: [40, 200, 300, 150] })
  await p.evaluate(() => {
    const w = window as unknown as TestWindow
    const backdrop = document.querySelector<HTMLCanvasElement>('#scene') ?? undefined
    for (const id of ['g0', 'g1', 'g2']) {
      const element = document.querySelector<HTMLElement>(`#${id}`)
      const kind = id === 'g2' ? { kind: 'card' as const } : {}
      if (element !== null) w.glasses[id] = w.lg.createGlass(element, { backdrop, interactive: true, ...kind })
    }
  })
  await expect(p.locator('[data-glass-tier="webgl2"]')).toHaveCount(3, { timeout: 15_000 })
  await hold(p)
  await p.evaluate((made) => {
    const w = window as unknown as TestWindow
    for (let i = 0; i < 3; i++) {
      const element = document.createElement('span')
      element.id = `s${i}`
      element.style.cssText = `position:absolute;left:${450 + i * 110}px;top:460px`
      element.append(Object.assign(document.createElement('input'), { type: 'checkbox' }))
      document.body.append(element)
      if (made) w.lg.createSwitch(element)
    }
  }, switches)
  await run(p, 300)
  await expect(p.locator('[data-glass-tier="webgl2"]')).toHaveCount(switches ? 6 : 3)
}

const shot = (p: Page): Promise<Buffer> => p.screenshot({ clip: { x: 0, y: 0, width: 400, height: 400 } })

/** The largest difference of a channel between two pictures. */
const difference = (p: Page, a: Buffer, b: Buffer): Promise<number> =>
  p.evaluate(
    async ([x, y]) => {
      // It runs in the page, so it is written inside what page.evaluate sends there.
      // oxlint-disable-next-line unicorn/consistent-function-scoping
      const load = async (bytes: readonly number[]): Promise<Uint8ClampedArray> => {
        const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
        const canvas = document.createElement('canvas')
        canvas.width = image.width
        canvas.height = image.height
        const ctx = canvas.getContext('2d')
        ctx?.drawImage(image, 0, 0)
        return ctx?.getImageData(0, 0, image.width, image.height).data ?? new Uint8ClampedArray()
      }
      const [m, n] = await Promise.all([load(x), load(y)])
      let max = m.length === n.length ? 0 : 255
      for (let i = 0; i < m.length; i++) max = Math.max(max, Math.abs((m[i] ?? 0) - (n[i] ?? 0)))
      return max
    },
    [[...a], [...b]] as const,
  )

/** A glass hovered, pressed and dragged while every switch is toggled by script; a picture of the glass after each step. */
async function steps(p: Page): Promise<Buffer[]> {
  const toggle = (): Promise<void> =>
    p.evaluate(() => {
      for (const input of document.querySelectorAll<HTMLInputElement>('span[id^="s"] input'))
        input.checked = !input.checked
    })
  const shots: Buffer[] = []
  await p.mouse.move(100, 70)
  await run(p, 48)
  shots.push(await shot(p))
  await p.mouse.down()
  for (const _ of [1, 2, 3]) {
    // One step after the other, in order.
    // oxlint-disable-next-line no-await-in-loop
    await toggle()
    // oxlint-disable-next-line no-await-in-loop
    await run(p, 48)
    // oxlint-disable-next-line no-await-in-loop
    shots.push(await shot(p))
  }
  await p.mouse.move(190, 260)
  await run(p, 64)
  shots.push(await shot(p))
  await p.mouse.up()
  await run(p, 800)
  shots.push(await shot(p))
  return shots
}

test('glass looks the same with switches drawing between its passes', async ({ browser, browserName }) => {
  // Firefox on CI (headed under xvfb, Mesa) drew the frame 800 ms after the release 13 levels apart with
  // and without switches, twice; locally (Metal) it matches. Checked in Chromium, where the context is shared as in production.
  test.skip(browserName !== 'chromium', 'Exact pictures are compared in Chromium.')
  test.setTimeout(90_000)
  const alone = await browser.newContext()
  const a = await alone.newPage()
  await page(a, false)
  const without = await steps(a)
  await alone.close()
  const mixed = await browser.newContext()
  const b = await mixed.newPage()
  await page(b, true)
  const withSwitches = await steps(b)
  const differences = await Promise.all(without.map((picture, i) => difference(b, picture, withSwitches[i] ?? picture)))
  await mixed.close()
  expect(differences).toEqual(without.map(() => 0))
})

test('a switch lives through a lost context: css while it is gone, drawn as before once it is back', async ({
  page: p,
}) => {
  await page(p, true)
  const clip = { x: 440, y: 430, width: 140, height: 100 }
  await run(p, 1000)
  const before = await p.screenshot({ clip })
  await p.evaluate(() => (window as unknown as LoseWindow).lose?.loseContext())
  await run(p, 100)
  await expect(p.locator('#s0')).toHaveAttribute('data-glass-tier', 'css')
  await p.evaluate(() => (window as unknown as LoseWindow).lose?.restoreContext())
  await run(p, 300)
  await expect(p.locator('#s0')).toHaveAttribute('data-glass-tier', 'webgl2')
  const input = p.locator('#s0 input')
  await input.evaluate((e: HTMLInputElement) => {
    e.checked = true
  })
  await run(p, 1500)
  await input.evaluate((e: HTMLInputElement) => {
    e.checked = false
  })
  await run(p, 1500)
  expect(await difference(p, before, await p.screenshot({ clip }))).toBeLessThanOrEqual(1)
})
