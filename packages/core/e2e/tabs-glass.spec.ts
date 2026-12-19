import { expect, test, type Page } from '@playwright/test'

// createTabs's lens, on the webgl2 tier: the glass drawn over the tabs as a press or a selection moves it
// (Liquid Glass UI's GlassLens), and what the pointer and the keys do to it. Compared with theirs in
// tabs-reference.spec.ts; the behaviour of the tabs themselves is tabs.spec.ts's.
const ORIGIN = 'https://liquidglass.test'

type Values = Record<string, number | number[]>
type TabsWindow = Window & { drawn: { frames: Values[]; contexts: number } }

/** Keeps the uniforms of every draw of the glass shader, and counts the WebGL2 contexts the page asks for. */
function record(): void {
  const w = window as unknown as TabsWindow
  w.drawn = { frames: [], contexts: 0 }
  const names = new WeakMap<WebGLUniformLocation, string>()
  const values: Values = {}
  const P = WebGL2RenderingContext.prototype
  // oxlint-disable-next-line typescript/unbound-method
  const locate = P.getUniformLocation
  P.getUniformLocation = function (this: WebGL2RenderingContext, program, name) {
    const at = locate.call(this, program, name)
    if (at !== null) names.set(at, name)
    return at
  }
  for (const name of Object.getOwnPropertyNames(P).filter((n) => /^uniform[1-4][fi]v?$/u.test(n))) {
    const original: unknown = Reflect.get(P, name)
    if (typeof original !== 'function') continue
    Object.defineProperty(P, name, {
      configurable: true,
      writable: true,
      value: function (this: WebGL2RenderingContext, at: WebGLUniformLocation | null, ...v: unknown[]): unknown {
        const key = at === null ? undefined : names.get(at)
        if (key !== undefined) {
          const first = v[0]
          const list = ArrayBuffer.isView(first) || Array.isArray(first) ? Array.from(first as ArrayLike<number>) : v
          values[key] = list.length === 1 ? Number(list[0]) : list.map(Number)
        }
        return Reflect.apply(original, this, [at, ...v])
      },
    })
  }
  // oxlint-disable-next-line typescript/unbound-method
  const draw = P.drawArrays
  P.drawArrays = function (this: WebGL2RenderingContext, ...args) {
    // The glass shader has uHalf; the pictures and the frost pass do not, and the lens draws to the surface (no framebuffer).
    if (values['uHalf'] !== undefined && this.getParameter(this.FRAMEBUFFER_BINDING) === null) {
      w.drawn.frames.push(structuredClone(values))
    }
    draw.apply(this, args)
  }
  for (const proto of [HTMLCanvasElement.prototype, globalThis.OffscreenCanvas?.prototype]) {
    if (proto === undefined) continue
    const original: unknown = Reflect.get(proto, 'getContext')
    if (typeof original !== 'function') continue
    Object.defineProperty(proto, 'getContext', {
      configurable: true,
      writable: true,
      value: function (this: unknown, kind: string, ...rest: unknown[]): unknown {
        if (kind === 'webgl2') w.drawn.contexts++
        return Reflect.apply(original, this, [kind, ...rest])
      },
    })
  }
}

type Setup = {
  scheme?: 'light' | 'dark'
  /** The tabs' markup: the labels, as empty boxes 8 px wide for each letter (no font in the picture). */
  labels?: string[]
  disabled?: string
  value?: string
  size?: 'sm' | 'md' | 'lg'
  orientation?: 'vertical'
}

