/*!
 * Ported from Liquid Glass UI's GlassLens (github.com/bilalgursen/liquid-glass, ce60ac1:
 * glass-lens.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * glass-shader.ts.
 */

/** Which tab a dragged lens is over, and where it may go: plain geometry of the tabs' centres and sizes (CSS px from the tab list's corner). */

import { clamp } from './motion.ts'
import type { Box } from './tabs-lens.ts'

export type Spot = { x: number; y: number; w: number; h: number }

/** The tabs stand one above the other: they overlap along the x axis, and differ along y. */
export function isColumn(list: readonly Spot[]): boolean {
  if (list.length < 2) return false
  const left = Math.max(...list.map((o) => o.x - o.w / 2))
  const right = Math.min(...list.map((o) => o.x + o.w / 2))
  const ys = list.map((o) => o.y)
  return right > left && Math.max(...ys) - Math.min(...ys) > 0.5
}

/** The tab nearest to a point: along the axis of the list, with a tab off to the side of a wrapped list counting four times as far. */
export function nearest<T extends Spot>(list: readonly T[], x: number, y: number, vertical: boolean): T | null {
  const column = vertical && isColumn(list)
  let best: T | null = null
  let far = Number.POSITIVE_INFINITY
  for (const o of list) {
    const d = vertical
      ? Math.abs(o.y - y) + (column ? 0 : Math.max(0, Math.abs(o.x - x) - o.w / 2) * 4)
      : Math.abs(o.x - x) + Math.abs(o.y - y) * 4
    if (d < far) {
      far = d
      best = o
    }
  }
  return best
}

/** Where a lens dragged to (x, y) rests: on the tab `near`, free along the list's axis between its first and last tab. */
export function clampGoal(
  vertical: boolean,
  list: readonly Spot[],
  near: Spot,
  at: { x: number; y: number },
  r: number | null,
): Box {
  if (vertical) {
    const ys = list.map((o) => o.y)
    return { x: near.x, y: clamp(at.y, Math.min(...ys), Math.max(...ys)), w: near.w, h: near.h, r }
  }
  const xs = list.map((o) => o.x)
  return { x: clamp(at.x, Math.min(...xs), Math.max(...xs)), y: near.y, w: near.w, h: near.h, r }
}
