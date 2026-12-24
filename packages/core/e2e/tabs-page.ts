import type { Page } from '@playwright/test'

// The page the tabs specs open: tabs at 40, 40 on a stopped clock, and a recorder of the glass shader's
// uniforms for each draw to the screen.
const ORIGIN = 'https://liquidglass.test'

export type Values = Record<string, number | number[]>
export type TabsWindow = Window & { drawn: { frames: Values[]; contexts: number } }

/** Keeps the uniforms of every draw of the glass shader, and counts the WebGL2 contexts the page asks for. */
export function record(): void {
  const w = window as unknown as TabsWindow
  w.drawn = { frames: [], contexts: 0 }
  const names = new WeakMap<WebGLUniformLocation, string>()
  // Each program keeps its own uniforms: the lens of a tab bar has a shader of its own.
  const given = new WeakMap<WebGLProgram, Values>()
  const now: { values: Values } = { values: {} }
  const P = WebGL2RenderingContext.prototype
  // oxlint-disable-next-line typescript/unbound-method
  const locate = P.getUniformLocation
  P.getUniformLocation = function (this: WebGL2RenderingContext, program, name) {
    const at = locate.call(this, program, name)
    if (at !== null) names.set(at, name)
    return at
  }
  // oxlint-disable-next-line typescript/unbound-method
  const use = P.useProgram
  P.useProgram = function (this: WebGL2RenderingContext, program) {
    use.call(this, program)
    now.values = (program === null ? undefined : given.get(program)) ?? {}
    if (program !== null) given.set(program, now.values)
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
          now.values[key] = list.length === 1 ? Number(list[0]) : list.map(Number)
        }
        return Reflect.apply(original, this, [at, ...v])
      },
    })
  }
  // oxlint-disable-next-line typescript/unbound-method
  const draw = P.drawArrays
  P.drawArrays = function (this: WebGL2RenderingContext, ...args) {
    // The glass shader has uHalf; the pictures and the frost pass do not, and the lens draws to the surface (no framebuffer).
    if (now.values['uHalf'] !== undefined && this.getParameter(this.FRAMEBUFFER_BINDING) === null) {
      w.drawn.frames.push(structuredClone(now.values))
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

export type Setup = {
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
  // A clock that is stopped between the steps, and starts on a frame (1_700_000_000_000 is a multiple of 16): a clock that
  // runs on in real time moves the hold's 100 ms timer among the frames by the time a pointer call takes, and the
  // lens appears a frame earlier or later than in the recording of theirs (tabs-reference.spec.ts).
  await p.clock.install({ time: 1_700_000_000_000 })
  await p.clock.pauseAt(1_700_000_000_096)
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
  // Thirty frames, as tools/reference/tabs.mjs lets pass: the frames' phase to the clock is part of what is drawn.
  await run(p, 480)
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

export const flag = (p: Page, name: string): Promise<boolean> =>
  p.evaluate((n) => document.querySelector('#tabs')?.hasAttribute(n) ?? false, name)

/** The centre of the tab with this value, on the page. */
export async function centre(p: Page, value: string): Promise<[number, number]> {
  const box = await p.locator(`[data-value="${value}"]`).boundingBox()
  if (box === null) throw new Error(`no tab ${value}`)
  return [box.x + box.width / 2, box.y + box.height / 2]
}

export const selected = (p: Page): Promise<string | null> =>
  p.evaluate(() => document.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.dataset['value'] ?? null)
