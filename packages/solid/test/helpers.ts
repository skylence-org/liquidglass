import { render } from 'solid-js/web'
import type { JSX } from 'solid-js'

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

let host: HTMLElement | null = null
let dispose: (() => void) | null = null
const scenes: HTMLCanvasElement[] = []

/** Renders into a fresh container and waits for effects to run. */
export async function mount(view: () => JSX.Element, { settle = true } = {}): Promise<HTMLElement> {
  host = document.createElement('div')
  document.body.append(host)
  dispose = render(view, host)
  if (settle) await frames()
  return host
}

/**
 * The page's frames, run by hand: each `step` runs the frames the glass has asked for, 1/30 s of a
 * clock of its own apart, until it asks for none (the glass at rest). Glass steps by the time between
 * two frames, 1/30 s at most, so a frame of 1/30 s is its longest step and the fewest draws: on a slow machine
 * (a software GL under load) every draw costs, and a wait of so many seconds for its light to fade is a wait
 * on the machine. The clock never runs behind the page's own, so a frame the page ran itself is not stepped back.
 * A step runs 90 frames at most: a glass that does not rest fails the test on its count, not on its timeout.
 */
export function byHand(): { step(): number; stop(): void } {
  // Kept to be called with the window as `this` below.
  // oxlint-disable-next-line typescript/unbound-method
  const real = window.requestAnimationFrame
  let queue: FrameRequestCallback[] = []
  let now = performance.now()
  window.requestAnimationFrame = (callback) => queue.push(callback)
  return {
    step() {
      let ran = 0
      while (queue.length > 0 && ran < 90) {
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

/** Unmounts what `mount` rendered, as the app would. */
export function unmount(): void {
  dispose?.()
  dispose = null
}

/** Puts back what the test changed on the page. */
export function cleanup(): void {
  unmount()
  host?.remove()
  host = null
  for (const canvas of scenes.splice(0)) canvas.remove()
  document.body.style.fontFamily = ''
}

/** A canvas at the top left of the page, filled with a colour, for the glass to draw from. */
export function scene(colour: string, width = 300, height = 200): HTMLCanvasElement {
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
  scenes.push(canvas)
  return canvas
}

/** The material and the button's look, as a page that imports glass.css has them. */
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
 * What the glass shader was last given, by uniform name (the flash is uGlow, the light under a
 * press uLight). Every glass of the page shares one program, which looks its uniforms up once: the
 * spy is set before any glass draws and stays for the whole file.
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
