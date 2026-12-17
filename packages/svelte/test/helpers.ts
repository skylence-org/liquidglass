import { flushSync, mount, unmount, type Component } from 'svelte'

const mounted: { host: HTMLElement; instance: Record<string, unknown> }[] = []
const scenes: HTMLElement[] = []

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

/** Mounts a component into a fresh container of the page. */
export function render<Props extends Record<string, unknown>>(component: Component<Props>, props: Props): HTMLElement {
  const host = document.createElement('div')
  document.body.append(host)
  mounted.push({ host, instance: mount(component, { target: host, props }) })
  flushSync()
  return host
}

/** Takes everything the test mounted off the page, the way a page going away would. */
export async function cleanup(): Promise<void> {
  await Promise.all(
    mounted.splice(0).map(async ({ host, instance }) => {
      await unmount(instance)
      host.remove()
    }),
  )
  for (const canvas of scenes.splice(0)) canvas.remove()
  document.body.style.fontFamily = ''
  for (const key of Object.keys(given)) delete given[key]
}

/** A canvas at the top left of the page, painted one colour, for the glass to draw from. */
export function scene(colour = '#00ff00'): HTMLCanvasElement {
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

/** The displacement scale of the filter in the page. */
export function scale(): string | null {
  return document.querySelector('svg[data-glass-filters] feDisplacementMap')?.getAttribute('scale') ?? null
}

export const filters = (): number => document.querySelectorAll('svg[data-glass-filters] filter').length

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
