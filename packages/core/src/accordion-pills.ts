/*!
 * The motion below is Liquid Glass UI's GlassAccordion's (github.com/bilalgursen/liquid-glass, ce60ac1:
 * glass-accordion.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * glass-shader.ts.
 */

/**
 * The pills: each grows into its card, width and height together, on a cubic-bezier tween written
 * on the engine's frame, so the glass draws at the size the pill has on that same frame. At rest a
 * pill is as large as what it shows (glass.css), and gives its size back to CSS.
 */

import * as motion from './accordion-motion.ts'
import { has, part, px } from './accordion-parts.ts'

type Pill = { open: boolean; width: motion.Tween; height: motion.Tween; moving: boolean }

/** The items a pass opened and closed, for focus to follow. */
export type Changed = { opened: HTMLElement | null; closed: HTMLElement | null; moving: boolean }

export class Pills {
  readonly #pills = new WeakMap<HTMLElement, Pill>()

  /** Heads every pill that opened or closed for its new size. `jump`: go there at once. */
  aim(items: readonly HTMLElement[], jump: boolean, quick: boolean): Changed {
    const changed: Changed = { opened: null, closed: null, moving: false }
    for (const host of items) {
      const open = has(host, 'open')
      const pill = this.#pills.get(host)
      if (pill === undefined) {
        // A pill met for the first time is where it rests: nothing plays as the page loads.
        this.#pills.set(host, { open, width: motion.tween(), height: motion.tween(), moving: false })
      } else if (open !== pill.open) {
        pill.open = open
        if (open) changed.opened = host
        else changed.closed = host
        this.#head(host, pill, jump, quick)
        // Before the next paint: an opening pill starts from the size it has, not from its card's.
        this.#write(host, pill)
        changed.moving ||= pill.moving
      }
    }
    return changed
  }

  /** From what it showed to what it shows now: its label, or its content. */
  #head(host: HTMLElement, pill: Pill, jump: boolean, quick: boolean): void {
    const heading = part(host, 'heading')
    const card = part(host, 'panel')
    const leaving = pill.open ? heading : card
    const arriving = pill.open ? card : heading
    const caught = pill.moving
    pill.moving = arriving !== null && !jump
    if (arriving === null || jump) return
    // (A pill caught half way turns where it is.)
    const was = leaving ?? arriving
    const from = caught
      ? { width: pill.width.x, height: pill.height.x }
      : { width: was.offsetWidth, height: was.offsetHeight }
    const time = quick ? motion.MORPH_QUICK : motion.MORPH
    motion.head(pill.width, from.width, arriving.offsetWidth, time)
    motion.head(pill.height, from.height, arriving.offsetHeight, time)
  }

  #write(host: HTMLElement, pill: Pill): void {
    host.style.width = pill.moving ? px(pill.width.x) : ''
    host.style.height = pill.moving ? px(pill.height.x) : ''
  }

  /** `dt` seconds on. Returns whether any pill still moves. */
  step(items: readonly HTMLElement[], dt: number): boolean {
    let moving = false
    for (const host of items) {
      const pill = this.#pills.get(host)
      if (pill?.moving !== true) continue
      // (Both sides are stepped: `||` alone would leave the height where it is.)
      const wide = motion.walk(pill.width, dt)
      const tall = motion.walk(pill.height, dt)
      pill.moving = wide || tall
      this.#write(host, pill)
      moving ||= pill.moving
    }
    return moving
  }
}
