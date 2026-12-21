/*!
 * Ported from Liquid Glass UI's GlassLayer and engine (github.com/bilalgursen/liquid-glass, ce60ac1): the
 * single droplet of an action button, its springs and how it is shaped. MIT License, Copyright (c) 2026
 * Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/**
 * The droplet of an action button: one round droplet beside the body, as tall as the button, that splits off
 * (`apart`) and melts back in (`merged`) on a spring. A host marks it with a direct child `data-glass-drop` and
 * says where it is with `data-glass-droplet`. (More than one such child is a row: droplets.ts.)
 */

import { clamp, lerp, smooth } from './motion.ts'

export const DROPLET = {
  /** The gap between the separated droplet and the body, as a share of the height. */
  gap: 0.25,
  /** The bridge between them, at its widest: this share of the height. */
  bridge: 0.34,
  /** The furthest out the spring is let go (it swings a little past its place). */
  most: 1.06,
} as const

/** Where the droplet is: how far out (0 merged, 1 apart), and how closed the bridge is while it melts in (0 to 1). */
export type Dropped = { t: number; closing: number }

/** What the swell of the glass is on this frame: the press's scale, the hover's grow, and the hover springs. */
export type Swell = { k: number; grow: number; growX: number; growY: number }

/** The droplet as the shader takes it (uDrop): its centre from the lens centre, its radius and the bridge's softness, in CSS px. */
export type Drop = { x: number; r: number; k: number }

/** What the droplet does to the glass on one frame. */
export type DropletShape = {
  /** How far the body's end has pulled back (px, before a pull's stretch). */
  pull: number
  /** How far the body's centre has moved (px, stretched). */
  bodyX: number
  /** How far the droplet reaches from the host's centre, for the room the canvas keeps (0: it is not out). */
  reach: number
  drop: Drop | undefined
}

/**
 * The droplet and the body on this frame, for a host `width` by `height` px: the body pulls back by 1.25 of the
 * height as the droplet comes out, and the droplet sits where the host's end is, as tall as the body. The bridge
 * opens as it leaves and closes once it has snapped; on its way in it only fills the dip between the two (a bridge
 * that soft would swell the body's end past the body). `stretch` is a pull's, along each axis.
 */
export function dropletShape(
  { t: out, closing }: Dropped,
  { width, height }: { width: number; height: number },
  { k, grow, growX, growY }: Swell,
  [px, py]: readonly [number, number],
): DropletShape {
  const t = clamp(out, 0, DROPLET.most)
  const hy = (height / 2) * k + grow * growY
  const pull = height * (1 + DROPLET.gap) * t
  // Swollen, the droplet's end sits a little off the body's. It joins it as the two become one, or the end would jump when the droplet goes.
  const dropX = (width / 2 - height / 2) * k + grow * lerp(growX - growY, growX * 0.5, smooth(0, 0.15, t))
  const bridge = height * DROPLET.bridge * py * smooth(0, 0.15, t) * (1 - smooth(0.8, 1, t))
  const dip = Math.hypot(hy * py, (pull * k * px) / 2) - hy * py
  const apart = t > 0.001
  return {
    pull,
    // (Zero, not minus zero, while it is merged.)
    bodyX: 0 - (pull * k * px) / 2,
    reach: apart ? dropX + hy : 0,
    drop: apart ? { x: dropX * px, r: hy * py, k: lerp(bridge, Math.min(bridge, 4 * dip), closing) } : undefined,
  }
}
