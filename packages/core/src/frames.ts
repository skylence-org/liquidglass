/*!
 * The timing below is Liquid Glass UI's engine's (github.com/bilalgursen/liquid-glass, ce60ac1).
 * MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/**
 * One frame loop for all the glass of a window. A glass asks for the next frame (`request`) when
 * something it shows has changed, and asks again from its frame for as long as it moves; once
 * nothing does, no frame is asked for and the loop stops. Interactive glass also leans its rim
 * towards the mouse (the cursor light, pose.ts): the loop brings that light in and out, and draws
 * such glass again (`lean`) on a frame where it has changed.
 *
 * The timing is Liquid Glass UI's engine's: a frame after a rest steps 1/60 s, the others the time
 * since the one before, 1/30 s at most, so a slow frame does not throw a spring.
 */

import { stepCursor, type Cursor } from './pose.ts'

/** Called on a frame with the seconds it steps and whether the cursor light changed on it. True asks for the next frame too. */
export type Ticker = (dt: number, relight: boolean) => boolean

type Clock = { requestAnimationFrame(callback: (now: number) => void): number }

/**
 * What draws a frame's glass together (webgl.ts, the renderer): opened before the frame's glass is
 * stepped and measured, flushed once every glass has been, inside the same frame.
 */
export type Batch = { open(): void; flush(): void }

export class FrameLoop {
  /** The mouse over the page, for the cursor light. Whoever hears the mouse moves it, then calls `moved`. */
  readonly cursor: Cursor = { x: 0, y: 0, active: false, mix: 0 }
  readonly #clock: Clock
  readonly #still: () => boolean
  readonly #due = new Set<Ticker>()
  readonly #leaning = new Set<Ticker>()
  readonly #batches = new Set<Batch>()
  readonly #checks = new Set<(dt: number) => boolean>()
  #moved = false
  #pending = false
  #framing = false
  #last = 0

  /** `still`: whether the page asks for reduced motion now. */
  constructor(clock: Clock, still: () => boolean) {
    this.#clock = clock
    this.#still = still
  }

  /** Whether the page asks for reduced motion now. */
  get still(): boolean {
    return this.#still()
  }

  /** Calls `ticker` on the next frame. */
  request(ticker: Ticker): void {
    this.#due.add(ticker)
    this.#wake()
  }

  /** Calls `ticker` on every frame on which the cursor light changes, until it is removed. */
  lean(ticker: Ticker): void {
    this.#leaning.add(ticker)
  }

  /** Calls `check` at the start of every frame, with the seconds it steps, for as long as it returns true: the glass it asks a frame for is drawn on that same one. */
  follow(check: (dt: number) => boolean): void {
    this.#checks.add(check)
    this.#wake()
  }

  unfollow(check: (dt: number) => boolean): void {
    this.#checks.delete(check)
  }

  /** Opens and flushes `batch` around every frame. Returns what stops it. */
  batch(batch: Batch): () => void {
    this.#batches.add(batch)
    return () => {
      this.#batches.delete(batch)
    }
  }

  /** No more frames for `ticker`. */
  remove(ticker: Ticker): void {
    this.#due.delete(ticker)
    this.#leaning.delete(ticker)
  }

  /** The mouse has moved over the page, or left it: the cursor light changes on the next frame. */
  moved(): void {
    if (this.#leaning.size === 0) return
    this.#moved = true
    this.#wake()
  }

  #wake(): void {
    if (this.#pending || this.#framing) return
    this.#pending = true
    this.#clock.requestAnimationFrame(this.#frame)
  }

  readonly #frame = (now: number): void => {
    this.#pending = false
    const dt = this.#last === 0 ? 1 / 60 : Math.min((now - this.#last) / 1000, 1 / 30)
    this.#last = now
    const leaning = this.#leaning.size > 0
    const before = this.cursor.mix
    const coming = leaning && stepCursor(this.cursor, dt, this.#still())
    const relight = leaning && (this.#moved || this.cursor.mix !== before)
    this.#moved = false
    if (relight) for (const ticker of this.#leaning) this.#due.add(ticker)
    this.#framing = true
    for (const batch of this.#batches) batch.open()
    try {
      for (const check of this.#checks) if (!check(dt)) this.#checks.delete(check)
      const due = [...this.#due]
      this.#due.clear()
      for (const ticker of due) if (ticker(dt, relight)) this.#due.add(ticker)
    } finally {
      for (const batch of this.#batches) batch.flush()
      this.#framing = false
    }
    if (this.#due.size > 0 || this.#checks.size > 0 || coming) this.#wake()
    else this.#last = 0
  }
}

/** Calls `work` once the page has nothing to do, or (no requestIdleCallback) a little later. */
export function whenIdle(win: Window, work: () => void): void {
  if ('requestIdleCallback' in win) win.requestIdleCallback(work)
  else setTimeout(work, 200)
}

const loops = new WeakMap<Window, FrameLoop>()

/** The frame loop of a window, made when its first glass asks. */
export function loopOf(win: Window): FrameLoop {
  let loop = loops.get(win)
  if (loop === undefined) {
    const reduced = win.matchMedia('(prefers-reduced-motion: reduce)')
    loop = new FrameLoop(win, () => reduced.matches)
    loops.set(win, loop)
  }
  return loop
}
