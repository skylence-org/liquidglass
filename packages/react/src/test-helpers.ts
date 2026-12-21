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

/**
 * The page's clock and its frames, both run by hand, for what times itself with `performance.now()` and not with the
 * frame's stamp (a drum, a glide, the speed of a flick): `frame` moves the clock one frame on (1/60 s) and runs the
 * frames asked for, and nothing else moves it, so no result depends on how fast the machine is. `until` runs frames
 * until `done` holds, and fails on the count if it never does (`most` frames), not on a timeout. `stop` gives the page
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
    // A macrotask between frames lets what is not a frame (React's scheduler, a timer at 0) run.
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
    stop() {
      Reflect.deleteProperty(performance, 'now')
      window.requestAnimationFrame = ask
      window.cancelAnimationFrame = cancel
      for (const callback of queue.values()) ask.call(window, callback)
      queue.clear()
    },
  }
}
