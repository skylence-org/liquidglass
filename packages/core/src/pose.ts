/*!
 * Ported from Liquid Glass UI's engine and GlassLayer (github.com/bilalgursen/liquid-glass,
 * ce60ac1). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/**
 * What interactive glass (motion.ts) looks like on one frame: its body and the room its canvas
 * keeps, a pull's stretch (pull.ts), the flash of a press and the light under it, and the rim
 * light's lean to the mouse (the cursor light, which comes in while the mouse is over the page), as
 * the shader takes them (Pose).
 */

import { dropletShape, type Drop, type Dropped } from './droplet.ts'
import { heldStill, pressOn, type Pressable } from './interaction.ts'
import { badgeRoomOf } from './badge-look.ts'
import { CARD_ROOM, drawnHalf, type Rgb, type Room } from './look.ts'
import { clamp, HOVER_GROW, lerp, LIGHT, maxScale, PRESS_SCALE, smooth, tuneOf, type Motion } from './motion.ts'
import { mostStretch, type Pulled } from './pull.ts'

/**
 * Interactive glass on one frame (see motion.ts). Lengths in CSS px of the glass's canvas, from
 * the body's centre.
 */
export type Pose = {
  /** The body's half width and half height, before a pull stretches it. */
  half: readonly [number, number]
  /** How far a press has gone, 0 to 1. */
  press: number
  /** The canvas's room around the glass. */
  room: Room
  /**
   * How a pull stretches the body along each axis (1: not at all; pull.ts). The canvas undoes the
   * stretch of its host, and the glass draws it itself: still a pill, as long and as thin as the
   * pull makes it. Default: not stretched.
   */
  stretch?: readonly [number, number] | undefined
  /** The part of the room that is there for a pull's stretch alone: the shadow ends where it would without it. */
  pulled?: { x: number; top: number } | undefined
  /** The flash of a press (uGlow): its centre, its reach and its amount. Undefined while it is out. */
  glow?: readonly [number, number, number, number] | undefined
  /** The light under a press (uLight): its centre, its radius and how white. Undefined while it is out. */
  light?: readonly [number, number, number, number] | undefined
  /** Where the rim light comes from (a unit vector) and how much the rim leans to it. */
  lightDir: readonly [number, number]
  lightMix: number
  /** How far the body's centre is from the glass's (px, stretched): it pulls back for a droplet. Default 0. */
  bodyX?: number | undefined
  /** A droplet beside the body (droplet.ts), as the shader takes it. Default: none. */
  drop?: Drop | undefined
}

/** The cursor light comes in (and goes) at this rate, per second. */
const CURSOR_IN = 6

/** The host's CSS `scale` for this state: '' at rest. */
export function scaleOf(motion: Motion): string {
  return motion.scale.x === 1 ? '' : motion.scale.x.toFixed(4)
}

/** The body of a frame: its half size, the room its canvas keeps, and a pull's stretch. */
export type Body = {
  half: [number, number]
  room: Room
  stretch: readonly [number, number]
  pulled: { x: number; top: number } | undefined
  /** A droplet pulls the body back (px); the plain body has none. */
  bodyX?: number | undefined
  drop?: Drop | undefined
}

/**
 * The glass's body on this frame: its half size in CSS px of its canvas (the host is scaled, the
 * body inside the canvas is divided by that scale), and the room the canvas keeps around it: 8 px
 * beside it and 10 above, more whenever the swell reaches past that, and below for its shadow.
 * While a pull stretches it (`stretch`, along each axis), the canvas keeps room for the longest a
 * pull can make it, taken once: a canvas that changed size on every frame would be painted from
 * scratch each time. A droplet out (`dropped`, droplet.ts) pulls the body's end back, and the canvas keeps room for it.
 * Glass that moves itself keeps room for its own longest stretch (`own`), at rest too.
 */
export function bodyOf(
  motion: Motion,
  width: number,
  height: number,
  stretch: readonly [number, number] = [1, 1],
  dropped?: Dropped,
  own?: number,
): Body {
  const p = clamp(motion.press.x, -0.12, 1.15)
  const s = Math.max(0.5, motion.scale.x)
  const k = lerp(1, Math.min(PRESS_SCALE, maxScale(width)), p) / s
  const grow = (height * HOVER_GROW) / s
  const wide = (width / 2) * k + grow * motion.growX.x
  const hy = (height / 2) * k + grow * motion.growY.x
  const shape =
    dropped === undefined
      ? undefined
      : dropletShape(dropped, { width, height }, { k, grow, growX: motion.growX.x, growY: motion.growY.x }, stretch)
  const hx = wide - (shape?.pull ?? 0) * (k / 2)
  const most = own ?? (stretch[0] === 1 && stretch[1] === 1 ? 0 : mostStretch(width, height))
  // (The canvas reaches as far as the body does, or the droplet, whichever is further.)
  const reach = Math.max(wide, shape?.reach ?? 0)
  const beside = (by: number): number => Math.max(8, Math.ceil(Math.max(reach, 0) * (1 + by) - width / 2 + 2))
  const above = (by: number): number => Math.max(10, Math.ceil(hy * (1 + by) - height / 2 + 2))
  return {
    half: [hx, hy],
    room: { x: beside(most), top: above(most), bottom: Math.round(height * 0.8 + 4) },
    stretch,
    // The room a pull takes is for the glass alone: the shadow ends where it did before the pull.
    pulled: most === 0 ? undefined : { x: beside(most) - beside(0), top: above(most) - above(0) },
    bodyX: shape?.bodyX ?? 0,
    drop: shape?.drop,
  }
}

