/*!
 * The values below are ported from Liquid Glass UI's engine (github.com/bilalgursen/liquid-glass,
 * ce60ac1). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/** The room a glass's canvas keeps around it, and the sizes that follow from it (look.ts). */

import { badgeRoomOf } from './badge-look.ts'
import type { LookInput } from './look.ts'

/** Where the canvas lies around the glass, in CSS px: room for the shadow below. */
export type Room = {
  x: number
  top: number
  bottom: number
  /** Beside the glass on the right, where that is not `x` (a canvas that would reach past the page's edge, and widen it). */
  right?: number | undefined
}

/** How much smaller the picture of the surroundings is drawn than the page (the engine's AROUND_SCALE). */
export const AROUND_SCALE = 0.5

/** The room around glass at rest: beside it and above it. Below, see roomOf. */
const ROOM_X = 8
const ROOM_TOP = 10

export function roomOf(height: number): Room {
  return { x: ROOM_X, top: ROOM_TOP, bottom: Math.round(height * 0.8 + 4) }
}

/** The room around card glass: it casts no shadow, so it keeps no more below it than above. */
export const CARD_ROOM: Room = { x: ROOM_X, top: ROOM_TOP, bottom: ROOM_TOP }
const NO_ROOM: Room = { x: 0, top: 0, bottom: 0 }

/** The canvas's room around this glass: at rest, or as its pose has it. */
export function roomFor(input: LookInput): Room {
  return input.pose?.room ?? restRoom(input)
}

/** The room of glass at rest: none around a lens, a badge's own, a card's, or a button's. */
function restRoom(input: LookInput): Room {
  if (input.lens !== undefined) return NO_ROOM
  if (input.badge === true) return badgeRoomOf(input.height)
  return input.card === undefined ? roomOf(input.height) : CARD_ROOM
}

// The room's sides one by one, so a frame's uniforms are worked out without making a Room.
export const roomX = (input: LookInput): number => input.pose?.room.x ?? restRoom(input).x
export const roomRight = (input: LookInput): number => input.pose?.room.right ?? roomX(input)
export const roomTop = (input: LookInput): number => input.pose?.room.top ?? restRoom(input).top
export const roomBottom = (input: LookInput): number => input.pose?.room.bottom ?? restRoom(input).bottom

/** How far the rim looks out, in CSS px (MIRROR.reach × height, 24 to 96). */
export function reachOf(height: number): number {
  return Math.min(Math.max(height * 0.55, 24), 96)
}

/** The canvas's width in device pixels. */
export function deviceWidth(input: LookInput): number {
  return Math.max(1, Math.round((input.width + roomX(input) + roomRight(input)) * input.dpr))
}

/** The canvas's height in device pixels. */
export function deviceHeight(input: LookInput): number {
  return Math.max(1, Math.round((input.height + roomTop(input) + roomBottom(input)) * input.dpr))
}

export const aroundWidth = (input: LookInput, reach: number): number =>
  Math.max(2, Math.ceil((input.width + roomX(input) + roomRight(input) + 2 * reach) * AROUND_SCALE))
export const aroundHeight = (input: LookInput, reach: number): number =>
  Math.max(2, Math.ceil((input.height + roomTop(input) + roomBottom(input) + 2 * reach) * AROUND_SCALE))

/** The picture of the surroundings: its size in pixels. */
export function aroundSize(input: LookInput): [number, number] {
  const reach = reachOf(input.height)
  return [aroundWidth(input, reach), aroundHeight(input, reach)]
}
