/*!
 * Ported from Liquid Glass UI's Tab Bar (github.com/bilalgursen/liquid-glass, 4.0.3, 38ed8b9:
 * glass-tab-bar-motion.ts). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * glass-shader.ts. Its motion and its lens are moerat's Liquid Glass's (github.com/unzoid/liquid-glass,
 * MIT License); full notice in tab-bar-motion.ts.
 */

/** The numbers of a tab bar's motion, and its springs, which are given as periods. */

import { stepSpring, type Spring } from './motion.ts'

/** A spring as its period (seconds) and its damping (1: no bounce). */
export type Period = { response: number; damping: number }

export const spring = (x = 0): Spring => ({ x, v: 0 })

/** Advances a spring; `unit`: how many px one of its own units is on screen. Within a hundredth of a px of its target, and nearly still, it rests. */
export function stepPeriod(s: Spring, target: number, { response, damping }: Period, dt: number, unit = 1): boolean {
  const moving = stepSpring(s, target, { omega: (2 * Math.PI) / response, zeta: damping }, dt)
  if (!moving || Math.abs(s.x - target) * unit >= 0.01 || Math.abs(s.v) * unit >= 0.2) return moving
  s.x = target
  s.v = 0
  return false
}

export const TAB_BAR = {
  /** The selection landing on a tab, following a drag, and taking the width of its tab. */
  settle: { response: 0.4, damping: 0.85 },
  follow: { response: 0.2, damping: 0.85 },
  size: { response: 0.25, damping: 1 },
  /** Lifted, the lens is this much wider and taller than the resting pill (px), and magnifies by this much. */
  lift: 16,
  magnify: 0.16,
  /** Rising, and going down again; the glass clears and fades with `rise` and `fade`. */
  rise: { response: 0.25, damping: 1 },
  fade: { response: 0.4, damping: 1 },
  /** Up for this long (seconds) at the least, however short the press. */
  hang: 0.22,
  /** Let go, the lens stays up until it is this near its tab (px). */
  near: 8,
  /** The furthest a pull takes the bar (px), whichever way. */
  pull: 32,
} as const

export type Point = { x: number; y: number }
/** A tab's resting pill along the bar (px from the bar's left): its centre and width. `off`: it cannot be chosen. */
export type TabSlot = { x: number; w: number; off?: boolean | undefined }
export type TabBarSize = { w: number; h: number; slots: readonly TabSlot[] }