/** The mouse over the page, for the cursor light: where it is, whether it is on the page, and how far the light has come in (0 to 1). */
export type Cursor = { x: number; y: number; active: boolean; mix: number }

/** Brings the cursor light in or out by `dt` seconds. True while it still changes. */
export function stepCursor(cursor: Cursor, dt: number, still: boolean): boolean {
  const target = cursor.active && !still ? 1 : 0
  cursor.mix += (target - cursor.mix) * Math.min(1, dt * CURSOR_IN)
  if (Math.abs(cursor.mix - target) < 0.002) cursor.mix = target
  return cursor.mix !== target
}

/**
 * Where the rim light comes from, for glass whose centre is `dx`, `dy` px from the mouse, as a unit
 * vector, and how much the rim leans to it. The light turns in half-degree steps and stays up
 * while it is off.
 */
export function aimOf(dx: number, dy: number, mix: number): { dir: [number, number]; mix: number } {
  const aim =
    mix > 0 && Math.hypot(dx, dy) > 0.5
      ? (Math.round(Math.atan2(dy, dx) * (360 / Math.PI)) * Math.PI) / 360
      : -Math.PI / 2
  return { dir: [Math.cos(aim), Math.sin(aim)], mix }
}

/**
 * The pose a frame draws: the body (from `bodyOf`), the press, the flash of a press and the light
 * under it, and the rim's lean to the mouse (`cursor`: the mouse less the glass's centre on
 * screen, and how far the cursor light has come in). `surface` is the colour the glass sits on.
 */
export function poseOf(
  motion: Motion,
  body: Body,
  surface: Rgb,
  cursor: { dx: number; dy: number; mix: number },
): Pose {
  const [hx, hy] = drawnHalf(body.half, body.stretch)
  const { dir, mix } = aimOf(cursor.dx, cursor.dy, cursor.mix)
  return {
    half: body.half,
    press: clamp(motion.press.x),
    room: body.room,
    stretch: body.stretch,
    pulled: body.pulled,
    glow: glowOf(motion),
    light: lightOf(motion, Math.max(hx, hy), surface),
    lightDir: dir,
    lightMix: mix,
    bodyX: body.bodyX,
    drop: body.drop,
  }
}

/** The flash as the shader takes it (uGlow, in CSS px but its amount); undefined while it is out. Measured on the page, so divided by the host's scale. */
function glowOf(motion: Motion): [number, number, number, number] | undefined {
  const f = motion.flash
  if (f.glow.x <= 0.004) return undefined
  const tune = tuneOf(f.small)
  const k = Math.max(0.5, motion.scale.x)
  const reach = tune.reach + tune.spread * clamp(f.spread.x)
  return [f.x / k, f.y / k, f.height * reach, Math.max(0, f.glow.x) * tune.amount]
}

/** The light under a press as the shader takes it (uLight, in CSS px but its whiteness); undefined while it is out. */
function lightOf(motion: Motion, side: number, surface: Rgb): [number, number, number, number] | undefined {
  const s = motion.light
  const shine = clamp(s.glow.x)
  if (shine <= 0) return undefined
  const page = 0.2126 * surface[0] + 0.7152 * surface[1] + 0.0722 * surface[2]
  const span = clamp(LIGHT.size * 2 * side, LIGHT.sizeMin, Math.max(LIGHT.sizeMin, LIGHT.sizeMax))
  return [s.x, s.y, span, shine * clamp(lerp(LIGHT.strengthDark, LIGHT.strength, smooth(0.25, 0.6, page)))]
}

/**
 * The rest of a frame of interactive glass, once `motion.step` has run and its host's scale has
 * been written: its body (stretched by a pull as `stretch` says); the light under a press, which
 * comes on here, at the point of the glass the held pointer is on (`press`, from the glass's centre
 * on screen; null when no pointer holds this glass); and its pose. `relit`: that light came on, and
 * the next frame is due.
 */
