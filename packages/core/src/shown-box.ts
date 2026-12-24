/**
 * Which pixels of its canvas a glass shows. A slide's thumb and a lens (of tabs, of a switch of two) move in a canvas the
 * size of their whole track: all but the glass and its shadow is empty there, and need be neither drawn nor copied. Other
 * glass fills its canvas but for a few px, and is drawn whole.
 */

import { drawnHalf, unitOf, type LookInput } from './look.ts'
import type { Box } from './mapping.ts'
import { slideShadow } from './slide-look.ts'

/** Past the edge that is worked out here, in device px: the edge's own softness (glass-shader.ts, `aa`). */
const SPARE = 3

/** Where a body shows, in CSS px of its canvas: its centre, its half size, and how soft and how far down its shadow is. */
type Body = { cx: number; cy: number; hx: number; hy: number; soft: number; offset: number }

/**
 * The body and all its shadow reaches (glass-shader.ts, `near` and `far`: out to the softness round the body moved down
 * by the offset, and half as soft again round one moved 1.6 times as far), in device px of a canvas `width` by `height`.
 */
export function boxOf({ cx, cy, hx, hy, soft, offset }: Body, dpr: number, width: number, height: number): Box {
  const side = hx + soft * 1.5
  const up = hy + Math.max(0, soft - offset, soft * 1.5 - offset * 1.6)
  const down = hy + soft * 1.5 + offset * 1.6
  const left = Math.max(0, Math.floor((cx - side) * dpr) - SPARE)
  const top = Math.max(0, Math.floor((cy - up) * dpr) - SPARE)
  const right = Math.min(width, Math.ceil((cx + side) * dpr) + SPARE)
  const bottom = Math.min(height, Math.ceil((cy + down) * dpr) + SPARE)
  return { x: left, y: top, width: Math.max(1, right - left), height: Math.max(1, bottom - top) }
}

/** What of a canvas `width` by `height` device px shows the glass of `look`, or null for all of it. */
export function shownOf(look: LookInput, width: number, height: number): Box | null {
  const { lens, slide, dpr } = look
  if (lens !== undefined) {
    const { cx, cy, hx, hy, unit } = lens
    const cast = lens.shadow * lens.strength > 0 ? unit : 0
    const shadow = { soft: lens.shadowSoftness * cast, offset: lens.shadowOffset * cast }
    return boxOf({ cx, cy, hx, hy, ...shadow }, dpr, width, height)
  }
  // (The light of a success spills over all of a slide's canvas.)
  if (slide === undefined || slide.halo > 0) return null
  const unit = unitOf(look)
  const [hx, hy] = drawnHalf(look.pose?.half ?? [look.width / 2, look.height / 2], look.pose?.stretch)
  const shadow = slideShadow(look.pose?.press ?? 0)
  const body = { cx: slide.cx, cy: slide.cy, hx, hy, soft: shadow.soft * unit, offset: shadow.offset * unit }
  return boxOf(body, dpr, width, height)
}
