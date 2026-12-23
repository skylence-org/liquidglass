import { expect, test, type Page } from '@playwright/test'

// createAccordion from packages/core/dist, on a plain page: what the accordion does without a framework,
// without WebGL2 (the css tier), under reduced motion, and the motion itself, frame by frame on a stopped
// clock. Liquid Glass UI's GlassAccordion has no glass shader of its own (its glass is GlassLayer's card
// glass, which card pictures cover), so there are no pictures here: the traces are of the size the script
// writes on each 16 ms frame, held to the numbers their source states.
const ORIGIN = 'https://liquidglass.test'

const PILLS = `<div id="acc" style="width:600px;margin:40px">
  <div role="list" data-glass-accordion-list>
    ${['a', 'b', 'c']
      .map(
        (
          v,
          i,
        ) => `<div role="listitem" id="${v}" data-glass-accordion-item ${i === 1 ? 'data-disabled' : ''} data-value="${v}">
      <div data-glass-accordion-clip>
        <h3 data-glass-accordion-heading><button type="button" data-glass-accordion-trigger>Item ${v}</button></h3>
        <div data-glass-accordion-panel><div data-glass-accordion-content><p>Content of ${v}, long enough to be wider than its label and to wrap over a few lines of text.</p></div></div>
      </div></div>`,
      )
      .join('')}
  </div></div>`

const TILES = `<div id="acc" style="width:500px;margin:40px">
    ${['a', 'b', 'c']
      .map(
        (v) => `<div id="${v}" data-glass-accordion-item data-value="${v}">
      <h3 data-glass-accordion-heading><button type="button" data-glass-accordion-trigger>Question ${v}</button></h3>
      <div data-glass-accordion-panel><div data-glass-accordion-content><p>Answer ${v}: a few words that make a block of two lines when they wrap over the tile.</p><p>And a second line.</p></div></div>
    </div>`,
      )
      .join('')}
  </div>`

