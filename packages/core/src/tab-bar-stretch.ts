/*!
 * Ported from Liquid Glass UI's Tab Bar (github.com/bilalgursen/liquid-glass, 4.0.3, 38ed8b9:
 * glass-tab-bar-motion.ts). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * glass-shader.ts. Its motion and its lens are moerat's Liquid Glass's (github.com/unzoid/liquid-glass,
 * MIT License); full notice in tab-bar-motion.ts.
 */

/** A tab bar under a press: it swells, and is pulled and stretched after a pointer that leaves it. */

import { clamp, lerp, type Spring } from './motion.ts'
import { spring, stepPeriod, TAB_BAR, type Period, type Point, type TabBarSize } from './tab-bar-spring.ts'

/** How far the bar has been pulled (px), and its scale each way. */
export type Stretched = { x: number; y: number; sx: number; sy: number }

/** The bar's swell and pull, by its size: longer bars swell less, taller ones are heavier. */
type Weight = { scale: number; threshold: number; hold: Period; release: Period }

function weigh(w: number, h: number): Weight {
  const long = Math.max(w, h)
  const small = long < 120
  const t = small ? 0 : clamp((Math.min(w, h) - 44) / 116)
  const s = small ? 0 : clamp((long - 44) / 116)
  return {
    scale: long > 0 ? 1 + (16 - 12 * t) / long : 1,
    threshold: small ? 2000 : lerp(6000, 24_000, t),
    hold: { response: 0.262 + 0.052 * s, damping: 0.625 },
    release: { response: 0.4 - 0.04 * s, damping: 0.375 + 0.225 * s },
  }
}

/** The bar under the press: how much it has swollen, how far it has been pulled, and how much longer than tall that makes it. */
export class Stretch {
  readonly #grow: Spring = spring(1)
  readonly #x: Spring = spring()
  readonly #y: Spring = spring()
  readonly #strain: Spring = spring()
  #to = { grow: 1, x: 0, y: 0, strain: 0 }
  #weight: Weight
  #size: TabBarSize

  constructor(size: TabBarSize) {
    this.#size = size
    this.#weight = weigh(size.w, size.h)
  }

  layout(size: TabBarSize): void {
    this.#size = size
    this.#weight = weigh(size.w, size.h)
  }

  /** A pointer that pressed at `from` is at `p` now. */
  pull(from: Point, p: Point): void {
    const { w, h } = this.#size
    const dx = this.#along(p.x, from.x, w)
    const dy = this.#along(p.y, from.y, h)
    this.#to = { grow: this.#weight.scale, x: dx * w, y: dy * h, strain: Math.abs(dx) - Math.abs(dy) }
  }

  /** The pointer let go: it springs back. */
  free(): void {
    this.#to = { grow: 1, x: 0, y: 0, strain: 0 }
  }

  /** How far a way along one side pulls, as a share of that side: within the bar only a quarter of it counts, past its edge all of it. */
  #along(now: number, start: number, length: number): number {
    const way = now - start
    const inside = clamp(now, 0, length) - clamp(start, 0, length)
    const far = (Math.abs(way) - 0.75 * Math.abs(inside)) / this.#weight.threshold
    return Math.sign(way) * Math.min(TAB_BAR.pull / Math.max(1, length), far)
  }

  step(dt: number, held: boolean): { bar: Stretched; moved: boolean } {
    const by = held ? this.#weight.hold : this.#weight.release
    const { w } = this.#size
    const moved = [
      stepPeriod(this.#grow, this.#to.grow, by, dt, w),
      stepPeriod(this.#x, this.#to.x, by, dt),
      stepPeriod(this.#y, this.#to.y, by, dt),
      stepPeriod(this.#strain, this.#to.strain, by, dt, w),
    ]
    const sx = Math.max(0.01, this.#grow.x + this.#strain.x)
    const sy = Math.max(0.01, this.#grow.x - this.#strain.x)
    return { bar: { x: this.#x.x * sx, y: this.#y.x * sy, sx, sy }, moved: moved.includes(true) }
  }
}
