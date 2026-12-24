/*!
 * How a list's glass and its button's are drawn as one, after glass-popup.tsx of Liquid Glass UI
 * (github.com/bilalgursen/liquid-glass, 1517fee: measure and the two lenses of `opening: 'stretch'`). MIT License,
 * Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/**
 * Which part of a stretching popup each of the two canvases draws. While button and list hold on to each other they are one
 * shape, the list a second body melted into the button's, in the card's own glass: the button's canvas draws what lies in the
 * button's box, the popup's all the rest. Parted, each draws its own. Plain functions of a frame (popup-stretching.ts
 * measures it), in the page's pixels.
 */

import type { CardLook } from './card-look.ts'
import type { Part, Seen } from './guest.ts'
import type { BlobLook, LookInput } from './look.ts'
import type { Box, Rounded } from './popup-grow.ts'
import { HALO, type Lit } from './popup-light.ts'
import { writeBlob } from './popup-look.ts'
import { boxOf, buttonCanvas, clipToButton, holeOf, part, popupCanvas, roomIn, type Body } from './popup-parts.ts'
import type { Stretched } from './popup-stretch.ts'
import { aimOf, type Cursor, type Pose } from './pose.ts'

/** What it needs of the shape. */
export type Joined = Pick<Stretched, 'body' | 'list' | 'soft' | 'neck' | 'fade' | 'card' | 'out'>
export type Bridge = {
  button: Seen
  undo: Body['undo']
  shape: Joined
  at: number
  /** The popup's own glass. */
  end: CardLook | undefined
  height: number
  /** Each is drawn alone. */
  parted: boolean
  /** The light of the press on its way (null: out), and whether the button has a newer one of its own. */
  light: Lit | null
  pressed: boolean
  /** How far the button's own glass has given way to the popup's (default: not at all). */
  faded?: number
}

/** The button's canvas: what lies in its box while the two hold on, then the button alone. `drawn`: the popup's has drawn. */
export function bridgeButton(own: Seen, frame: Bridge, cursor: Cursor, drawn: boolean): Part {
  const canvas = buttonCanvas(own, frame.undo)
  const style = drawn && !frame.parted ? clipToButton(own, canvas) : ''
  return { ...melted(own, canvas, frame, cursor), undo: frame.undo, style }
}

/** The popup's canvas: all but the button's box while the two hold on, then the list alone. */
export function bridgePopup(own: Seen, frame: Bridge, cursor: Cursor): Part {
  const { button } = frame
  const canvas = popupCanvas(button, own)
  if (!frame.parted) return { ...melted(own, canvas, frame, cursor), style: holeOf(button, canvas) }
  return alone(own, canvas, frame, cursor)
}

/** The surface by itself on the popup's canvas, in the popup's glass. */
export function alone(own: Seen, canvas: Box, frame: Bridge, cursor: Cursor): Part {
  const { button, shape, at, end, height, light } = frame
  // (A button in its own colour goes on to the popup's, a little thinner.)
  const card = button.look.tinted === undefined ? 1 : shape.card
  const list = { ...shape.list, alongY: true, dir: 1 }
  const drawn = part(own, canvas, { button, shape: list, at, card, end, height, whole: true }, cursor)
  const { pose, grown } = drawn.look
  if (pose === undefined || grown === undefined) return drawn
  const glow = light === null ? undefined : glowFrom(light, shape.list)
  return { ...drawn, look: { ...drawn.look, pose: { ...pose, glow }, grown: { ...grown, halo: shape.out * HALO } } }
}

const glowFrom = ({ x, y, r, amount }: Lit, { cx, cy }: { cx: number; cy: number }): Pose['glow'] => [
  x - cx,
  y - cy,
  r,
  amount,
]

/** The button's glass on `canvas`, drawn by the glass `own`, with the list melted into it until they part. */
export function melted(own: Seen, canvas: Box, frame: Bridge, cursor: Cursor): Part {
  const { button, shape, at, end, height, parted, light, pressed, faded = 0 } = frame
  const { body, list } = shape
  const { width, height: tall, dpr } = own.look
  const from = button.look
  const box = boxOf(button)
  const [mx, my] = [box.left + box.width / 2 - body.cx, box.top + box.height / 2 - body.cy]
  const own0 = from.pose?.glow
  const k = button.swell
  const glow =
    pressed && own0 !== undefined ? ([own0[0] * k + mx, own0[1] * k + my, own0[2], own0[3]] as const) : undefined
  const lit = from.pose?.light
  const { dir, mix } = aimOf(cursor.x - body.cx, cursor.y - body.cy, cursor.mix)
  const pose: Pose = {
    half: [body.hx, body.hy],
    press: from.pose?.press ?? 0,
    room: roomIn(own, canvas),
    glow: glow ?? (light === null ? undefined : glowFrom(light, body)),
    light: lit === undefined ? undefined : [lit[0] + mx, lit[1] + my, lit[2], lit[3]],
    lightDir: dir,
    lightMix: mix,
  }
  const look: LookInput = {
    ...from,
    width,
    height: tall,
    dpr,
    radius: 999,
    corners: undefined,
    around: undefined,
    pose,
    grown: {
      height,
      x: body.cx - (own.left + width / 2),
      y: body.cy - (own.top + tall / 2),
      radius: Math.min(body.hx, body.hy, from.radius * k),
      at,
      light: 1 - faded,
      mirrors: from.tinted === undefined,
      write: writeBlob,
      ...(parted || end === undefined
        ? {}
        : { blob: blobOf(shape, list, end), halo: glow === undefined ? shape.out * HALO : 0 }),
      ...(glow === undefined ? {} : { spares: true }),
    },
  }
  return { look, left: own.left, top: own.top }
}

function blobOf({ body, soft, neck, fade }: Joined, list: Rounded, glass: CardLook): BlobLook {
  return { x: list.cx - body.cx, y: list.cy - body.cy, hx: list.hx, hy: list.hy, r: list.r, soft, neck, fade, glass }
}