export function framePose(
  motion: Motion,
  glass: {
    width: number
    height: number
    surface: Rgb
    stretch?: readonly [number, number] | undefined
    dropped?: Dropped | undefined
    /** The room for a stretch of glass that moves itself (own-motion.ts). */
    own?: number | undefined
  },
  cursor: { dx: number; dy: number; mix: number },
  press: { dx: number; dy: number } | null,
): { pose: Pose; relit: boolean } {
  const body = bodyOf(motion, glass.width, glass.height, glass.stretch, glass.dropped, glass.own)
  const [hx, hy] = drawnHalf(body.half, body.stretch)
  // (A press is on the body measured from the body's own centre: a droplet out pulls it back by bodyX.)
  const bodyX = body.bodyX ?? 0
  const relit = press !== null && !motion.light.press && Math.abs(press.dx - bodyX) <= hx && Math.abs(press.dy) <= hy
  if (relit) motion.lightAt(press.dx, press.dy)
  return { pose: poseOf(motion, body, glass.surface, cursor), relit }
}

/**
 * Steps interactive glass by `dt` seconds, as Liquid Glass UI's engine does on a frame: its swell
 * and its lights, then its pull (which reads the swell of this frame). What its element's CSS
 * `translate` and `scale` are on this frame, and whether it still moves.
 */
export function stepGlass(
  { element, motion, pull, own }: Pressable,
  dt: number,
  still: boolean,
): Pulled & { bend: string } {
  motion.anchored = own !== undefined || heldStill(element)
  const moving = motion.step(dt, element.offsetWidth, still)
  const bend = motion.pulse.bendOf(
    element.offsetWidth,
    element.offsetHeight,
    motion.growX.x,
    motion.growY.x,
    HOVER_GROW,
  )
  if (own !== undefined) {
    const moved = own.step(dt, still)
    return { ...moved, moving: moving || moved.moving, bend }
  }
  if (pull === null) return { translate: '', scale: scaleOf(motion), moving, bend }
  const pulled = pull.step(element, dt, still, motion.scale.x)
  return { ...pulled, moving: moving || pulled.moving, bend }
}

/**
 * The pose of interactive glass whose layout box lies at `box` on screen (laid out unscaled about
 * its centre), with the mouse at `cursor`: see `framePose`.
 */
export function pressedPose(
  glass: Pressable,
  cursor: Cursor,
  box: { x: number; y: number; width: number; height: number },
  surface: Rgb,
  dropped?: Dropped,
): { pose: Pose; relit: boolean } {
  const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  const toCursor = { dx: cursor.x - centre.x, dy: cursor.y - centre.y, mix: cursor.mix }
  if (glass.surface === true) {
    // (Badge glass and a field lean their rim to the mouse; only a badge keeps a room of its own.)
    const lean = glass.badge === true || glass.leans === true ? toCursor : undefined
    const room = glass.badge === true ? badgeRoomOf(box.height) : CARD_ROOM
    return surfacePose(glass.motion, box, surface, pressOn(glass, centre), room, lean)
  }
  const { own } = glass
  const stretch = own?.stretch ?? glass.pull?.stretch
  const shape = { width: box.width, height: box.height, surface, stretch, dropped, own: own?.room }
  return framePose(glass.motion, shape, toCursor, own === undefined ? pressOn(glass, centre) : null)
}

/**
 * A surface (card glass) on one frame, as Liquid Glass UI's engine draws one: it neither swells
 * nor flashes, and its rim does not lean to the mouse (unless it is given `lean`, the mouse less the glass's centre:
 * badge glass, as their badge's `cursorLight` has it, and a field). It takes the light under a press alone
 * (LIGHT), from the point of it the held pointer came onto (`press`, from its centre on screen). Its canvas keeps `room`.
 */
function surfacePose(
  motion: Motion,
  box: { width: number; height: number },
  surface: Rgb,
  press: { dx: number; dy: number } | null,
  room: Room,
  lean?: { dx: number; dy: number; mix: number },
): { pose: Pose; relit: boolean } {
  const half: [number, number] = [box.width / 2, box.height / 2]
  const relit = press !== null && !motion.light.press && Math.abs(press.dx) <= half[0] && Math.abs(press.dy) <= half[1]
  if (relit) motion.lightAt(press.dx, press.dy)
  const light = lightOf(motion, Math.max(half[0], half[1]), surface)
  const aim = lean === undefined ? { dir: [0, -1] as [number, number], mix: 0 } : aimOf(lean.dx, lean.dy, lean.mix)
  return { pose: { half, press: 0, room, light, lightDir: aim.dir, lightMix: aim.mix }, relit }
}
