/*!
 * Ported from Liquid Glass UI's engine (github.com/bilalgursen/liquid-glass, ce60ac1: GLOW,
 * GLOW_BRIEF and the flash of `light(view, { brief: true })`). MIT License, Copyright (c) 2026
 * Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/**
 * The soft light a lens takes as it lands on a tab by itself: a wide light of a choice at the lens's
 * centre, which peaks at once, holds barely and fades fast (the engine's GLOW_BRIEF over GLOW's
 * `select` values). Nothing presses; the lens is lit as if something had.
 */

import { clamp, stepSpring, type Spring } from './motion.ts'

const LIGHT = {
  amount: 3.55,
  stack: 3,
  select: 0.45,
  selectReach: 1.6,
  selectSpread: 1.2,
  hold: 0.05,
  riseSpeed: 90,
  fadeSpeed: 11,
  spreadSpeed: 10,
}

export class Landing {
  readonly #glow: Spring = { x: 0, v: 0 }
  readonly #spread: Spring = { x: 0, v: 0 }
  #hold = 0
  #level = 0
  #height = 0

  /** Whether any of the light is left. */
  get lit(): boolean {
    return this.#glow.x > 0.004
  }

  /** The lens has landed: its light comes on, measured on a list `height` px tall. Lights that land before the last has faded add up. */
  land(height: number): void {
    if (this.#glow.x < 0.08) this.#spread.x = this.#spread.v = 0
    this.#height = height
    this.#level = Math.min(Math.max(this.#glow.x, 0) + LIGHT.select, LIGHT.stack)
    this.#hold = LIGHT.hold
  }

  /** Advances the light by `dt` seconds; true while it still changes. Under reduced motion it is not there. */
  step(dt: number, still: boolean): boolean {
    if (still) {
      const changed = this.#glow.x !== 0
      this.#glow.x = this.#glow.v = this.#spread.x = this.#spread.v = this.#hold = 0
      return changed
    }
    const lit = this.#hold > 0
    this.#hold = Math.max(0, this.#hold - dt)
    const a = stepSpring(
      this.#glow,
      lit ? this.#level : 0,
      { omega: lit ? LIGHT.riseSpeed : LIGHT.fadeSpeed, zeta: 1 },
      dt,
    )
    const b = stepSpring(this.#spread, lit || this.lit ? 1 : 0, { omega: LIGHT.spreadSpeed, zeta: 1 }, dt)
    return lit || a || (b && this.lit)
  }

  /** The flash as the shader takes it (uGlow, in CSS px but its amount): at the lens's centre; undefined while it is out. */
  glow(): [number, number, number, number] | undefined {
    if (!this.lit) return undefined
    const reach = LIGHT.selectReach + LIGHT.selectSpread * clamp(this.#spread.x)
    return [0, 0, this.#height * reach, Math.max(0, this.#glow.x) * LIGHT.amount]
  }
}
