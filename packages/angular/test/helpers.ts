import { Component, type Type } from '@angular/core'
import { TestBed, type ComponentFixture } from '@angular/core/testing'
import { expect } from 'vite-plus/test'

/** Loads core's glass.css into the page, as a page that imports it has it. */
export async function loadGlassCss(): Promise<void> {
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = new URL('../../core/glass.css', import.meta.url).href
  const loaded = new Promise((resolve, reject) => {
    link.addEventListener('load', resolve)
    link.addEventListener('error', reject)
  })
  document.head.append(link)
  await loaded
}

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

let context: Record<string, unknown> = {}

/** The component each test renders: the test gives its template, and what that template reads. */
@Component({ template: '' })
export class Host {
  [name: string]: unknown

  constructor() {
    Object.assign(this, context)
  }
}

/**
 * Renders `template` (with `imports`, reading the fields of `fields`) and waits until it has
 * rendered and its after-render effects have run.
 */
export async function render(
  template: string,
  imports: Type<unknown>[],
  fields: Record<string, unknown> = {},
): Promise<ComponentFixture<Host>> {
  context = fields
  TestBed.overrideComponent(Host, { set: { template, imports } })
  const fixture = TestBed.createComponent(Host)
  await fixture.whenStable()
  return fixture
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

/** What an element holds, by node name, in order. Angular leaves comments where its blocks are; they draw nothing. */
export function children(element: Element | null): string[] {
  if (element === null) return []
  return [...element.childNodes].filter((n) => n.nodeType !== Node.COMMENT_NODE).map((n) => n.nodeName)
}

/** The element with id `b`, which each test renders. */
export function button(): HTMLElement {
  const found = document.querySelector<HTMLElement>('#b')
  if (found === null) throw new Error('no button')
  return found
}

/** Waits until `#b` is drawn on the webgl2 tier (the first glass of a page sets WebGL up, which takes a while). */
export async function drawn(): Promise<void> {
  await expect.poll(() => button().dataset['glassTier']).toBe('webgl2')
}

const scenes: HTMLCanvasElement[] = []

/** A canvas of one colour at the top left of the page, for the glass to draw from. */
export function backdrop(colour = '#00ff00'): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = 300
  canvas.height = 200
  canvas.style.cssText = 'position:absolute;left:0;top:0;width:300px;height:200px'
  const ctx = canvas.getContext('2d')
  if (ctx !== null) {
    ctx.fillStyle = colour
    ctx.fillRect(0, 0, 300, 200)
  }
  document.body.append(canvas)
  scenes.push(canvas)
  return canvas
}

/** Takes the canvases `backdrop` made off the page. */
export function removeBackdrops(): void {
  for (const canvas of scenes.splice(0)) canvas.remove()
}

/**
 * What the glass shader was last given, by uniform name (the flash is uGlow, the light under a
 * press uLight). Every glass of the page shares one program, which looks its uniforms up once: the
 * spy is set when this module loads, before any glass draws, and stays for the whole file.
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
export function forgetUniforms(): void {
  for (const key of Object.keys(given)) delete given[key]
}

/**
 * Watches the `data-glass-tier` of the element with this id from now on. The returned function
 * gives every value it has had, in order: the first is null (no glass yet). One glass over a
 * backdrop goes null, svg (while WebGL sets up, where the browser draws SVG filters), webgl2; a
 * glass taken off and made again shows a null in between, as `destroy` removes the attribute.
 */
export function watchTier(id: string): () => (string | null)[] {
  const before: (string | null)[] = []
  const note = (records: MutationRecord[]): void => {
    for (const record of records)
      if (record.target instanceof Element && record.target.id === id) before.push(record.oldValue)
  }
  const observer = new MutationObserver(note)
  observer.observe(document.body, {
    subtree: true,
    attributes: true,
    attributeFilter: ['data-glass-tier'],
    attributeOldValue: true,
  })
  return () => {
    note(observer.takeRecords())
    return [...before, document.querySelector<HTMLElement>(`#${id}`)?.dataset['glassTier'] ?? null]
  }
}

/**
 * The page's WebGL draws do nothing from here on, for a file of tests that reads no pixels: frames, springs and what is
 * written on the page still run, and the software rasterizer (the cost of a frame on CI) is skipped. As e2e/skip-draws.ts.
 */
export function skipDraws(): void {
  Object.assign(WebGL2RenderingContext.prototype, { drawArrays() {}, generateMipmap() {} })
}
