/**
 * The part of a lens's canvas that is drawn (webgl.ts). Liquid Glass UI's engine draws the whole of it on every frame: the
 * tab list and the room around it, close to a million device px on a phone, of which the lens and its shadow are a third
 * and the rest is empty. Ours draws the box the lens paints in, into a canvas no larger than that box gets, which goes
 * along with the lens. The shader is told of the whole canvas all the same (look.ts, `part`), so each pixel is theirs.
 */

import type { LensGlass, LensPart, PartBox } from './lens-look.ts'

/** A shadow fainter than this rounds to no alpha at all in 8 bits: 1 - (1 - 2 x)^(1 / 2.2) is under 0.5 / 255. */
const FAINT = 0.002
/** The canvas grows by at least this much, in device px: a lens that swells does not give it a new buffer on every frame. */
const STEP = 16

/** The edges of what is drawn, on the canvas: the lower one at an even pixel. */
const lowest = (at: number, size: number): number => Math.min(size, 2 * Math.floor(Math.max(0, at) / 2))
const highest = (at: number, size: number): number => Math.max(0, Math.min(size, Math.ceil(at)))

/**
 * The fewest device px that are whole CSS px too (3 on a screen of 3 to a CSS px, 21 at 2.625), where the canvas's sides
 * lie: at a fraction of a CSS px the browser may show its pixels a fraction beside the screen's. 1 where there are none.
 */
function wholeOf(dpr: number): number {
  for (let css = 1; css <= 8; css++) if (Number.isInteger(css * dpr)) return css * dpr
  return 1
}

/** One side of the canvas, no longer than `most`: it holds `from` to `to`, starts on a whole CSS px, and is `room` long at least. */
function sideOf(from: number, to: number, room: number, most: number, whole: number): { at: number; size: number } {
  const at = Math.floor(from / whole) * whole
  const step = Math.ceil(STEP / whole) * whole
  const size = Math.min(most, Math.ceil(Math.max(room, to - at) / step) * step)
  return { at: Math.min(at, most - size), size }
}

/**
 * What the shader paints of a lens on a canvas of `width` × `height` device px: its rim, softened over a pixel or so, and
 * its shadow, which ends where the shader's two (near and far) do. The corner is at even pixels, as the shader's
 * derivatives are taken over two by two of them: moved by one, the rim would be softened a little differently.
 */
export function drawnOf(lens: LensGlass, width: number, height: number): PartBox {
  const lit = lens.shadow * lens.strength >= FAINT
  const soft = lit ? lens.shadowSoftness * lens.unit : 0
  const offset = lit ? lens.shadowOffset * lens.unit : 0
  const rim = 2 / lens.dpr
  const side = lens.hx + Math.max(rim, soft * 1.5)
  const above = lens.hy + Math.max(rim, soft - offset, soft * 1.5 - offset * 1.6)
  const below = lens.hy + Math.max(rim, soft * 1.5 + offset * 1.6)
  const x = lowest((lens.cx - side) * lens.dpr, width)
  const y = lowest(height - (lens.cy + below) * lens.dpr, height)
  return {
    x,
    y,
    width: Math.max(1, highest((lens.cx + side) * lens.dpr, width) - x),
    height: Math.max(1, highest(height - (lens.cy - above) * lens.dpr, height) - y),
  }
}

/**
 * The part of a frame, on a whole canvas of `width` × `height` device px. `room` is the canvas's size so far, which only
 * grows (0: the lens has just come out): from the start it has room for `swollen`, the lens as large as it gets.
 */
export function partOf(
  lens: LensGlass,
  swollen: LensGlass,
  { width, height }: { width: number; height: number },
  room: { width: number; height: number },
): LensPart {
  const whole = wholeOf(lens.dpr)
  const drawn = drawnOf(lens, width, height)
  if (room.width === 0) ({ width: room.width, height: room.height } = drawnOf(swollen, width, height))
  const x = sideOf(drawn.x, drawn.x + drawn.width, room.width, width, whole)
  // (From the top, where the page counts from.)
  const y = sideOf(height - drawn.y - drawn.height, height - drawn.y, room.height, height, whole)
  room.width = x.size
  room.height = y.size
  return { drawn, canvas: { x: x.at, y: height - y.at - y.size, width: x.size, height: y.size } }
}
