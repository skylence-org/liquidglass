/*!
 * The light of GlassPopup (glass-popup.tsx: light, stepGlow, and `lit` in measure; GLOW in engine.ts) of Liquid Glass UI
 * (github.com/bilalgursen/liquid-glass, 1517fee). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * glass-shader.ts.
 */

/**
 * The flash of the press that opens a popup, once the popup is on its way: it leaves the button with the glass, moves to
 * the middle of the surface and widens until it covers it, and is gone soon after. And the wide, soft light round a choice
 * pressed in the list, which leaves with the list. Plain arithmetic; places are in the page's pixels.
 */

import type { Pose } from './pose.ts'
import { lerp, smooth, stepSpring, tuneOf, type Spring } from './motion.ts'

/** What lights the surface where it is pressed. */
const CHOICES =
  '[data-glass-select-option], [data-glass-menu-item], [data-glass-menu-checkbox-item], [data-glass-menu-radio-item], [data-glass-popover-close]'

const COVER = { reach: 0.9, until: 0.1, fade: 10 }
/** A choice's: this much of a press, its own reach and spread (× the button's height), gone once the list is `leave` of the way in. */
const CHOICE = { level: 0.45, reach: 1.6, spread: 1.2, leave: 0.5 }
/** How much of the light spills past the surface's edge. */
export const HALO = 0.35

/** A light on a frame: its middle, its reach and how strong it is. */
export type Lit = { x: number; y: number; r: number; amount: number }
type Surface = { cx: number; cy: number; hx: number; hy: number }

export class PopupLight {
  readonly #glow: Spring = { x: 0, v: 0 }
  readonly #spread: Spring = { x: 0, v: 0 }
  #x = 0
  #y = 0
  #level = 0
  #hold = 0
  #choice = false
  #small = 0
  /** The button's own flash, as strong as it was last seen: a new press on the button is a light of its own. */
  #own = Infinity
  /** How long a press holds and how far presses add up, where that is not as a button has it. */
  readonly #longer: { hold?: number; stack?: number }

  constructor(longer: { hold?: number; stack?: number } = {}) {
    this.#longer = longer
  }

  /** Takes the flash over from a button `height` px high (and `wide` times that wide) whose middle is at `x`, `y`. */
  take(glow: Pose['glow'], x: number, y: number, height: number, wide: number): void {
    this.#own = Infinity
    if (glow === undefined) return
    this.#small = 1 - smooth(2, 2.4, wide)
    const tune = tuneOf(this.#small)
    this.#x = x + glow[0]
    this.#y = y + glow[1]
    this.#glow.x = glow[3] / tune.amount
    this.#glow.v = 0
    this.#spread.x = Math.min(1, Math.max(0, (glow[2] / height - tune.reach) / tune.spread))
    this.#spread.v = 0
    this.#level = Math.max(1, this.#glow.x)
    this.#hold = 0
    this.#choice = false
  }

  /** A press in the popup: true where it lands on a choice, which is lit from there. */
  chosen(event: PointerEvent): boolean {
    const choice = event.target instanceof Element ? event.target.closest(CHOICES) : null
    if (event.button > 0 || choice === null || choice.matches(':disabled, [data-disabled], [aria-disabled="true"]'))
      return false
    this.#choose(event.clientX, event.clientY)
    return true
  }

  #choose(x: number, y: number): void {
    const tune = { ...tuneOf(this.#small), ...this.#longer }
    if (this.#glow.x < 0.08) Object.assign(this.#spread, { x: 0, v: 0 })
    this.#x = x
    this.#y = y
    this.#level = Math.min(Math.max(this.#glow.x, 0) + CHOICE.level, tune.stack)
    this.#hold = tune.hold
    this.#choice = true
  }

  /** A frame of `dt` seconds with the popup `at` of its way, going `open` or shut. True while it changes. */
  step(dt: number, open: boolean, at: number): boolean {
    const tune = tuneOf(this.#small)
    const opening = open && !this.#choice
    const on = opening ? at < COVER.until && this.#level > 0 : this.#hold > 0
    this.#hold = Math.max(0, this.#hold - dt)
    const fade = opening ? COVER.fade : tune.fadeSpeed
    const moving = stepSpring(this.#glow, on ? this.#level : 0, { omega: on ? tune.riseSpeed : fade, zeta: 1 }, dt)
    const seen = this.#glow.x > 0.004
    const spreading = stepSpring(this.#spread, on || seen ? 1 : 0, { omega: tune.spreadSpeed, zeta: 1 }, dt)
    return on || moving || (spreading && seen)
  }

  /** How bright it is, of one press; 0: out. */
  get left(): number {
    return this.#glow.x > 0.004 ? this.#glow.x : 0
  }

  out(): void {
    for (const s of [this.#glow, this.#spread]) Object.assign(s, { x: 0, v: 0 })
    this.#level = 0
  }

  /**
   * The light now, with `surface` on its way out of a button `height` px high; null: out. `home`: the middle of the button
   * that a choice's light goes into with the surface, else it goes out as that leaves.
   */
  seen(surface: Surface, at: number, height: number, home?: { cx: number; cy: number }): Lit | null {
    if (this.#glow.x <= 0.004) return null
    const tune = tuneOf(this.#small)
    const spread = Math.min(1, Math.max(0, this.#spread.x))
    const amount = this.#glow.x * tune.amount
    if (this.#choice) {
      const r = height * (CHOICE.reach + CHOICE.spread * spread)
      if (home !== undefined) {
        const back = 1 - smooth(0, 1, at)
        const [x, y] = [lerp(this.#x, home.cx, back), lerp(this.#y, home.cy, back)]
        return { x, y, r: lerp(r, Math.min(r, height), back), amount }
      }
      return { x: this.#x, y: this.#y, r, amount: amount * smooth(CHOICE.leave, 1, at) }
    }
    const reach = height * (tune.reach + tune.spread * spread)
    const wide = smooth(0, 1, at)
    return {
      x: lerp(this.#x, surface.cx, wide),
      y: lerp(this.#y, surface.cy, wide),
      r: lerp(reach, Math.max(reach, 2 * COVER.reach * Math.hypot(surface.hx, surface.hy)), wide),
      amount,
    }
  }

  /** Whether the button's own flash is a press of its own, later than the one this took over. */
  isNew(glow: Pose['glow']): boolean {
    const amount = glow?.[3] ?? 0
    if (amount > this.#own + 0.02) this.#own = -1
    else if (this.#own >= 0) this.#own = amount
    return this.#own < 0
  }
}
