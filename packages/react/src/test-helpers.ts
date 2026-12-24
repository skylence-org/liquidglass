import { afterEach } from 'vite-plus/test'

/**
 * Whatever a test left faked (its `stop` was never reached: a timeout, a failed expect before its `finally`) is put back by
 * the `afterEach` below, the last one first (each puts back what it found), so the next test does not run on the last one's clock.
 */
const faked = new Set<() => void>()
afterEach(() => {
  for (const stop of [...faked].toReversed()) stop()
})

/** Puts what a test faked back, once: the `stop` of a helper, which the `afterEach` above calls if the test did not. */
function undoing(restore: () => void): () => void {
  const stop = (): void => {
    faked.delete(stop)
    restore()
  }
  faked.add(stop)
  return stop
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

/**
 * The page's frames, run by hand: each `step` runs the frames the glass has asked for, 1/30 s of a
 * clock of its own apart, until it asks for none (the glass at rest). Glass steps by the time between
 * two frames, 1/30 s at most, so a frame of 1/30 s is its longest step and the fewest draws: on a slow machine
 * (a software GL under load) every draw costs, and a wait of so many seconds for its light to fade is a wait
 * on the machine. The clock never runs behind the page's own, so a frame the page ran itself is not stepped back.
 * A step runs 90 frames at most (`most`): a glass that does not rest fails the test on its count, not on its timeout.
 * The frames get ids of their own, so a `cancelAnimationFrame` cancels the frame it was given and no other.
 */
export function byHand(): { step(most?: number): number; stop(): void } {
  // Kept to be called with the window as `this` below.
  // oxlint-disable-next-line typescript/unbound-method
  const { requestAnimationFrame: real, cancelAnimationFrame: cancel } = window
  let queue = new Map<number, FrameRequestCallback>()
  let ids = 1_000_000_000
  let now = performance.now()
  window.requestAnimationFrame = (callback) => {
    queue.set(++ids, callback)
    return ids
  }
  window.cancelAnimationFrame = (id) => {
    queue.delete(id)
  }
  // What was still asked for goes to the real frames, so the loop is not left waiting for one that never comes.
  const stop = undoing(() => {
    window.requestAnimationFrame = real
    window.cancelAnimationFrame = cancel
    for (const callback of queue.values()) real.call(window, callback)
    queue.clear()
  })
  return {
    step(most = 90) {
      let ran = 0
      while (queue.size > 0 && ran < most) {
        const due = [...queue.values()]
        queue = new Map()
        now = Math.max(now + 1000 / 30, performance.now())
        for (const callback of due) callback(now)
        ran++
      }
      return ran
    },
    stop,
  }
}

/**
 * The page's clock and its frames, both run by hand, for what times itself with `performance.now()` and not with the
 * frame's stamp (a drum, a glide, the speed of a flick): `frame` moves the clock one frame on (1/60 s) and runs the
 * frames asked for, and nothing else moves it, so no result depends on how fast the machine is. `until` runs frames
 * until `done` holds (a macrotask between frames lets what is not a frame run: React's scheduler, a timer at 0), and fails
 * on the count if it never does (`most` frames), not on a timeout. `stop` gives the page
 * its own clock and frames back, and hands on what was still asked for.
 */
export function onClock(): {
  frame(count?: number): void
  until(done: () => boolean, most?: number): Promise<number>
  stop(): void
} {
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
  const stop = undoing(() => {
    Reflect.deleteProperty(performance, 'now')
    window.requestAnimationFrame = ask
    window.cancelAnimationFrame = cancel
    for (const callback of queue.values()) ask.call(window, callback)
    queue.clear()
  })
  const frame = (count = 1): void => {
    for (let i = 0; i < count; i++) {
      now += 1000 / 60
      const due = [...queue.values()]
      queue.clear()
      for (const callback of due) callback(now)
    }
  }
  return {
    frame,
    async until(done, most = 600) {
      for (let ran = 0; ran <= most; ran++) {
        if (done()) return ran
        frame()
        // oxlint-disable-next-line no-await-in-loop
        await new Promise<void>((resolve) => {
          setTimeout(resolve, 0)
        })
      }
      throw new Error(`still not there after ${most} frames`)
    },
    stop,
  }
}

/** Options that are an attribute too, on the elements that know it. */
const NATIVE = new Set(['checked', 'disabled', 'form', 'max', 'min', 'name', 'placeholder', 'readOnly', 'value'])

/**
 * Where an option of a component (a key of `options`) has become an attribute in `host`: `<button shadow>`. An attribute
 * the element knows by that name (an input's `name`) is none, nor is one inside an icon (an svg has a `fill` of its own).
 */
export function leaked(host: HTMLElement, options: readonly object[]): string[] {
  const names = new Set(options.flatMap((o) => Object.keys(o)))
  return [...host.querySelectorAll('*')]
    .filter((element) => element instanceof HTMLElement)
    .flatMap((element) =>
      [...names]
        .filter((name) => element.hasAttribute(name) && !(NATIVE.has(name) && name in element))
        .map((name) => `<${element.localName} ${name}>`),
    )
}

/**
 * The page's WebGL draws do nothing from here on, for a file of tests that reads no pixels: frames, springs and what is
 * written on the page still run, and the software rasterizer (the cost of a frame on CI) is skipped. As e2e/skip-draws.ts.
 */
export function skipDraws(): void {
  Object.assign(WebGL2RenderingContext.prototype, { drawArrays() {}, generateMipmap() {} })
}
