/*!
 * How a menu's glass and its button's are drawn as one, after glass-popup.tsx of Liquid Glass UI
 * (github.com/bilalgursen/liquid-glass, 1517fee: measure, carry, and the two lenses of `opening: 'grow'`). MIT License,
 * Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/**
 * Which part of a growing popup's one shape each of the two canvases draws, and in what glass. Plain functions of a frame
 * (popup-growth.ts measures it): the button's canvas lies under its label and keeps to the button's box, the popup's lies
 * in the top layer and leaves that box out, until the label has gone. Everything is in the page's pixels.
 */

import type { CardLook } from './card-look.ts'
import type { Part, Seen } from './guest.ts'
import { toneOf, type LookInput } from './look.ts'
import type { Box, Grown, Rounded } from './popup-grow.ts'
import { glassBetween, mixRgb, writeGrown } from './popup-look.ts'
import { aimOf, type Cursor, type Pose } from './pose.ts'

/** Room round the button's canvas, and round the popup's, with more below it. In px. */
const BUTTON_ROOM = 16
const ROOM = 28
const ROOM_BELOW = 56

/** What the shape hangs on, measured on this frame: the button's glass, the popup's, and the page's pixels. */
export type Frame = {
  button: Seen
  body: Body
  popup: Box
  shape: Grown
  at: number
  /** How far the glass is the popup's card (`end`), and whether the popup's canvas draws all of it. */
  card: number
  end: CardLook | undefined
  /** The height the glass is shaded for: the button's, for as long as the popup is out. */
  height: number
  whole: boolean
}
/** What the look of a frame needs of it. */
type Drawn = Pick<Frame, 'button' | 'shape' | 'at' | 'card' | 'end' | 'height' | 'whole'>
/** The button's body as it is on screen: swollen, and stretched by a pull. */
export type Body = Rounded & { undo: readonly [number, number] }

export const boxOf = ({ look, left, top }: Seen): Box => ({ left, top, width: look.width, height: look.height })

export function bodyOf({ look, left, top, swell }: Seen): Body {
  const [sx, sy] = look.pose?.stretch ?? [1, 1]
  const [hx, hy] = look.pose?.half ?? [look.width / 2, look.height / 2]
  const undo = [swell * sx, swell * sy] as const
  const r = Math.min(look.radius * swell, hx * undo[0], hy * undo[1])
  return { cx: left + look.width / 2, cy: top + look.height / 2, hx: hx * undo[0], hy: hy * undo[1], r, undo }
}

/** The button's canvas: its side of the shape, under its label; nothing once the popup's draws it whole. `drawn`: the popup's has drawn. */
export function buttonPart(own: Seen, frame: Frame, cursor: Cursor, drawn: boolean): Part | null {
  if (frame.whole) return null
  const { undo } = frame.body
  const canvas = buttonCanvas(own, undo)
  return { ...part(own, canvas, frame, cursor), undo, style: drawn ? clipToButton(own, canvas) : '' }
}

/** The canvas of a button that a pull may have stretched by `undo`, with room for its shadow. */
export function buttonCanvas(own: Seen, undo: Body['undo']): Box {
  const { width, height } = own.look
  const longX = Math.ceil((Math.max(0, undo[0] - 1) * width) / 2)
  const longY = Math.ceil((Math.max(0, undo[1] - 1) * height) / 2)
  const left = Math.floor(own.left - BUTTON_ROOM - longX)
  const top = Math.floor(own.top - BUTTON_ROOM - longY)
  return {
    left,
    top,
    width: Math.ceil(width + 2 * (BUTTON_ROOM + longX)) + 1,
    height: Math.ceil(height * 1.8 + 2 * (BUTTON_ROOM + longY)) + 1,
  }
}

/** The style that keeps the button's canvas to its box. */
export function clipToButton(own: Seen, { left, top, width, height }: Box): string {
  const seam = seamOf(own)
  const cut = [seam.top - top, left + width - seam.right, top + height - seam.bottom, seam.left - left]
  return `;clip-path:inset(${cut.map((v) => `${v}px`).join(' ')})`
}

/** The popup's canvas: all of the shape but what lies in the button's box until the label has gone, then all of it. */
export function popupPart(own: Seen, frame: Frame, cursor: Cursor): Part {
  const canvas = popupCanvas(frame.button, own)
  const all = part(own, canvas, frame, cursor)
  return frame.whole ? all : { ...all, style: holeOf(frame.button, canvas) }
}

/** The popup's canvas while it is on its way: round it and its button. */
export function popupCanvas(from: Seen, own: Seen): Box {
  const popup = boxOf(own)
  const button = boxOf(from)
  const left = Math.floor(Math.min(button.left, popup.left) - ROOM)
  const top = Math.floor(Math.min(button.top, popup.top) - ROOM)
  const right = Math.max(button.left + button.width, popup.left + popup.width) + ROOM
  const bottom = Math.max(button.top + button.height, popup.top + popup.height) + ROOM_BELOW
  return { left, top, width: Math.ceil(right - left), height: Math.ceil(bottom - top) }
}

