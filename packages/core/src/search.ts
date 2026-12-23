/*!
 * The numbers below are Liquid Glass UI's GlassSearch's (glass-search.tsx and its engine, github.com/bilalgursen/liquid-glass,
 * ce60ac1). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/**
 * GlassSearch's own measures and motion, as plain data and arithmetic (no DOM): the glass it is
 * drawn with, how its droplets are laid out and how its height rides a spring as it grows into its
 * results and shuts over them. The markup is the framework binding's; the glass (field.ts) steps
 * the height on its own frame, so the field's size and its glass are of the same frame.
 */

import type { GlassOptics } from './card.ts'
import { stepSpring, type Spring } from './motion.ts'

/** The field is 48 px tall and so are its droplets; at most four come out. */
export const SEARCH_HEIGHT = 48
export const SEARCH_DROPLETS = 4

export const SEARCH = {
  /** The gap between droplets, and between the field and the first one (px). */
  gap: 8,
  /** The field keeps at least this much of itself (px) when its droplets are out: fewer come out of a narrow one. */
  bodyMin: 120,
  /**
   * The field growing into its results, and shutting over them: its height rides a spring with
   * some weight. More `mass` makes it slower to start and to stop; more `stiffness` pulls it there
   * harder; more `damping` calms it. Shutting is the softer of the two, so an emptied field never snaps.
   */
  opening: { mass: 7, stiffness: 586, damping: 132 },
  closing: { mass: 4, stiffness: 307, damping: 132 },
  /** Typed in while its droplets are out, the field takes them back in first: it opens this much later (ms). */
  meltMs: 91,
  /** The text's own room follows the field's end: over this long as the droplets come out (ms), and this long as they go back in. */
  rowMs: 500,
  rowBackMs: 248,
  /**
   * A droplet's icon rides with its droplet and comes in as it lands: it begins to show once the droplet is
   * `iconFrom` of the way out (0 to 1) and is all there at `iconTo`; it grows from `iconScale` of its size and
   * clears out of `iconBlur` px of blur.
   */
  iconFrom: 0.7,
  iconTo: 0.99,
  iconScale: 0.4,
  iconBlur: 7,
  /** A placeholder too long for the field flows through it at this speed (px a second), its two copies this far apart (px). */
  flowSpeed: 44,
  flowGap: 40,
  /** With `arrive`: the field comes in over this long (ms), from this much larger (x). */
  arriveMs: 149,
  arriveScale: 1.1,
}

/** What a search field tells a screen reader of its results, where its owner has no words of its own. */
export function searchStatus(results: number): string {
  if (results === 0) return 'No results'
  return results === 1 ? '1 result' : `${results} results`
}

/** The quick tempo: a list that opens within 2% of its results by 250 ms and shut by 200, critically damped. */
export const SEARCH_QUICK = {
  opening: { mass: 1, stiffness: 545, damping: 47 },
  closing: { mass: 1, stiffness: 841, damping: 58 },
  rowMs: 250,
  rowBackMs: 200,
}

/**
 * The field's own glass, under yours: button glass with a frosted face that takes a quarter of the
 * kit's light, a hairline of dark on its very edge, vivid colour through it, and a soft deep shadow
 * that begins at the field's edge.
 */
export const SEARCH_OPTICS: GlassOptics = {
  outlineColor: '#000000',
  outlineAlpha: 0.13,
  outlineWidth: 0.85,
  inner: 0.25,
  reflection: 0.25,
  caustic: 0.25,
  rim: 0.75,
  mirror: 0.25,
  saturation: 2,
  shadow: 1.74,
  shadowSoftness: 4.17,
  shadowOffset: 1.82,
  shadowFlush: true,
}

/** How many droplets leave a field `width` px wide room to type in (fewer than two are none: the chips still name every layer). */
export function dropletsFit(width: number, layers: number): number {
  const fit = Math.min(SEARCH_DROPLETS, Math.floor((width - SEARCH.bodyMin) / (SEARCH_HEIGHT + SEARCH.gap)), layers)
  return layers > 1 && fit > 1 ? fit : 0
}

/** The field's height on its spring, between its rest height and the height of its results. */
export class FieldHeight {
  readonly #rest: number
  readonly #spring: Spring
  #goal: number

  constructor(rest: number) {
    this.#rest = rest
    this.#spring = { x: rest, v: 0 }
    this.#goal = rest
  }

  /** Where the field is: a swing past the shut field is held just short of it, so it never thins to a line. */
  get height(): number {
    return Math.max(this.#rest * 0.85, this.#spring.x)
  }

  /**
   * Takes a frame of `dt` seconds towards `goal`. Open and at rest, a new height (typing changes the number of
   * results) is taken at once: a key is pressed many times, and the field would glide under every one.
   * Reduced motion lands at once. True while it moves.
   */
  step(goal: number, dt: number, still: boolean, quick: boolean): boolean {
    const s = this.#spring
    const open = goal > this.#rest + 0.5
    const changed = goal !== this.#goal
    this.#goal = goal
    if (still || (changed && open && Math.abs(s.v) <= 0.5 && s.x > this.#rest + 0.5)) return this.#land(goal)
    const time = quick ? SEARCH_QUICK : SEARCH
    const { mass, stiffness, damping } = open ? time.opening : time.closing
    const m = Math.max(0.05, mass)
    const k = Math.max(1, stiffness)
    const spring = { omega: Math.sqrt(k / m), zeta: Math.max(0.05, damping) / (2 * Math.sqrt(k * m)) }
    return stepSpring(s, goal, spring, Math.min(dt, 1 / 30)) || this.#land(goal)
  }

  #land(goal: number): boolean {
    this.#spring.x = goal
    this.#spring.v = 0
    return false
  }
}
