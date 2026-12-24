/*!
 * Ported from Liquid Glass UI's GlassSlideToConfirm and engine (github.com/bilalgursen/liquid-glass,
 * ce60ac1). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/**
 * The light of a thumb that has ended in success: lit once by itself and briefly, as the engine lights
 * a glass with `light(view, { on: disc, press: true, brief: true })`: it peaks at once, holds barely,
 * fades fast, and spills past the thumb's edge (the halo). It is the engine's flash (GLOW_SMALL,
 * GLOW_BRIEF) of a glass the size of the thumb, kept here with the thumb: no other glass in core is lit
 * past its edge. A press lights a glass with droplets from its own flash (motion.ts), without a halo.
 */

import { clamp, stepSpring, type Spring } from './motion.ts'

const LIGHT = {
  amount: 3.55,
  stack: 3,
  reach: 0.7,
  spread: 0.7,
  hold: 0.05,
  riseSpeed: 90,
  fadeSpeed: 11,
  spreadSpeed: 10,
}

/** How much of the light spills past the thumb's edge (the engine's GLOW.halo). */
export const HALO = 0.35

export class SuccessLight {
  readonly #glow: Spring = { x: 0, v: 0 }
  readonly #spread: Spring = { x: 0, v: 0 }
  #hold = 0
  #level = 0

  /** Lights the thumb once more (lights that land before the last has faded add up). */
  light(): void {
    if (this.#glow.x < 0.08) this.#spread.x = this.#spread.v = 0
    this.#level = Math.min(Math.max(this.#glow.x, 0) + 1, LIGHT.stack)
    this.#hold = LIGHT.hold
  }

  /** Whether it is lit at all. */
  get lit(): boolean {
    return this.#glow.x > 0.004
  }

  /** Advances the light by `dt` seconds. True while it changes. */
  step(dt: number, still: boolean): boolean {
    if (still) {
      const changed = this.#glow.x !== 0
      this.#glow.x = this.#glow.v = this.#spread.x = this.#spread.v = this.#hold = 0
      return changed
    }
    const lit = this.#hold > 0
    this.#hold = Math.max(0, this.#hold - dt)
    const rise = stepSpring(
      this.#glow,
      lit ? this.#level : 0,
      { omega: lit ? LIGHT.riseSpeed : LIGHT.fadeSpeed, zeta: 1 },
      dt,
    )
    const wide = stepSpring(this.#spread, lit || this.lit ? 1 : 0, { omega: LIGHT.spreadSpeed, zeta: 1 }, dt)
    return lit || rise || (wide && this.lit)
  }

  /** The light as the shader takes it (uGlow, from the thumb's centre, in CSS px): null while it is out. */
  glow(d: number): readonly [number, number, number, number] | null {
    if (!this.lit) return null
    return [0, 0, d * (LIGHT.reach + LIGHT.spread * clamp(this.#spread.x)), Math.max(0, this.#glow.x) * LIGHT.amount]
  }
}
