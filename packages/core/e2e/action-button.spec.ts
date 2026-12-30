import { expect, test, type Page } from '@playwright/test'

import { skipDraws } from './skip-draws.ts'

// The action button: a <button data-glass-action-button> that runs an action, shows it is pending,
// and says it is done with a pulse of light at its centre. Clock-driven like button.spec.ts: once
// the glass has drawn (or, in the CSS tier, the button is made) the page's clock stands still and
// each test moves it on (`run`).
const ORIGIN = 'https://liquidglass.test'

type Lg = typeof import('../src/index.ts')
type TestWindow = Window & {
  lg: Lg
  /** What the glass shader was last given, by name. */
  glass: Record<string, number[]>
  actions: number
  submits: number
  /** Makes the action fail from now on. */
  fail: boolean
}

/** Keeps what the glass shader is given, by uniform name. */
function instrument(): void {
  const w = window as unknown as TestWindow
  w.glass = {}
  const P = WebGL2RenderingContext.prototype
  const names = new WeakMap<WebGLUniformLocation, string>()
  // Kept to be called with the context as `this` below.
  // oxlint-disable-next-line typescript/unbound-method
  const locate = P.getUniformLocation
  P.getUniformLocation = function (this: WebGL2RenderingContext, program, name) {
    const at = locate.call(this, program, name)
    if (at !== null) names.set(at, name)
    return at
  }
  // Kept to be called with the context as `this` below.
  // oxlint-disable-next-line typescript/unbound-method
  const set = P.uniform4fv
  P.uniform4fv = function (this: WebGL2RenderingContext, at: WebGLUniformLocation | null, value: Float32List) {
    const name = at === null ? undefined : names.get(at)
    if (name !== undefined) w.glass[name] = [...value]
    set.call(this, at, value)
  }
  // The droplet's centre, radius and bridge (uDrop, a vec3) and the body's shift (uBodyX, a float).
  // oxlint-disable-next-line typescript/unbound-method
  const set3 = P.uniform3fv
  P.uniform3fv = function (this: WebGL2RenderingContext, at: WebGLUniformLocation | null, value: Float32List) {
    const name = at === null ? undefined : names.get(at)
    if (name !== undefined) w.glass[name] = [...value]
    set3.call(this, at, value)
  }
  // oxlint-disable-next-line typescript/unbound-method
  const set2 = P.uniform2fv
  P.uniform2fv = function (this: WebGL2RenderingContext, at: WebGLUniformLocation | null, value: Float32List) {
    const name = at === null ? undefined : names.get(at)
    if (name !== undefined) w.glass[name] = [...value]
    set2.call(this, at, value)
  }
  // oxlint-disable-next-line typescript/unbound-method
  const set1 = P.uniform1f
  P.uniform1f = function (this: WebGL2RenderingContext, at: WebGLUniformLocation | null, value: number) {
    const name = at === null ? undefined : names.get(at)
    if (name !== undefined) w.glass[name] = [value]
    set1.call(this, at, value)
  }
}

/** The scene, a form with an action button (it runs 300 ms), and a button after it to move the focus to. */
async function mount(page: Page, { webgl2 = true } = {}): Promise<void> {
  await page.clock.install()
  await skipDraws(page)
  await page.addInitScript(instrument)
  if (!webgl2) {
    await page.addInitScript(() => {
      // Kept to be called with the canvas as `this` below.
      // oxlint-disable-next-line typescript/unbound-method
      const get = HTMLCanvasElement.prototype.getContext as (this: HTMLCanvasElement, kind: string) => unknown
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
        return kind === 'webgl2' || kind === 'webgl'
          ? null
          : (get as (...a: unknown[]) => unknown).call(this, kind, ...rest)
      } as typeof HTMLCanvasElement.prototype.getContext
      Object.defineProperty(window, 'OffscreenCanvas', { value: undefined })
    })
  }
  await page.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await page.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await page.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html style="background:#fff"><head><link rel="stylesheet" href="/glass.css"></head>
