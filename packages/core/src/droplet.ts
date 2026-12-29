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

import { clamp, lerp, smooth, stepSpring, type Motion, type Spring } from './motion.ts'

export const DROPLET = {
  /** The gap between the separated droplet and the body, as a share of the height. */
  gap: 0.25,
  /** The bridge between them, at its widest: this share of the height. */
  bridge: 0.34,
  /** The furthest out the spring is let go (it swings a little past its place). */
  most: 1.06,
  /** The droplet splitting off: slow, one small overshoot. Melting back in: quick. */
  out: { omega: 5, zeta: 0.72 },
  in: { omega: 13, zeta: 0.7 },
  /** The bridge closes at this rate while the droplet melts in (per second), and opens at it as it leaves. */
  closing: 12,
  /** A droplet melting in: the glass nods once it is this far in (0 to 1 of the way out). */
  nodAt: 0.15,
} as const

/** Where the droplet is: how far out (0 merged, 1 apart), and how closed the bridge is while it melts in (0 to 1). */
export type Dropped = { t: number; closing: number }

/** What the swell of the glass is on this frame: the press's scale, the hover's grow, and the hover springs. */
export type Swell = { k: number; grow: number; growX: number; growY: number }

/**
 * The droplet as the shader takes it (uDrop): its centre from the lens centre, its radius and the bridge's softness, in
 * CSS px; and, where the two are one shape, the discs that fill the neck between them (uDrops).
 */
export type Drop = { x: number; r: number; k: number; fill?: readonly Disc[] | undefined }
/** A disc on the line through the two: its centre from the lens centre, its radius and its softness. */
export type Disc = { x: number; r: number; k: number }

/** As many discs as the shader has room for. */
const DISCS = 4

/**
 * Discs inside the neck between the body's round end (centre `from`) and the droplet (centre `at`), both of radius
 * `r`, joined with softness `soft`. Inside a union of the two the shader's distance is that to the nearer outline, so
 * the droplet's rim shading showed inside the body as they merged (#212); Liquid Glass UI's does too. The discs make
 * the glass deeper along the middle of the neck. Radius and softness add up to the neck's half height at its
 * narrowest, so no disc's softness reaches the outline: it and the shadow stay as they were. (Deeper discs hid a
 * little more of the shading, and swelled the body's end.) None while the two are apart.
 */
function neck(from: number, at: number, r: number, soft: number): Disc[] | undefined {
  const half = Math.min(r, Math.sqrt(Math.max(0, (r + soft / 4) ** 2 - ((at - from) / 2) ** 2)))
  if (half === 0) return undefined
  const end = r - half
  const step = (at - from - 2 * end) / (DISCS + 1)
  return Array.from({ length: DISCS }, (_, i) => ({ x: from + end + step * (i + 1), r: half * 0.75, k: half * 0.25 }))
}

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
  const at = dropX * px
  const r = hy * py
  const soft = lerp(bridge, Math.min(bridge, 4 * dip), closing)
  // The body's round end on the droplet's side is centred a radius inside where the body ends.
  const from = ((width / 2) * k + grow * growX - pull * k) * px - r
  return {
    pull,
    // (Zero, not minus zero, while it is merged.)
    bodyX: 0 - (pull * k * px) / 2,
    reach: apart ? dropX + hy : 0,
    drop: apart ? { x: at, r, k: soft, fill: neck(from, at, r, soft) } : undefined,
  }
}

/** What the button says the droplet should do, and whether a press holds the glass (a press melts it in). */
export type DropletWish = { wants: boolean; pressed: boolean }

/**
 * The droplet on its springs: out on a slow one, back in on a quick one (GlassLayer's `drop`). A press melts it
 * in (`pressed`), and it comes out again as the press lets go. Each change of `mode` nods once: the glass swells as
 * under a hover (`Motion.playNod`), a merge only once the droplet is nearly in, or its end would stick out past the body.
 */
export class Droplet {
  readonly #spring: Spring = { x: 0, v: 0 }
  #closing = 1
  #mode: 'apart' | 'merged' | null = null
  #due = false

  get dropped(): Dropped {
    return { t: this.#spring.x, closing: this.#closing }
  }

  /** Tells it what the button says now (`data-glass-droplet`): a change of it, after the first, nods, unless the button is `off` (disabled). */
  mode(mode: 'apart' | 'merged', motion: Motion, off = false): void {
    const was = this.#mode
    this.#mode = mode
    if (was === null || was === mode || off) return
    if (mode === 'merged' && this.#spring.x >= DROPLET.nodAt) this.#due = true
    else motion.playNod()
  }

  /** Takes one frame of `dt` seconds. True while anything still moves. Motion that is `still` is where it is meant to be. */
  step(dt: number, { wants, pressed }: DropletWish, still: boolean, motion: Motion): boolean {
    if (still) {
      this.#spring.x = wants ? 1 : 0
      this.#spring.v = 0
      this.#closing = wants ? 0 : 1
      this.#due = false
      return false
    }
    const apart = wants && !pressed
    const moving = stepSpring(this.#spring, apart ? 1 : 0, apart ? DROPLET.out : DROPLET.in, dt)
    this.#closing = clamp(this.#closing + (apart ? -1 : 1) * dt * DROPLET.closing)
    if (this.#due && (apart || this.#spring.x < DROPLET.nodAt)) {
      this.#due = false
      motion.playNod()
    }
    return moving || this.#due
  }
}
