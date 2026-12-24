import { createApp, Fragment, h, type App, type VNode } from 'vue'

let app: App | null = null
let host: HTMLElement | null = null
let scene: HTMLCanvasElement | null = null

/**
 * Waits this many animation frames: for what must not happen, so the wait follows the page's own
 * pace and not a guess in milliseconds. What must happen is polled for instead.
 */
export function frames(count = 1): Promise<void> {
  return new Promise<void>((resolve) => {
    const step = (left: number): void => {
      if (left <= 0) resolve()
      else
        requestAnimationFrame(() => {
          step(left - 1)
        })
    }
    step(count)
  })
}

/** Mounts what `render` returns (several nodes are fine) in a fresh container, and waits for effects. */
export async function mount(render: () => VNode | VNode[], { settle = true } = {}): Promise<HTMLElement> {
  host = document.createElement('div')
  document.body.append(host)
  app = createApp({ render: () => h(Fragment, null, [render()].flat()) })
  app.mount(host)
  if (settle) await frames()
  return host
}

/**
 * The page's frames, run by hand: each `step` runs the frames the glass has asked for, 1/30 s of a
 * clock of its own apart, until it asks for none (the glass at rest). Glass steps by the time between
 * two frames, 1/30 s at most, so a frame of 1/30 s is its longest step and the fewest draws: on a slow machine
 * (a software GL under load) every draw costs, and a wait of so many seconds for its light to fade is a wait
 * on the machine. The clock never runs behind the page's own, so a frame the page ran itself is not stepped back.
 * A step runs 90 frames at most (`most`): a glass that does not rest fails the test on its count, not on its timeout.
 */
export function byHand(): { step(most?: number): number; stop(): void } {
  // Kept to be called with the window as `this` below.
  // oxlint-disable-next-line typescript/unbound-method
  const real = window.requestAnimationFrame
  let queue: FrameRequestCallback[] = []
  let now = performance.now()
  window.requestAnimationFrame = (callback) => queue.push(callback)
  return {
    step(most = 90) {
      let ran = 0
      while (queue.length > 0 && ran < most) {
        const due = queue
        queue = []
        now = Math.max(now + 1000 / 30, performance.now())
        for (const callback of due) callback(now)
        ran++
      }
      return ran
    },
    // What was still asked for goes to the real frames, so the loop is not left waiting for one that never comes.
    stop() {
      window.requestAnimationFrame = real
      for (const callback of queue) real.call(window, callback)
      queue = []
    },
  }
}

/** What has to be there. */
export function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('not there')
  return value
}

/** Puts glass.css in a document, as a page that imports it has it. */
export async function styled(doc: Document = document): Promise<void> {
  const link = doc.createElement('link')
  link.rel = 'stylesheet'
  link.href = new URL('../../core/glass.css', import.meta.url).href
  const loaded = new Promise((resolve, reject) => {
    link.addEventListener('load', resolve)
    link.addEventListener('error', reject)
  })
  doc.head.append(link)
  await loaded
}

/**
 * The page's clock and its frames, both run by hand, for what times itself with `performance.now()` (a drum): `until`
 * runs frames (1/60 s each) until `done` holds, with a macrotask between them for what is not a frame, and fails on the
 * count if it never does. `stop` gives the page its own back, with what was still asked for.
 */