<body style="margin:0;background:#fff;font-family:Arial,sans-serif">
<canvas id="scene" width="400" height="400" style="position:absolute;left:0;top:0;width:400px;height:400px"></canvas>
<form id="f" style="position:absolute;left:80px;top:160px"><button id="b" type="submit">Save</button></form>
<script type="module">
  import * as lg from '/core.mjs'
  const ctx = document.getElementById('scene').getContext('2d')
  for (const [x, y, c] of [[0, 0, '#ff0000'], [200, 0, '#00ff00'], [0, 200, '#0000ff'], [200, 200, '#ffff00']]) {
    ctx.fillStyle = c
    ctx.fillRect(x, y, 200, 200)
  }
  window.lg = lg
  window.actions = 0
  window.submits = 0
  window.fail = false
  document.getElementById('f').addEventListener('submit', (e) => { e.preventDefault(); window.submits++ })
  document.body.dataset.ready = ''
</script></body></html>`,
    }),
  )
  await page.setViewportSize({ width: 800, height: 600 })
  await page.goto(`${ORIGIN}/`)
  await page.waitForSelector('body[data-ready]', { state: 'attached' })
}

/** Makes the button an action button over the scene and stops the clock once it is ready. */
async function make(page: Page, tier?: 'css'): Promise<void> {
  await page.evaluate((t) => {
    const w = window as unknown as TestWindow
    const b = document.querySelector<HTMLButtonElement>('#b')
    const scene = document.querySelector<HTMLCanvasElement>('#scene')
    if (b === null || scene === null) throw new Error('setup')
    const handle = w.lg.createActionButton(b, {
      ...(t === undefined ? { backdrop: scene } : { tier: t }),
      pendingLabel: 'Saving',
      successLabel: 'Saved',
      errorLabel: 'Try again',
      onAction: () => {
        w.actions++
        return new Promise<void>((resolve, reject) => {
          // page-clock: the page's clock stands still (installed before the page, paused once ready); only `run` moves it
          setTimeout(() => {
            if (w.fail) reject(new Error('no'))
            else resolve()
          }, 300)
        })
      },
    })
    ;(w as unknown as { handle: unknown }).handle = handle
  }, tier)
  await page.waitForFunction(
    (t) => document.querySelector<HTMLElement>('#b')?.dataset['glassTier'] === (t ?? 'webgl2'),
    tier,
  )
  const now = await page.evaluate(() => Date.now())
  await page.clock.pauseAt(now + 1000)
}

const run = (page: Page, ms: number): Promise<void> => page.clock.runFor(ms)
const uniform = (page: Page, name: string): Promise<number[]> =>
  page.evaluate((n) => ((window as unknown as TestWindow).glass[n] ?? []).map((v) => Math.round(v * 1e4) / 1e4), name)
const count = (page: Page, name: 'actions' | 'submits'): Promise<number> =>
  page.evaluate((n) => (window as unknown as TestWindow)[n], name)
/** The button's state, its aria and its spoken status. */
const look = (page: Page): Promise<Record<string, string | null>> =>
  page.evaluate(() => {
    const b = document.querySelector<HTMLElement>('#b')
    return {
      state: b?.dataset['state'] ?? null,
      busy: b?.getAttribute('aria-busy') ?? null,
      disabled: b?.getAttribute('aria-disabled') ?? null,
      status: b?.querySelector('[data-glass-status]')?.textContent ?? null,
    }
  })
const scaleOf = (page: Page): Promise<number> =>
  page.evaluate(() => Number(document.querySelector<HTMLElement>('#b')?.style.scale ?? '') || 1)

for (const [key, name] of [
  [' ', 'Space'],
  ['Enter', 'Enter'],
] as const) {
  test(`${name} on the focused button runs the action once and submits its form once`, async ({ page }) => {
    await mount(page)
    await make(page)
    await page.focus('#b')
    await page.keyboard.press(key)
    expect(await look(page)).toMatchObject({ state: 'pending', busy: 'true', disabled: 'true', status: 'Saving' })
    // Pressed again while it waits: nothing runs, nothing is submitted.
    await page.keyboard.press(key)
    await run(page, 400)
    expect(await look(page)).toMatchObject({ state: 'success', busy: null, status: 'Saved' })
    expect([await count(page, 'actions'), await count(page, 'submits')]).toEqual([1, 1])
  })
}

test('a failed action returns to idle with its error label, and the next press runs it again', async ({ page }) => {
  await mount(page)
  await make(page)
  await page.evaluate(() => {
    ;(window as unknown as TestWindow).fail = true
  })
  await page.click('#b')
  await run(page, 400)
  expect(await look(page)).toMatchObject({ state: 'idle', busy: null, disabled: null, status: 'Try again' })
  await page.evaluate(() => {
    ;(window as unknown as TestWindow).fail = false
  })
  await page.click('#b')
  await run(page, 400)
  expect(await look(page)).toMatchObject({ state: 'success', status: 'Saved' })
  expect(await count(page, 'actions')).toBe(2)
})

test('the success pulse: light at the centre, a swell and a bend of the content, all gone once it has rested', async ({
  page,
}) => {
  await mount(page)
  await make(page)
  await page.focus('#b')
  await page.keyboard.press('Enter')
  await run(page, 300)
  // The action is done and the pulse has begun.
  await run(page, 100)
  const glow = await uniform(page, 'uGlow')
  expect(glow[0]).toBeCloseTo(0, 1)
  expect(glow[1]).toBeCloseTo(0, 1)
  expect(glow[3]).toBeGreaterThan(0)
  expect(await scaleOf(page)).toBeGreaterThan(1)
  expect(
    await page.evaluate(() => document.querySelector<HTMLElement>('#b')?.style.getPropertyValue('--glass-bend')),
  ).toMatch(/\d/u)
  await run(page, 5000)
  expect(await scaleOf(page)).toBe(1)
  expect(await uniform(page, 'uGlow')).toEqual([0, 0, 0, 0])
  expect(
    await page.evaluate(() => document.querySelector<HTMLElement>('#b')?.style.getPropertyValue('--glass-bend')),
  ).toBe('')
})

test('with no WebGL2 the button works the same, and the success swells it with a CSS animation', async ({ page }) => {
  await mount(page, { webgl2: false })
  await make(page, 'css')
  await page.evaluate(() => {
    const b = document.querySelector<HTMLButtonElement>('#b')
    const w = window as unknown as { swells: string[][] }
    if (b === null) throw new Error('setup')
    w.swells = []
    const animate = b.animate.bind(b)
    b.animate = (frames, options) => {
      w.swells.push((frames as Keyframe[]).map((f) => String(f['scale'])))
      return animate(frames, options)
    }
  })
  await page.focus('#b')
  await page.keyboard.press('Enter')
  expect(await look(page)).toMatchObject({ state: 'pending', status: 'Saving' })
  await run(page, 400)
  expect(await look(page)).toMatchObject({ state: 'success', status: 'Saved' })
  expect(await page.evaluate(() => (window as unknown as { swells: string[][] }).swells)).toEqual([
    ['1', '1.06', '1.06', '1'],
  ])
  expect([await count(page, 'actions'), await count(page, 'submits')]).toEqual([1, 1])
})

/** The button's own size, and where its droplet is meant to sit (design units: 1 is a 120th of its height). */
const plan = (page: Page): Promise<{ width: number; height: number }> =>
  page.evaluate(() => {
    const b = document.querySelector<HTMLElement>('#b')
    return { width: b?.offsetWidth ?? 0, height: b?.offsetHeight ?? 0 }
  })

/** The `content` of the spacer's `::after`: glass.css's divider where the droplet is apart and nothing draws it. */
const divider = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const spacer = document.querySelector('#b [data-glass-spacer]')
    return spacer === null ? '' : getComputedStyle(spacer, '::after').content
  })

test('the droplet: apart at rest it is drawn beside the body, as tall as the button, with the body pulled back for it', async ({
  page,
}) => {
  await mount(page)
  await make(page)
  await run(page, 3000)
  const { width, height } = await plan(page)
  const unit = height / 120
  // The body pulls back 1.25 of the height, the droplet sits at the host's end, round, as tall as the body.
  expect((await uniform(page, 'uBodyX'))[0]).toBeCloseTo((-height * 1.25) / 2 / unit, 1)
  const drop = await uniform(page, 'uDrop')
  expect(drop[0]).toBeCloseTo((width / 2 - height / 2) / unit, 1)
  expect(drop[1]).toBeCloseTo(height / 2 / unit, 1)
  expect(drop[2]).toBeCloseTo(0, 1)
  const half = await uniform(page, 'uHalf')
  expect(half[0]).toBeCloseTo((width / 2 - (height * 1.25) / 2) / unit, 1)
  // The glass draws the droplet, so the divider glass.css stands in with is gone.
  expect(await divider(page)).toBe('none')
})

test('the droplet melts into the body while the action runs, and stays merged once it is done', async ({ page }) => {
  await mount(page)
  await make(page)
  await run(page, 3000)
  await page.focus('#b')
  await page.keyboard.press('Enter')
  await run(page, 100)
  expect(await look(page)).toMatchObject({ state: 'pending' })
  await run(page, 300)
  await run(page, 3000)
  expect(await look(page)).toMatchObject({ state: 'success' })
  expect(await uniform(page, 'uDrop')).toEqual([0, 0, 0])
  expect(await uniform(page, 'uBodyX')).toEqual([0])
})

test('the droplet splits off again on a reset, and the glass nods once as it does', async ({ page }) => {
  await mount(page)
  await make(page)
  await run(page, 3000)
  await page.focus('#b')
  await page.keyboard.press('Enter')
  await run(page, 3500)
  expect(await uniform(page, 'uDrop')).toEqual([0, 0, 0])
  await page.evaluate(() => {
    const b = document.querySelector<HTMLElement>('#b')
    if (b === null) throw new Error('setup')
    ;(window as unknown as TestWindow & { handle: { reset(): void } }).handle.reset()
  })
  await run(page, 150)
  // The droplet is on its way out, and the glass is swollen for the nod.
  expect((await uniform(page, 'uDrop'))[1]).toBeGreaterThan(0)
  expect(await scaleOf(page)).toBeGreaterThan(1)
  await run(page, 3000)
  expect(await scaleOf(page)).toBe(1)
  expect((await uniform(page, 'uDrop'))[0]).toBeGreaterThan(0)
})

test('off screen the droplet is merged, and it splits off as the button comes back (#115)', async ({ page }) => {
  await mount(page)
  await make(page)
  await run(page, 3000)
  const apart = (await uniform(page, 'uBodyX'))[0] ?? 0
  expect(apart).toBeLessThan(0)
  /** Moves the scene and the button by `y` px and waits until the page's observers have told of it. */
  const move = (y: number): Promise<void> =>
    page.evaluate(
      (to) =>
        new Promise<void>((done) => {
          for (const id of ['#scene', '#f']) (document.querySelector(id) as HTMLElement).style.translate = `0 ${to}px`
          new IntersectionObserver(([entry], observer) => {
            if (entry?.isIntersecting !== (to === 0)) return
            observer.disconnect()
            done()
          }).observe(document.querySelector('#b') as Element)
        }),
      y,
    )
  await move(-2000)
  await run(page, 2000)
  await move(0)
  await run(page, 48)
  // It has only begun to leave: theirs is apart only while it is seen (glass-layer.tsx, view.visible).
  expect((await uniform(page, 'uBodyX'))[0]).toBeGreaterThan(apart / 2)
  await run(page, 3000)
  expect((await uniform(page, 'uBodyX'))[0]).toBeCloseTo(apart, 1)
})

test('under reduced motion the droplet is out or in at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mount(page)
  await make(page)
  await run(page, 100)
  expect((await uniform(page, 'uDrop'))[1]).toBeGreaterThan(0)
  await page.focus('#b')
  await page.keyboard.press('Enter')
  await run(page, 20)
  expect(await uniform(page, 'uDrop')).toEqual([0, 0, 0])
})

test("an app's box-sizing reset leaves the label its room", async ({ page }) => {
  await mount(page)
  await make(page, 'css')
  const width = (): Promise<number> => page.evaluate(() => document.querySelector<HTMLElement>('#b')!.offsetWidth)
  const before = await width()
  await page.addStyleTag({ content: '*, *::before, *::after { box-sizing: border-box }' })
  expect(await width()).toBe(before)
})

test('with no WebGL2 the droplet stays the one glass.css draws', async ({ page }) => {
  await mount(page, { webgl2: false })
  await make(page, 'css')
  expect(await page.evaluate(() => document.querySelector<HTMLElement>('#b')?.dataset['glassDroplet'])).toBe('apart')
  expect(await uniform(page, 'uDrop')).toEqual([])
  expect(await divider(page)).toBe('""')
})

/** Makes the button's markup that of a server (its label is all it holds), clear of the scene's seams, its label unseen: what shows on it is the divider. */
async function bare(page: Page, size: string, droplet?: string): Promise<void> {
  await page.evaluate(
    ([s, d]) => {
      const b = document.querySelector<HTMLElement>('#b')
      const form = document.querySelector<HTMLElement>('#f')
      if (b === null || form === null) throw new Error('setup')
      form.style.cssText = 'position:absolute;left:10px;top:20px'
      for (const name of ['glass', 'glassButton', 'glassActionButton']) b.dataset[name] = ''
      b.dataset['glassSize'] = s
      if (d !== undefined) b.dataset['glassDroplet'] = d
      b.textContent = 'read it'
      b.style.setProperty('-webkit-text-fill-color', 'transparent')
    },
    [size, droplet] as const,
  )
}

/** Where a line 1 px wide stands on the button, from its right edge, and where its label ends, from there too. */
async function lines(page: Page): Promise<{ at: number[]; label: number }> {
  const { box, label } = await page.evaluate(() => {
    const b = document.querySelector('#b')
    const text = b?.querySelector('[data-glass-text]') ?? b
    if (b === null || text === null || text === undefined) throw new Error('setup')
    const range = document.createRange()
    range.selectNodeContents(text)
    const { x, y, width, right } = b.getBoundingClientRect()
    return { box: { x, y, width }, label: right - range.getBoundingClientRect().right }
  })
  // A row over the arrow, between the round ends.
  const clip = { x: Math.ceil(box.x) + 14, y: box.y + 10, width: Math.floor(box.width) - 28, height: 1 }
  const shot = await page.screenshot({ clip, scale: 'css' })
  const row = await page.evaluate(
    async (bytes) => {
      const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
      const canvas = document.createElement('canvas')
      canvas.width = image.width
      const ctx = canvas.getContext('2d')
      ctx?.drawImage(image, 0, 0)
      const data = ctx?.getImageData(0, 0, image.width, 1).data ?? new Uint8ClampedArray()
      return Array.from({ length: image.width }, (_, i) => (data[i * 4] ?? 0) + (data[i * 4 + 1] ?? 0))
    },
    [...shot],
  )
  const dark = (i: number): boolean =>
    [i - 2, i + 2].every((j) => row[j] !== undefined && (row[j] ?? 0) - (row[i] ?? 0) > 20)
  const right = box.x + box.width
  return { at: row.flatMap((_, i) => (dark(i) ? [Math.round(right - (clip.x + i))] : [])), label }
}

for (const [size, drop] of [
  ['sm', 32],
  ['md', 40],
  ['lg', 48],
] as const) {
  test(`${size}: no divider crosses the label before the button is made, on either tier that shows one (#230)`, async ({
    page,
  }) => {
    await mount(page, { webgl2: false })
    await bare(page, size)
    expect((await lines(page)).at, 'as the server put it').toEqual([])
    await bare(page, size, 'apart')
    expect((await lines(page)).at, 'said to be apart').toEqual([])
    await page.evaluate(() => {
      const b = document.querySelector<HTMLElement>('#b')
      if (b !== null) (window as unknown as TestWindow).lg.createGlass(b, { tier: 'svg' })
    })
    expect((await lines(page)).at, 'under a glass').toEqual([])
  })

  test(`${size}: made, the divider stands where the droplet begins, once there is room beside the label (#230)`, async ({
    page,
  }) => {
    await mount(page, { webgl2: false })
    await bare(page, size)
    // The room beside the label springs open: held where it begins, and then where it ends.
    const at = (end: boolean): Promise<void> =>
      page.evaluate((over) => {
        const spacer = document.querySelector('#b [data-glass-spacer]')
        for (const animation of spacer?.getAnimations() ?? []) {
          animation.pause()
          if (over) animation.finish()
          else animation.currentTime = 0
        }
      }, end)
    await page.evaluate((s) => {
      const b = document.querySelector<HTMLButtonElement>('#b')
      if (b === null) throw new Error('setup')
      ;(window as unknown as TestWindow).lg.createActionButton(b, { size: s, tier: 'css', onAction: () => null })
      const spacer = b.querySelector<HTMLElement>('[data-glass-spacer]')
      // From merged to apart, as after a reset.
      b.dataset['glassDroplet'] = 'merged'
      for (const animation of spacer?.getAnimations() ?? []) animation.finish()
      spacer?.getBoundingClientRect()
      b.dataset['glassDroplet'] = 'apart'
    }, size)
    await at(false)
    expect((await lines(page)).at, 'no room yet').toEqual([])
    await at(true)
    const { at: seen, label } = await lines(page)
    // (The button's border is 1 px, and so is the line.)
    expect(seen).toEqual([drop + 2])
    expect(label).toBeGreaterThan(drop + 2)
  })
}
