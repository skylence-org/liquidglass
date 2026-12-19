/*!
 * The motion below is Liquid Glass UI's GlassAccordion's (github.com/bilalgursen/liquid-glass, ce60ac1:
 * glass-accordion.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * glass-shader.ts.
 */

/**
 * What the accordion moves with, on the engine's frame, as pure numbers (accordion.ts writes them
 * to the DOM). Pills grow into cards on a cubic-bezier tween, width and height together; tiles part
 * on a spring, height, space around the open tile and corners alike.
 */

/** A pill becomes a card over 450 ms on cubic-bezier(0.645, 0.045, 0.355, 1) (Chánh Đại's Apple Accordion, MIT). */
export const MORPH = { seconds: 0.45, closeSeconds: 0.45, ease: [0.645, 0.045, 0.355, 1] as const }
/** The quick tempo: Emil Kowalski's budget, a card grows in 300 ms and shrinks in 250. */
export const MORPH_QUICK = { seconds: 0.3, closeSeconds: 0.25 }

/**
 * The tiles' spring, measured by Liquid Glass UI on Skiper UI's "Bouncy accordion" from a 16 ms recording
 * of its DOM: stiffness 300, damping 20, mass 1 (zeta 0.58): 11% past the size about 240 ms in, settled by
 * 650 ms. Without the bounce the damping is critical (2 sqrt 300, about 35).
 */
export const SPRING = { stiffness: 300, bounce: 20, flat: 35 }
/** The quick tempo's: stiffness 545 and damping 35 go about 3% past and are within 2% by 250 ms; critical, 47. */
export const SPRING_QUICK = { stiffness: 545, bounce: 35, flat: 47 }
/** How far the open tile steps away from its neighbours, and how round a tile's free corners are (px). */
export const GAP = 10
export const CORNER = 18

export type Time = { seconds: number; closeSeconds: number }

/** One coordinate of a cubic bezier through (0, 0) and (1, 1), at curve parameter `t`. */
const at = (a: number, b: number, t: number): number => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3
const slope = (a: number, b: number, t: number): number =>
  3 * a * (1 - t) ** 2 + 6 * (b - a) * t * (1 - t) + 3 * (1 - b) * t * t

/** A CSS `cubic-bezier(x1, y1, x2, y2)`: how far along (0 to 1) it is at a share of its time (0 to 1). */
export function bezier(x1: number, y1: number, x2: number, y2: number): (x: number) => number {
  return (x) => {
    if (x <= 0) return 0
    if (x >= 1) return 1
    let t = x
    for (let i = 0; i < 8; i++) {
      const d = slope(x1, x2, t)
      if (Math.abs(d) < 1e-6) break
      t = Math.min(1, Math.max(0, t - (at(x1, x2, t) - x) / d))
    }
    return at(y1, y2, t)
  }
}

export const EASE: (x: number) => number = bezier(...MORPH.ease)

/** One side of a pill on its way from one size to another: where it is (`x`), `t` seconds into `d`. `k`: how much shorter than the whole this way is. */
export type Tween = { from: number; to: number; x: number; t: number; d: number; k: number }

export const tween = (): Tween => ({ from: 0, to: 0, x: 0, t: 0, d: 0, k: 1 })

/**
 * Heads a side for a new size, from where it is. Turned back before it arrived, the way back takes as
 * much less time as the way it had come was short of the whole: what a CSS transition does when it is
 * reversed, so a pill pressed again half way does not crawl back.
 */
export function head(side: Tween, from: number, to: number, time: Time): void {
  const back = side.t < side.d && Math.abs(to - side.from) < 0.5
  const come = side.d > 0 ? EASE(Math.min(1, side.t / side.d)) : 1
  side.k = back ? Math.min(1, Math.max(0, come * side.k + (1 - side.k))) : 1
  side.from = side.x = from
  side.to = to
  side.t = 0
  side.d = (to >= from ? time.seconds : time.closeSeconds) * side.k
}

/** `dt` seconds on. Returns whether the side still moves. */
export function walk(side: Tween, dt: number): boolean {
  side.t += dt
  if (side.t >= side.d) {
    side.x = side.to
    return false
  }
  side.x = side.from + (side.to - side.from) * EASE(side.t / side.d)
  return true
}

export type Spring = { x: number; v: number; to: number }

export const spring = (x: number): Spring => ({ x, v: 0, to: x })

/**
 * One step of a spring on a mass of 1, in slices of a quarter of a millisecond at most (coarser ones
 * lose some of the bounce). Returns whether it still moves.
 */
export function step(s: Spring, stiffness: number, damping: number, dt: number): boolean {
  if (s.x === s.to && s.v === 0) return false
  const slices = Math.max(1, Math.ceil(dt / 0.00025))
  const h = dt / slices
  for (let i = 0; i < slices; i++) {
    s.v += (-stiffness * (s.x - s.to) - damping * s.v) * h
    s.x += s.v * h
  }
  if (Math.abs(s.x - s.to) < 0.05 && Math.abs(s.v) < 0.5) {
    s.x = s.to
    s.v = 0
    return false
  }
  return true
}

/** Where a tile rests, for which tiles are open: the space around it and how round each end is. */
export function restOf(
  open: readonly boolean[],
  i: number,
): { marginTop: number; marginBottom: number; top: number; bottom: number } {
  const above = i > 0 && open[i - 1] === true
  const below = i < open.length - 1 && open[i + 1] === true
  const here = open[i] === true
  return {
    marginTop: here ? GAP : i === 0 || above ? 0 : -1,
    marginBottom: here ? GAP : 0,
    top: here || i === 0 || above ? CORNER : 0,
    bottom: here || i === open.length - 1 || below ? CORNER : 0,
  }
}