/** The style that leaves the button's box out of the popup's canvas. */
export function holeOf(button: Seen, { left, top, width, height }: Box): string {
  const seam = seamOf(button)
  const hole = `M${seam.left - left} ${seam.top - top}H${seam.right - left}V${seam.bottom - top}H${seam.left - left}Z`
  return `;clip-path:path(evenodd,"M0 0H${width}V${height}H0Z ${hole}")`
}

/** Where the two canvases meet: the button's box on whole device pixels. Nothing is drawn twice, or a shadow would show as a square. */
function seamOf(button: Seen): { left: number; top: number; right: number; bottom: number } {
  const { dpr } = button.look
  const snap = (v: number): number => Math.round(v * dpr) / dpr
  const { left, top, width, height } = boxOf(button)
  return { left: snap(left), top: snap(top), right: snap(left + width), bottom: snap(top + height) }
}

/** The popup open and still: the shape is its box, in the glass it came in. */
export function restPart(own: Seen, height: number, cursor: Cursor): Part {
  const { left, top, width, height: tall } = boxOf(own)
  const canvas = { left: left - ROOM, top: top - ROOM, width: width + 2 * ROOM, height: tall + ROOM + ROOM_BELOW }
  const shape = {
    cx: left + width / 2,
    cy: top + tall / 2,
    hx: width / 2,
    hy: tall / 2,
    r: own.look.radius,
    alongY: true,
    dir: 1,
  }
  return part(own, canvas, { button: own, shape, at: 1, card: 1, end: own.look.card, height, whole: true }, cursor)
}

/** The room `canvas` leaves round the glass `own`. */
export function roomIn({ look, left, top }: Seen, canvas: Box): Pose['room'] {
  return {
    x: left - canvas.left,
    top: top - canvas.top,
    right: canvas.left + canvas.width - left - look.width,
    bottom: canvas.top + canvas.height - top - look.height,
  }
}

/** The look of the shape as the glass `own` draws it on `canvas` (both in the page's pixels). */
export function part(own: Seen, canvas: Box, frame: Drawn, cursor: Cursor): Part {
  const { button, shape, at, card, end, whole } = frame
  const { width, height } = own.look
  const x = shape.cx - (own.left + width / 2)
  const y = shape.cy - (own.top + height / 2)
  const pose: Pose = {
    half: [shape.hx, shape.hy],
    press: whole ? 0 : (button.look.pose?.press ?? 0),
    room: roomIn(own, canvas),
    ...lightsOf(own, frame, cursor),
  }
  const look: LookInput = {
    ...own.look,
    ...(end === undefined ? {} : glassOf(own, button, end, card)),
    surface: button.look.surface,
    shadow: button.look.shadow,
    radius: 999,
    corners: undefined,
    pose,
    grown: {
      height: frame.height,
      x,
      y,
      radius: shape.r,
      at,
      light: 1 - card,
      mirrors: !whole && button.look.tinted === undefined,
      write: writeGrown,
    },
  }
  return { look, left: own.left, top: own.top }
}

/** The light of a press, seen from the shape: the button's while both draw it, then the popup's own; and the rim's lean to the mouse. */
function lightsOf(
  own: Seen,
  { button, shape, card, whole }: Drawn,
  cursor: Cursor,
): Pick<Pose, 'glow' | 'light' | 'lightDir' | 'lightMix'> {
  const from = (seen: Seen): [number, number] => {
    const box = boxOf(seen)
    return [box.left + box.width / 2 - shape.cx, box.top + box.height / 2 - shape.cy]
  }
  const [bx, by] = from(button)
  const glow = button.look.pose?.glow
  const k = button.swell
  const lit = whole ? own : button
  const light = lit.look.pose?.light
  const [lx, ly] = from(lit)
  const { dir, mix } = aimOf(cursor.x - shape.cx, cursor.y - shape.cy, card < 0.5 ? cursor.mix : 0)
  return {
    glow: glow === undefined ? undefined : [glow[0] * k + bx, glow[1] * k + by, glow[2], glow[3]],
    light: light === undefined ? undefined : [light[0] + lx, light[1] + ly, light[2], light[3]],
    lightDir: dir,
    lightMix: mix,
  }
}

/** The glass on its way from the button's to the popup's card (`end`). A button in its own colour has no picture: its colour thins to the popup's. */
function glassOf(own: Seen, button: Seen, end: CardLook, card: number): Pick<LookInput, 'card' | 'tinted'> {
  const { tinted, surface, tint } = button.look
  const white = toneOf(surface) === 'light' ? 1 : 0
  const clear = { color: [white, white, white] as const, tint: tint ?? 0.6 }
  const between = glassBetween(tinted === undefined ? clear : { color: tinted.color, tint: 1 }, end, card)
  if (own.look.tinted === undefined) return { card: between }
  const { border, color } = own.look.tinted
  const over = mixRgb(surface, color, between.tint)
  return { card: between, tinted: { color: over, border: border === null ? null : mixRgb(border, over, card) } }
}
