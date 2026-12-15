/*!
 * Ported from Liquid Glass UI's engine and GlassLayer (github.com/bilalgursen/liquid-glass,
 * ce60ac1). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/**
 * What interactive glass (motion.ts) looks like on one frame: its body and the room its canvas
 * keeps, the flash of a press and the light under it, and the rim light's lean to the mouse (the
 * cursor light, which comes in while the mouse is over the page), as the shader takes them (Pose).
 */

import type { Pose, Rgb, Room } from './look.ts'
import { clamp, HOVER_GROW, lerp, LIGHT, maxScale, PRESS_SCALE, smooth, tuneOf, type Motion } from './motion.ts'

/** The cursor light comes in (and goes) at this rate, per second. */
const CURSOR_IN = 6

/** The host's CSS `scale` for this state: '' at rest. */
export function scaleOf(motion: Motion): string {
  return motion.scale.x === 1 ? '' : motion.scale.x.toFixed(4)
}

/**
 * The glass's body on this frame: its half size in CSS px of its canvas (the host is scaled, the
 * body inside the canvas is divided by that scale), and the room the canvas keeps around it: 8 px
 * beside it and 10 above, more whenever the swell reaches past that, and below for its shadow.
 */
export function bodyOf(motion: Motion, width: number, height: number): { half: [number, number]; room: Room } {
  const p = clamp(motion.press.x, -0.12, 1.15)
  const s = Math.max(0.5, motion.scale.x)
  const k = lerp(1, Math.min(PRESS_SCALE, maxScale(width)), p) / s
  const grow = (height * HOVER_GROW) / s
  const hx = (width / 2) * k + grow * motion.growX.x
  const hy = (height / 2) * k + grow * motion.growY.x
  return {
    half: [hx, hy],
    room: {
      x: Math.max(8, Math.ceil(Math.max(hx, 0) - width / 2 + 2)),
      top: Math.max(10, Math.ceil(hy - height / 2 + 2)),
      bottom: Math.round(height * 0.8 + 4),
    },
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
function aimOf(dx: number, dy: number, mix: number): { dir: [number, number]; mix: number } {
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
  body: { half: [number, number]; room: Room },
  surface: Rgb,
  cursor: { dx: number; dy: number; mix: number },
): Pose {
  const [hx, hy] = body.half
  const { dir, mix } = aimOf(cursor.dx, cursor.dy, cursor.mix)
  return {
    half: body.half,
    press: clamp(motion.press.x),
    room: body.room,
    glow: glowOf(motion),
    light: lightOf(motion, Math.max(hx, hy), surface),
    lightDir: dir,
    lightMix: mix,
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
 * been written: its body; the light under a press, which comes on here, at the point of the glass
 * the held pointer is on (`press`, from the glass's centre on screen; null when no pointer holds
 * this glass); and its pose. `relit`: that light came on, and the next frame is due.
 */
export function framePose(
  motion: Motion,
  glass: { width: number; height: number; surface: Rgb },
  cursor: { dx: number; dy: number; mix: number },
  press: { dx: number; dy: number } | null,
): { pose: Pose; relit: boolean } {
  const body = bodyOf(motion, glass.width, glass.height)
  const [hx, hy] = body.half
  const relit = press !== null && !motion.light.press && Math.abs(press.dx) <= hx && Math.abs(press.dy) <= hy
  if (relit) motion.lightAt(press.dx, press.dy)
  return { pose: poseOf(motion, body, glass.surface, cursor), relit }
}