export function onClock(): { until(done: () => boolean, most?: number): Promise<number>; stop(): void } {
  // Kept to be called with the window as `this` below.
  // oxlint-disable-next-line typescript/unbound-method
  const { requestAnimationFrame: ask, cancelAnimationFrame: cancel } = window
  const queue = new Map<number, FrameRequestCallback>()
  let ids = 1_000_000_000
  let now = performance.now()
  window.requestAnimationFrame = (callback) => {
    queue.set(++ids, callback)
    return ids
  }
  window.cancelAnimationFrame = (id) => {
    queue.delete(id)
  }
  Object.defineProperty(performance, 'now', { value: () => now, configurable: true })
  return {
    async until(done, most = 600) {
      for (let ran = 0; ran <= most; ran++) {
        if (done()) return ran
        now += 1000 / 60
        const due = [...queue.values()]
        queue.clear()
        for (const callback of due) callback(now)
        // oxlint-disable-next-line no-await-in-loop
        await new Promise<void>((resolve) => {
          setTimeout(resolve, 0)
        })
      }
      throw new Error(`still not there after ${most} frames`)
    },
    stop() {
      Reflect.deleteProperty(performance, 'now')
      window.requestAnimationFrame = ask
      window.cancelAnimationFrame = cancel
      for (const callback of queue.values()) ask.call(window, callback)
      queue.clear()
    },
  }
}

/** Unmounts the app of `mount` and removes what the tests added to the page. */
export function cleanup(): void {
  app?.unmount()
  host?.remove()
  scene?.remove()
  app = null
  host = null
  scene = null
  document.body.style.fontFamily = ''
}

/** Unmounts the app of `mount`, leaving its container. */
export function unmount(): void {
  app?.unmount()
  app = null
}

/** A canvas painted one colour, at the top left of the page, for the glass to draw from. */
export function backdrop(colour = '#00ff00', width = 300, height = 200): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.style.cssText = `position:absolute;left:0;top:0;width:${width}px;height:${height}px`
  const ctx = canvas.getContext('2d')
  if (ctx !== null) {
    ctx.fillStyle = colour
    ctx.fillRect(0, 0, width, height)
  }
  document.body.append(canvas)
  scene = canvas
  return canvas
}

/** The number of SVG filters the glass has in the page. */
export const filters = (): number => document.querySelectorAll('svg[data-glass-filters] filter').length

/** The displacement scale of the filter in the page. */
export const scale = (): string | null =>
  document.querySelector('svg[data-glass-filters] feDisplacementMap')?.getAttribute('scale') ?? null

/**
 * What the glass shader was last given, by uniform name (the flash is uGlow, the light under a
 * press uLight). Every glass of a page shares one program, which looks its uniforms up once: the
 * spy is set before any glass draws (this module is imported first) and stays for the whole file.
 */
export const given: Record<string, number[]> = {}
{
  const P = WebGL2RenderingContext.prototype
  // Kept to be called with the context as `this` below.
  // oxlint-disable-next-line typescript/unbound-method
  const locate = P.getUniformLocation
  // oxlint-disable-next-line typescript/unbound-method
  const set = P.uniform4fv
  // oxlint-disable-next-line typescript/unbound-method
  const set1 = P.uniform1f
  const names = new WeakMap<WebGLUniformLocation, string>()
  P.getUniformLocation = function (this: WebGL2RenderingContext, program, name) {
    const at = locate.call(this, program, name)
    if (at !== null) names.set(at, name)
    return at
  }
  P.uniform4fv = function (this: WebGL2RenderingContext, at: WebGLUniformLocation | null, value: Float32List) {
    const name = at === null ? undefined : names.get(at)
    if (name !== undefined) given[name] = [...value]
    set.call(this, at, value)
  }
  P.uniform1f = function (this: WebGL2RenderingContext, at: WebGLUniformLocation | null, value: number) {
    const name = at === null ? undefined : names.get(at)
    if (name !== undefined) given[name] = [value]
    set1.call(this, at, value)
  }
}

/** Forgets what the shader was given. */
export function forget(): void {
  for (const key of Object.keys(given)) delete given[key]
}

/**
 * The page's WebGL draws do nothing from here on, for a file of tests that reads no pixels: frames, springs and what is
 * written on the page still run, and the software rasterizer (the cost of a frame on CI) is skipped. As e2e/skip-draws.ts.
 */
export function skipDraws(): void {
  Object.assign(WebGL2RenderingContext.prototype, { drawArrays() {}, generateMipmap() {} })
}
