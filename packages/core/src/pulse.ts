/*!
 * The pulse of GlassLayer of Liquid Glass UI (github.com/bilalgursen/liquid-glass, ce60ac1). MIT
 * License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

import type { Pressable } from './interaction.ts'
import type { Spring } from './motion.ts'

/**
 * A pulse (GlassLayer's PULSE, PULSE_KICK and PULSE_BEND): how long the glass stays swollen
 * (seconds) unless told otherwise; the push a hovered glass is given instead (per second); and how
 * the content stretches with it (`--glass-bend`: `amount` of what the pulse adds to the swell),
 * coming in and fading at `in` and `out`, evening out at `even` while the glass is held swollen and
 * following it back at `back` (per second).
 */
export const PULSE = {
  hold: 0.16,
  kick: { x: 24, y: 20 },
  bend: { amount: 0.5, in: 30, out: 5, even: 4, back: 12 },
}

/** A press nobody holds: the flash of a pulse (see `Motion.flashAt`). */
export const NOBODY = -2

const clamp = (v: number): number => Math.max(0, Math.min(1, v))

/**
 * The state of one pulse: the glass answers once, as if hovered and pressed for a moment, and lets
 * go. It adds to what a hover and a press do (motion.ts), and bends the content with the glass.
 */
export class Pulse {
  /** Seconds of its swell left. */
  settle = 0
  /** How much the content bends with it (0 to 1). */
  bend = 0
  /** The swell the glass is settling at (0 to 1, eased): the content bends by what is beyond it. */
  #from = 0

  /** Starts it: seconds to hold. Hovered, the hover swell is at rest already, so its springs are pushed and it wobbles. */
  start(hold: number, hovered: boolean, growX: Spring, growY: Spring): void {
    if (hovered) {
      growX.v += PULSE.kick.x
      growY.v += PULSE.kick.y
    }
    this.settle = Math.max(0, hold)
  }

  /** A frame: whether the pulse is on, now that `dt` seconds of it have gone. Motion that is `still` is at rest. */
  tick(dt: number, still: boolean, hovered: boolean): boolean {
    if (still) this.rest(hovered)
    const on = this.settle > 0
    this.settle = Math.max(0, this.settle - dt)
    return on
  }

  /** The bend follows the glass while the pulse lasts, and lets go as it settles. `hov`: the glass is swollen by a hover (1) or not (0). True while it moves. */
  follow(dt: number, on: boolean, hov: number): boolean {
    this.bend = clamp(this.bend + ((on ? 1 : 0) - this.bend) * Math.min(1, dt * (on ? PULSE.bend.in : PULSE.bend.out)))
    if (!on && this.bend < 0.004) this.bend = 0
    this.#from = clamp(
      this.#from + (hov - this.#from) * Math.min(1, dt * (hov > this.#from ? PULSE.bend.even : PULSE.bend.back)),
    )
    return on || this.bend > 0
  }

  /** Reduced motion, or no motion at all: nothing is left of it. */
  rest(hovered: boolean): void {
    this.settle = this.bend = 0
    this.#from = hovered ? 1 : 0
  }

  /**
   * How the content stretches (CSS `--glass-bend`, for `scale: var(--glass-bend, 1)`): along each
   * axis, by what the pulse adds to the glass's swell that way, from its width and height and
   * the hover grow of each (`growX`, `growY`: motion.ts). '' when there is none.
   */
  bendOf(width: number, height: number, growX: number, growY: number, hoverGrow: number): string {
    if (this.bend === 0) return ''
    const by = this.bend * PULSE.bend.amount * 2 * hoverGrow
    const x = 1 + (by * (growX - this.#from) * height) / Math.max(width, 1)
    return `${x.toFixed(4)} ${(1 + by * (growY - this.#from)).toFixed(4)}`
  }
}

/**
 * The glass answers once (see `Glass.pulse`): swollen as if hovered and pressed for `hold` seconds, and
 * lit as by a press at its centre, the rule of the engine for a button that swells by itself. False
 * where it cannot: no interactive glass, a surface, or a disabled element.
 */
export function pulseGlass(glass: Pressable | null, hold: number): boolean {
  if (glass === null || glass.surface === true || glass.element.matches(':disabled')) return false
  const { motion } = glass
  motion.pulse.start(hold, motion.hovered, motion.growX, motion.growY)
  lightMiddle(glass)
  glass.wake()
  return true
}

/** The flash of a press at the glass's centre, with nobody pressing; `left`: only that much of one, spread and going out. */
export function lightMiddle({ motion, element }: Pressable, left?: number): void {
  const box = { halfWidth: 0, halfHeight: 0, width: element.offsetWidth, height: element.offsetHeight }
  motion.flashAt(0, 0, box, NOBODY)
  if (left === undefined) return
  const { flash } = motion
  flash.glow.x = flash.level = left
  flash.spread.x = 1
  flash.hold = 0
}