/** Serves `body` with glass.css and the core, and makes the accordion of #acc with `options`. */
async function serve(p: Page, body: string, options = '{}'): Promise<void> {
  await p.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await p.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await p.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"></head><body style="margin:0;font:16px system-ui">${body}
<script type="module">
  import { createAccordion } from '/core.mjs'
  window.accordion = createAccordion(document.querySelector('#acc'), ${options})
  window.ready = true
</script></body></html>`,
    }),
  )
  await p.goto(`${ORIGIN}/`)
  await p.waitForFunction(() => (window as unknown as { ready?: boolean }).ready === true)
}

const box = (): { w: number; h: number; style: string } => {
  const el = document.querySelector<HTMLElement>('#a')
  return { w: el?.offsetWidth ?? 0, h: el?.offsetHeight ?? 0, style: el?.getAttribute('style') ?? '' }
}
const styled = (): string => document.querySelector('#a')?.getAttribute('style') ?? ''
const panel = (): { h: string; margin: string } => {
  const el = document.querySelector<HTMLElement>('#b [data-glass-accordion-panel]')
  return { h: el?.style.height ?? '', margin: document.querySelector<HTMLElement>('#b')?.style.marginTop ?? '' }
}

const open = (p: Page): Promise<string[]> =>
  p.evaluate(() =>
    [...document.querySelectorAll('[data-glass-accordion-trigger][aria-expanded="true"]')].map(
      (el) => el.textContent ?? '',
    ),
  )

test('a pill pressed where a press gives a button no focus (Safari on macOS) takes focus, and Escape shuts it', async ({
  page: p,
}) => {
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await serve(p, PILLS)
  await p.evaluate(() => {
    document.addEventListener('mousedown', (event) => {
      event.preventDefault()
    })
  })
  const trigger = p.locator('#a [data-glass-accordion-trigger]')
  await trigger.click()
  await expect(trigger).toHaveAttribute('aria-expanded', 'true')
  await expect(p.locator('#a [data-glass-accordion-panel]')).toBeFocused()
  await p.keyboard.press('Escape')
  await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  await expect(trigger).toBeFocused()
})

test('a press on a pill leaves focus where the page keeps it, in a field of its own', async ({ page: p }) => {
  await serve(p, `<input id="field">${PILLS}`)
  await p.focus('#field')
  await p.evaluate(() => {
    document.addEventListener('mousedown', (event) => {
      event.preventDefault()
    })
  })
  await p.locator('#a [data-glass-accordion-trigger]').click()
  await expect(p.locator('#a [data-glass-accordion-trigger]')).toHaveAttribute('aria-expanded', 'true')
  await expect(p.locator('#field')).toBeFocused()
})

/** Steps the stopped clock one 16 ms frame at a time and reads `read` after each. */
async function trace<T>(p: Page, frames: number, read: () => T): Promise<T[]> {
  const seen: T[] = []
  for (let i = 0; i < frames; i++) {
    // The clock is stepped one frame, then read: each frame depends on the one before.
    // oxlint-disable-next-line eslint/no-await-in-loop
    await p.clock.runFor(16)
    // oxlint-disable-next-line eslint/no-await-in-loop
    seen.push(await p.evaluate(read))
  }
  return seen
}

/**
 * Stops the clock: from here only `trace` moves it, one frame at a time. (Installed and not stopped,
 * it also runs on in real time between the steps, and a slow engine on CI ends a motion in fewer.)
 */
async function pause(p: Page): Promise<void> {
  await p.clock.pauseAt(await p.evaluate(() => Date.now() + 1000))
}

test('pills: ARIA, press and keys, on every engine, with no WebGL2 at all', async ({ page: p }) => {
  await p.addInitScript(() => {
    Reflect.deleteProperty(window, 'OffscreenCanvas')
    const proto = HTMLCanvasElement.prototype
    // oxlint-disable-next-line typescript/unbound-method
    const getContext = proto.getContext
    Object.defineProperty(proto, 'getContext', {
      value(this: HTMLCanvasElement, kind: string, ...rest: unknown[]): unknown {
        return kind === 'webgl2' ? null : Reflect.apply(getContext, this, [kind, ...rest])
      },
    })
  })
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await serve(p, PILLS)
  // The css tier: every item is glass of the material's own, and no canvas.
  await expect(p.locator('#a')).toHaveAttribute('data-glass-tier', 'css')
  await expect(p.locator('canvas')).toHaveCount(0)
  const trigger = p.locator('#a [data-glass-accordion-trigger]')
  await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  await expect(p.locator('#a [data-glass-accordion-panel]')).toBeHidden()
  await trigger.click()
  await expect(trigger).toHaveAttribute('aria-expanded', 'true')
  await expect(p.locator('#a [data-glass-accordion-panel]')).toBeVisible()
  // Reduced motion: a pill goes where it rests at once, and nothing is ever written on it.
  expect(await p.locator('#a').evaluate((el) => el.getAttribute('style'))).toBeNull()
  // Escape hands the card back to its pill, and focus goes with it.
  await p.keyboard.press('Escape')
  await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  await expect(trigger).toBeFocused()
  // Keys: the arrows skip the disabled item, Home and End go to the ends, and they wrap.
  await p.keyboard.press('ArrowDown')
  await expect(p.locator('#c [data-glass-accordion-trigger]')).toBeFocused()
  await p.keyboard.press('ArrowDown')
  await expect(trigger).toBeFocused()
  await p.keyboard.press('End')
  await expect(p.locator('#c [data-glass-accordion-trigger]')).toBeFocused()
  await p.keyboard.press('Home')
  await expect(trigger).toBeFocused()
  // A disabled trigger is a native disabled button: it takes no press.
  await expect(p.locator('#b [data-glass-accordion-trigger]')).toBeDisabled()
  await p.keyboard.press('Space')
  expect(await open(p)).toEqual(['Item a'])
})

test('pills: a pill grows into its card over 450 ms and shrinks back over 450 on the frame', async ({ page: p }) => {
  await p.clock.install()
  await serve(p, PILLS)
  await pause(p)
  const rest = await p.evaluate(box)
  expect(rest.h).toBe(56)
  await p.locator('#a [data-glass-accordion-trigger]').click()
  const grow = await trace(p, 40, box)
  // Written on the frame until it rests; at rest it gives its size back to CSS.
  expect(grow[0]?.style).toContain('width')
  const rested = grow.findIndex((f) => f.style === '')
  // (450 ms is 28.1 frames: the 29th frame is the first at rest, give or take the click's own frame.)
  expect(rested).toBeGreaterThanOrEqual(27)
  expect(rested).toBeLessThanOrEqual(30)
  const card = grow.at(-1)
  expect(card?.w).toBeGreaterThan(300)
  expect(card?.w).toBeLessThanOrEqual(400)
  expect(card?.h).toBeGreaterThan(100)
  // Never goes back on its way: width and height only grow.
  for (let i = 1; i < rested; i++) {
    expect(grow[i]?.w ?? 0).toBeGreaterThanOrEqual(grow[i - 1]?.w ?? 0)
    expect(grow[i]?.h ?? 0).toBeGreaterThanOrEqual(grow[i - 1]?.h ?? 0)
  }
  // Slow at the ends and quick in the middle (their ease-in-out): a quarter of the time covers well under a quarter of the way.
  const total = (card?.w ?? 0) - rest.w
  expect(((grow[6]?.w ?? 0) - rest.w) / total).toBeLessThan(0.15)
  expect(((grow[14]?.w ?? 0) - rest.w) / total).toBeGreaterThan(0.35)
  // And back.
  await p.keyboard.press('Escape')
  const back = await trace(p, 40, box)
  expect(back.findIndex((f) => f.style === '')).toBeGreaterThanOrEqual(27)
  expect(back.at(-1)?.h).toBe(56)
})

test('pills, quick: grows in 300 ms and shrinks in 250', async ({ page: p }) => {
  await p.clock.install()
  await serve(p, PILLS, "{ tempo: 'quick' }")
  await pause(p)
  await p.locator('#a [data-glass-accordion-trigger]').click()
  const grow = await trace(p, 30, styled)
  expect(grow.findIndex((s) => s === '')).toBeGreaterThanOrEqual(17)
  expect(grow.findIndex((s) => s === '')).toBeLessThanOrEqual(20)
  await p.keyboard.press('Escape')
  const back = await trace(p, 30, styled)
  expect(back.findIndex((s) => s === '')).toBeGreaterThanOrEqual(14)
  expect(back.findIndex((s) => s === '')).toBeLessThanOrEqual(17)
})

test('tiles: the height is a spring that goes about 11% past its size and has settled by 650 ms', async ({
  page: p,
}) => {
  await p.clock.install()
  await serve(p, TILES, '{ variant: "tiles" }')
  await pause(p)
  const content = await p.evaluate(
    () => document.querySelector<HTMLElement>('#b [data-glass-accordion-content]')?.offsetHeight ?? 0,
  )
  await p.locator('#b [data-glass-accordion-trigger]').click()
  const frames = await trace(p, 60, panel)
  const heights = frames.map((f) => (f.h === '' ? content : Number(f.h.replace('px', ''))))
  const peak = Math.max(...heights)
  expect(content).toBeGreaterThan(40)
  expect(peak / content).toBeGreaterThan(1.07)
  expect(peak / content).toBeLessThan(1.14)
  const at = heights.indexOf(peak) * 16
  expect(at).toBeGreaterThanOrEqual(190)
  expect(at).toBeLessThanOrEqual(290)
  // Within 2% from 650 ms, and given back to CSS (the content may wrap or grow) soon after.
  for (const h of heights.slice(Math.ceil(650 / 16))) expect(Math.abs(h - content) / content).toBeLessThan(0.02)
  expect(frames.at(-1)).toEqual({ h: '', margin: '' })
  // The open tile keeps 10 px around it and its neighbours round the corners that face it.
  expect(await p.evaluate(() => getComputedStyle(document.querySelector('#b') as HTMLElement).marginTop)).toBe('10px')
  expect(
    await p.evaluate(() => getComputedStyle(document.querySelector('#a') as HTMLElement).borderBottomLeftRadius),
  ).toBe('18px')
  expect(
    await p.evaluate(() => getComputedStyle(document.querySelector('#c') as HTMLElement).borderTopLeftRadius),
  ).toBe('18px')
})

test('tiles without the bounce settle without going past their size', async ({ page: p }) => {
  await p.clock.install()
  await serve(p, TILES, '{ variant: "tiles", bounce: false }')
  await pause(p)
  const content = await p.evaluate(
    () => document.querySelector<HTMLElement>('#b [data-glass-accordion-content]')?.offsetHeight ?? 0,
  )
  await p.locator('#b [data-glass-accordion-trigger]').click()
  const frames = await trace(
    p,
    60,
    () => document.querySelector<HTMLElement>('#b [data-glass-accordion-panel]')?.style.height ?? '',
  )
  const heights = frames.map((h) => (h === '' ? content : Number(h.replace('px', ''))))
  expect(Math.max(...heights)).toBeLessThanOrEqual(content + 0.5)
})

test('tiles: a press on the open tile closes it, and several open with multiple', async ({ page: p }) => {
  await serve(p, TILES, '{ variant: "tiles", multiple: true, defaultValue: ["a"] }')
  expect(await open(p)).toEqual(['Question a'])
  await p.locator('#c [data-glass-accordion-trigger]').click()
  await expect.poll(() => open(p)).toEqual(['Question a', 'Question c'])
  await p.locator('#a [data-glass-accordion-trigger]').click()
  await expect.poll(() => open(p)).toEqual(['Question c'])
})

test('the card glass draws over a backdrop, and the items keep their shape under it', async ({ page: p }) => {
  await serve(
    p,
    `<canvas id="scene" width="400" height="300" style="position:absolute;left:0;top:0"></canvas>${TILES}
<script>
  const c = document.querySelector('#scene').getContext('2d')
  c.fillStyle = '#e44'; c.fillRect(0, 0, 200, 300); c.fillStyle = '#4a4'; c.fillRect(200, 0, 200, 300)
</script>`,
    '{ variant: "tiles", backdrop: document.getElementById("scene") }',
  )
  await expect(p.locator('#a')).toHaveAttribute('data-glass-tier', 'webgl2', { timeout: 15_000 })
  await expect(p.locator('#a canvas')).toHaveCount(1)
})

test('glass draws nothing at rest, and only while a tile moves', async ({ page: p }) => {
  // Every frame here is stepped by hand, and CI's software GL takes a while over each.
  test.setTimeout(90_000)
  await p.clock.install()
  await p.addInitScript(() => {
    const w = window as unknown as { draws: number; asked: number }
    w.draws = 0
    w.asked = 0
    const frame = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (callback) => {
      w.asked++
      return frame(callback)
    }
    const P = WebGL2RenderingContext.prototype
    for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced'] as const) {
      // oxlint-disable-next-line typescript/no-explicit-any
      const original = P[name] as (this: WebGL2RenderingContext, ...args: any[]) => void
      // oxlint-disable-next-line typescript/no-explicit-any
      P[name] = function (this: WebGL2RenderingContext, ...args: any[]) {
        w.draws++
        original.apply(this, args)
      } as never
    }
  })
  await serve(
    p,
    `<canvas id="scene" width="400" height="300" style="position:absolute;left:0;top:0"></canvas>${TILES}
<script>
  const c = document.querySelector('#scene').getContext('2d')
  c.fillStyle = '#e44'; c.fillRect(0, 0, 400, 300)
</script>`,
    '{ variant: "tiles", backdrop: document.getElementById("scene") }',
  )
  await expect(p.locator('#a')).toHaveAttribute('data-glass-tier', 'webgl2', { timeout: 15_000 })
  await pause(p)
  const count = (what: 'draws' | 'asked'): Promise<number> =>
    p.evaluate((name) => (window as unknown as Record<typeof name, number>)[name], what)
  /** Hears what the page's observers have to say (they speak on the browser's own frames), then runs `ms` of the clock. */
  const run = async (ms: number): Promise<void> => {
    await p.evaluate(
      () =>
        new Promise<void>((resolve) => {
          const probe = new IntersectionObserver(() => {
            probe.disconnect()
            resolve()
          })
          probe.observe(document.body)
        }),
    )
    await p.clock.runFor(ms)
  }
  /** Until no frame is asked for, then past the last draw into a new buffer and the rest (pictures.ts: 4 s at most). */
  const settle = async (): Promise<void> => {
    await expect
      .poll(
        async () => {
          const was = await count('asked')
          await run(100)
          return (await count('asked')) - was
        },
        { timeout: 60_000 },
      )
      .toBe(0)
    await run(5000)
  }
  await settle()
  const before = await count('draws')
  await run(5000)
  expect(await count('draws')).toBe(before)

  // (By the mouse itself: a locator's click waits for the page's frames, and these stand still.)
  const trigger = await p.locator('#b [data-glass-accordion-trigger]').boundingBox()
  if (trigger === null) throw new Error('the trigger of #b is not on the page')
  await p.mouse.click(trigger.x + trigger.width / 2, trigger.y + trigger.height / 2)
  await run(100)
  expect(await count('draws')).toBeGreaterThan(before)
  await settle()
  const after = await count('draws')
  await run(5000)
  expect(await count('draws')).toBe(after)
})

test('tiles: shut ones are their heading alone from the start, and a heading stands on the edge of its answer', async ({
  page: p,
}) => {
  await serve(p, TILES, "{ variant: 'tiles', defaultValue: ['a'] }")
  const tiles = await p.evaluate(() =>
    ['a', 'b', 'c'].map((id) => {
      const at = (part: string): DOMRect =>
        document.querySelector('#' + id + ' [data-glass-accordion-' + part + ']')!.getBoundingClientRect()
      const words = document.createRange()
      words.selectNodeContents(document.querySelector('#' + id + ' [data-glass-accordion-trigger]')!)
      return { panel: at('panel').height, inset: words.getBoundingClientRect().left - at('trigger').left }
    }),
  )
  expect(tiles[0]!.panel).toBeGreaterThan(20)
  expect(tiles.slice(1).map((tile) => tile.panel)).toEqual([0, 0])
  for (const tile of tiles) expect(tile.inset).toBeCloseTo(0, 0)
})
