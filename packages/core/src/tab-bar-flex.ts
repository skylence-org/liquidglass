/*!
 * Ported from Liquid Glass UI's Tab Bar (github.com/bilalgursen/liquid-glass, 4.0.3, 38ed8b9:
 * glass-tab-bar-motion.ts). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * glass-shader.ts. Its motion and its lens are moerat's Liquid Glass's (github.com/unzoid/liquid-glass,
 * MIT License); full notice in tab-bar-motion.ts.
 */

/** How its lens gives way to its own speed: speeding up it lengthens and thins, slowing down it gathers. */

import { clamp, lerp, type Spring } from './motion.ts'
import { spring, stepPeriod, type Period } from './tab-bar-spring.ts'

/** Past `low` and `high` a value goes on only a little further, and ever less. */
function soft(x: number, low: number, high: number): number {
  const edge = clamp(x, low, high)
  const tail = (high - low) / 3
  return tail > 0 ? edge + tail * Math.tanh((0.55 * (x - edge)) / tail) : edge
}

/** The lens's speed is read again after this long (seconds), and forgotten after a gap longer than the second. */
const SAMPLE = 0.4 / 120
const GAP = 0.05 + 1e-9

export class Flex {
  /** The lens's width and height, as shares of its own. */
  readonly width: Spring = spring(1)
  readonly height: Spring = spring(1)
  /** How far its centre is from its place, as a share of its width's scale (px). */
  readonly drift: Spring = spring()
  /** Where the lens was when its speed was last read (null: never). */
  #at: number | null = null
  #speed = 0
  #change = 0
  #sampled = false
  #since = 0
  /** Where the three springs are on their way to: worked out at the end of the frame before. */
  #to = { w: 1, h: 1, x: 0 }
  #by: Period = { response: 0.444, damping: 0.56 }

  reset(): void {
    this.#at = null
    this.#sampled = false
    this.#speed = this.#change = this.#since = 0
    this.width.x = this.height.x = 1
    this.drift.x = this.width.v = this.height.v = this.drift.v = 0
    this.#to = { w: 1, h: 1, x: 0 }
  }

  /** Advances it by `dt` seconds: `x` is the lens's centre on the page, `w` and `h` the size it is on its way to. True while it still changes. */
  step(dt: number, x: number, w: number, h: number): boolean {
    this.#sample(dt, x + this.drift.x * this.width.x)
    const a = stepPeriod(this.width, this.#to.w, this.#by, dt, w)
    const b = stepPeriod(this.height, this.#to.h, this.#by, dt, h)
    const c = stepPeriod(this.drift, this.#to.x, this.#by, dt)
    this.#aim(w, h)
    const { w: sx, h: sy } = this.#to
    return a || b || c || Math.abs(sx - this.width.x) > 1e-4 || Math.abs(sy - this.height.x) > 1e-4
  }

  /** The lens's speed and how it changes, both smoothed, from where it is drawn. */
  #sample(dt: number, drawn: number): void {
    this.#since += dt
    if (this.#at === null || this.#since > GAP) {
      this.#sampled = false
      this.#at = drawn
      this.#speed = this.#change = this.#since = 0
    } else if (this.#since >= SAMPLE) {
      const next = this.#at + 0.3 * (drawn - this.#at)
      const weight = this.#sampled ? 0.3 : 1
      const now = this.#speed + weight * ((next - this.#at) / this.#since - this.#speed)
      this.#change += weight * ((Math.abs(now) - Math.abs(this.#speed)) / this.#since - this.#change)
      this.#speed = now
      this.#at = next
      this.#sampled = true
      this.#since = 0
    }
  }

  /** The shape a lens this large takes at this speed: a larger one gives way more, and slower. */
  #aim(w: number, h: number): void {
    const t = clamp((Math.min(w, h) - 37) / 33)
    const room = lerp(10, 100, t)
    const low = lerp(0.9, 0.75, t)
    const high = lerp(1.1, 1.15, t)
    const push = Math.abs(this.#change) < 0.001 ? 0 : this.#change / (2000 + 500 * t)
    const widest = Math.min(high, 1 + room / w)
    const thinnest = Math.max(low, 1 - room / h)
    const sx = soft(1 + push * (widest - 1), Math.max(low, 1 - room / w), widest)
    const sy = soft(1 + push * (thinnest - 1), thinnest, Math.min(high, 1 + room / h))
    this.#to = { w: sx, h: sy, x: (((1 - sx) * w) / 2) * (this.#speed < -0.001 ? -1 : 1) }
    this.#by = { response: 0.444 + 0.056 * t, damping: 0.56 + 0.34 * t }
  }
}