/** Serves the tabs at 40, 40 and opens the page on a stopped clock. */
export async function open(p: Page, setup: Setup = {}): Promise<void> {
  const { scheme = 'light', labels = ['Day', 'Week', 'Month'], disabled, value = 'week', size = 'md' } = setup
  await p.clock.install()
  await p.addInitScript(record)
  await p.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await p.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  const tab = (l: string): string =>
    `<button type="button" role="tab" data-value="${l.toLowerCase()}"${l === disabled ? ' disabled' : ''}><span style="display:inline-block;width:${8 * l.length}px;height:1em"></span></button>`
  await p.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"><style>html,body{margin:0;background:${scheme === 'dark' ? '#09090b' : '#fff'}}</style></head><body>
<div data-theme="${scheme}" style="position:absolute;left:40px;top:40px">
<div id="tabs" data-glass-tabs data-glass-size="${size}"${setup.orientation === 'vertical' ? ' data-orientation="vertical"' : ''}>${labels.map((l) => tab(l)).join('')}</div></div>
<script type="module">
  import { createTabs } from '/core.mjs'
  window.changes = []
  window.tabs = createTabs(document.getElementById('tabs'), { value: '${value}', size: '${size}', orientation: '${setup.orientation ?? 'horizontal'}', onValueChange: (v) => window.changes.push(v) })
</script></body></html>`,
    }),
  )
  await p.goto(`${ORIGIN}/`)
  await p.clock.runFor(500)
}

/** Steps `ms` of 16 ms frames. */
export async function run(p: Page, ms: number): Promise<void> {
  for (let at = 0; at < ms; at += 16) {
    // One frame after the other, in order.
    // oxlint-disable-next-line no-await-in-loop
    await p.clock.runFor(16)
  }
}

export const draws = (p: Page): Promise<number> =>
  p.evaluate(() => (window as unknown as TabsWindow).drawn.frames.length)

const flag = (p: Page, name: string): Promise<boolean> =>
  p.evaluate((n) => document.querySelector('#tabs')?.hasAttribute(n) ?? false, name)

/** The centre of the tab with this value, on the page. */
export async function centre(p: Page, value: string): Promise<[number, number]> {
  const box = await p.locator(`[data-value="${value}"]`).boundingBox()
  if (box === null) throw new Error(`no tab ${value}`)
  return [box.x + box.width / 2, box.y + box.height / 2]
}

const selected = (p: Page): Promise<string | null> =>
  p.evaluate(() => document.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.dataset['value'] ?? null)

test.describe('the lens of tabs', () => {
  test.beforeEach(({ browserName }) => {
    test.skip(
      browserName !== 'chromium',
      'The lens is drawn on the GPU: the reference traces were recorded in Chromium.',
    )
  })

  test('idle tabs draw nothing and hold no canvas', async ({ page: p }) => {
    await open(p)
    await run(p, 1000)
    expect(await draws(p)).toBe(0)
    expect(await flag(p, 'data-glass-moving')).toBe(false)
    expect(await p.evaluate(() => document.querySelector<HTMLCanvasElement>('#tabs canvas')?.width ?? 0)).toBe(0)
  })

  test('a press on the selected tab opens the lens, and it goes back in when it rests', async ({ page: p }) => {
    await open(p)
    await p.mouse.move(...(await centre(p, 'week')))
    await p.mouse.down()
    await run(p, 400)
    expect(await flag(p, 'data-glass-moving')).toBe(true)
    expect(await p.locator('#tabs').getAttribute('data-glass-tier')).toBe('webgl2')
    await p.mouse.up()
    await run(p, 1500)
    expect(await flag(p, 'data-glass-moving')).toBe(false)
    expect(await selected(p)).toBe('week')
  })

  test('a click on another tab slides the lens to it', async ({ page: p }) => {
    await open(p)
    await p.mouse.move(...(await centre(p, 'month')))
    await p.mouse.down()
    await run(p, 32)
    await p.mouse.up()
    await run(p, 160)
    expect(await selected(p)).toBe('month')
    expect(await flag(p, 'data-glass-moving')).toBe(true)
    expect(await flag(p, 'data-glass-traveling')).toBe(true)
    await run(p, 1500)
    expect(await flag(p, 'data-glass-moving')).toBe(false)
    expect(await p.evaluate(() => (window as unknown as { changes: string[] }).changes)).toEqual(['month'])
  })

  test('a press that is not the main button opens no lens (their #31)', async ({ page: p }) => {
    await open(p)
    await p.mouse.move(...(await centre(p, 'week')))
    await p.mouse.down({ button: 'right' })
    await run(p, 400)
    await p.mouse.up({ button: 'right' })
    await run(p, 400)
    expect(await draws(p)).toBe(0)
    expect(await flag(p, 'data-glass-moving')).toBe(false)
  })

  test('the keys move the selection and the lens is there at once, drawn not at all', async ({ page: p }) => {
    await open(p)
    await p.focus('[data-value="week"]')
    await p.keyboard.press('ArrowRight')
    await run(p, 600)
    expect(await selected(p)).toBe('month')
    expect(await draws(p)).toBe(0)
  })

  test('under reduced motion there is no lens: the highlight jumps', async ({ page: p }) => {
    await p.emulateMedia({ reducedMotion: 'reduce' })
    await open(p)
    await p.mouse.move(...(await centre(p, 'month')))
    await p.mouse.down()
    await run(p, 200)
    await p.mouse.up()
    await run(p, 600)
    expect(await selected(p)).toBe('month')
    expect(await draws(p)).toBe(0)
    expect(await p.locator('#tabs').getAttribute('data-glass-tier')).toBe('css')
  })

  test('a tab that cannot be chosen opens no lens', async ({ page: p }) => {
    await open(p, { disabled: 'Month' })
    await p.mouse.move(...(await centre(p, 'month')))
    await p.mouse.down()
    await run(p, 400)
    await p.mouse.up()
    await run(p, 400)
    expect(await draws(p)).toBe(0)
    expect(await selected(p)).toBe('week')
  })

  test('a press held on another tab has glass appear under it, and a release chooses that tab', async ({ page: p }) => {
    await open(p)
    await p.mouse.move(...(await centre(p, 'month')))
    await p.mouse.down()
    await run(p, 400)
    expect(await flag(p, 'data-glass-moving')).toBe(true)
    expect(await selected(p)).toBe('week')
    await p.mouse.up()
    await run(p, 1500)
    expect(await selected(p)).toBe('month')
    expect(await flag(p, 'data-glass-moving')).toBe(false)
  })

  test('dragging the lens to another tab and letting go chooses it', async ({ page: p }) => {
    await open(p)
    const [x, y] = await centre(p, 'week')
    const [toX] = await centre(p, 'month')
    await p.mouse.move(x, y)
    await p.mouse.down()
    await run(p, 64)
    for (let i = 1; i <= 10; i++) {
      // oxlint-disable-next-line no-await-in-loop
      await p.mouse.move(x + ((toX - x) * i) / 10, y)
      // oxlint-disable-next-line no-await-in-loop
      await run(p, 32)
    }
    await p.mouse.up()
    await run(p, 1500)
    expect(await selected(p)).toBe('month')
    expect(await p.evaluate(() => (window as unknown as { changes: string[] }).changes)).toEqual(['month'])
  })

  test('the tabs use the one WebGL2 context of the page', async ({ page: p }) => {
    await open(p)
    await p.mouse.move(...(await centre(p, 'week')))
    await p.mouse.down()
    await run(p, 400)
    await p.mouse.up()
    expect(await p.evaluate(() => (window as unknown as TabsWindow).drawn.contexts)).toBe(1)
  })
})

test('without WebGL2 the tabs still show and choose (the css tier)', async ({ page: p }) => {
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
  await open(p)
  await p.mouse.move(...(await centre(p, 'month')))
  await p.mouse.down()
  await run(p, 200)
  await p.mouse.up()
  await run(p, 600)
  expect(await selected(p)).toBe('month')
  expect(await p.locator('#tabs').getAttribute('data-glass-tier')).toBe('css')
  expect(await flag(p, 'data-glass-moving')).toBe(false)
})
