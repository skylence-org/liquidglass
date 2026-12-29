/*!
 * The list that swells out of its button: GOOEY, QUICK.stretch, the springs and the shape of `opening: 'stretch'` in
 * glass-popup.tsx and engine.ts of Liquid Glass UI (github.com/bilalgursen/liquid-glass, 1517fee). MIT License,
 * Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

import { stepSpring, type Spring } from './motion.ts'
import { clamp, lerp, smooth, type Box, type Rounded } from './popup-grow.ts'
import type { GlassTempo } from './tempo.ts'

/**
 * The list comes out of the button and holds on by a neck, which thins and snaps; both halves take the jolt, and the options
 * come in one after another. Closing is the opening played backwards. Plain arithmetic, no DOM. Lengths in px, times in seconds.
 */
export const GOOEY = {
  open: { omega: 11, zeta: 1 },
  /** Shut before there was an opening to play back. */
  shut: { omega: 26, zeta: 0.7 },
  quick: { open: 2.12, close: 1.12 },
  /** The neck: it forms at once, thins from `detach` of the way on, and lets go once it has snapped. */
  neck: { detach: 0.1, attach: { omega: 28, zeta: 1 }, thin: { omega: 5.6, zeta: 1 }, gone: { omega: 16, zeta: 1 } },
  /** How soft the two melt into each other at most, and how far the list leans back to the button while they hold. */
  soft: 50,
  pull: 11,
  /** The jolt of the push and of the snap, and how it dies out. */
  kick: 1,
  recoil: { omega: 1.633, zeta: 0.999 },
  /** How far the button sags to the list while they hold. */
  sag: 6,
  /** A button hardly wider than it is high (an icon, five letters): its neck is as wide as itself, so softer and no thinner than this of its height. */
  small: { from: 2, until: 2.4, soft: 14, reach: 0.5, neck: 0.6, neckWide: 1.2 },
  /** The options: when the first comes in (of the way), how long after one the next does, and how long each takes. The rest come with the eighth. */
  items: { at: 0.85, gap: 0.06, fade: 0.22, last: 7 },
} as const

/** The button's body, the list's, and what joins them. */
export type Stretched = {
  body: Omit<Rounded, 'r'>
  /** How much wider and higher the button's body is for being pulled at and thrown, on each side. */
  squash: readonly [number, number]
  list: Rounded
  /** How soft they melt into each other; the neck's width; how much and how far in that softness fades at the button's far edge. */
  soft: number
  neck: number
  fade: readonly [amount: number, reach: number]
  /** How far the glass of the list is the popup's own card, and how far it is out of the button (its shadow). */
  card: number
  out: number
  /** They hold on to each other. Else each is drawn alone. */
  joined: boolean
}

/** Closing plays the opening back this much faster (their speeds, 26 to 11). */
const BACK = 26 / 11

type Moment = { t: number; open: number; bridge: number; recoil: number; shown: number; snapped: boolean }

/** How long after the first the last of `count` options is in. */
export const optionsIn = (count: number): number =>
  Math.min(count, GOOEY.items.last) * GOOEY.items.gap + GOOEY.items.fade

export class Stretch {
  readonly #open: Spring = { x: 0, v: 0 }
  readonly #bridge: Spring = { x: 0, v: 0 }
  readonly #recoil: Spring = { x: 0, v: 0 }
  #pushed = false
  #snapped = false
  #joined = false
  #wasJoined = false
  /** The opening so far, to play back, and where in it a closing is (null: it is not playing back). */
  #played: Moment[] = []
  #back: number | null = null
  /** Seconds since the first option came in. */
  shown = 0

  /** How far along it is, 0 to 1. */
  get at(): number {
    return clamp(this.#open.x)
  }

  /** A frame of `dt` seconds towards open or shut, for a list whose options take `all` seconds to come in. True while it moves. */
  step(dt: number, open: boolean, tempo: GlassTempo, all: number): boolean {
    const pace = open ? GOOEY.quick.open : GOOEY.quick.close
    const by = tempo === 'quick' ? dt * pace : dt
    if (open) {
      this.#resume()
      return this.#forth(by, all)
    }
    if (this.#back === null && this.#played.length > 1 && this.#open.x > 0.004) this.#back = this.#end(all)
    return this.#back === null ? this.#shut(by) : this.#rewind(by, this.#back)
  }

  /** At its end, with no motion. */
  jump(open: boolean, all: number): void {
    // (An opening that has come to rest by itself is kept: closing plays it back.)
    if (!open || this.#open.x < 0.995) this.#played = []
    this.#back = null
    this.#pushed = open
    this.#snapped = open
    this.#joined = false
    this.#wasJoined = false
    for (const s of [this.#open, this.#bridge, this.#recoil]) Object.assign(s, { x: 0, v: 0 })
    this.#open.x = open ? 1 : 0
    this.shown = open ? all : 0
  }

  /** Opened again on the way back: it goes on from this very frame. */
  #resume(): void {
    const at = this.#back
    if (at === null) return
    this.#played = this.#played.filter(({ t }) => t <= at)
    this.#back = null
    this.#pushed = this.#open.x > 0.02
  }

  /** The moment of the opening after which nothing that shows has moved. */
  #end(all: number): number {
    const last = this.#played.findLastIndex((m) => m.open < 0.995 || m.bridge > 0.02 || m.shown < all)
    return this.#played[Math.min(Math.max(last, 0) + 1, this.#played.length - 1)]!.t
  }

  #forth(dt: number, all: number): boolean {
    const { neck, kick, items } = GOOEY
    const opening = stepSpring(this.#open, 1, GOOEY.open, dt)
    const holds = this.#open.x < neck.detach
    const thins = this.#snapped ? neck.gone : neck.thin
    const bridging = stepSpring(this.#bridge, holds ? 1 : 0, holds ? neck.attach : thins, dt)
    if (!this.#pushed && this.#open.x > 0.02) {
      this.#pushed = true
      this.#recoil.v += kick / 2
    }
    if (this.#wasJoined && !this.#joined && !this.#snapped) {
      this.#snapped = true
      this.#recoil.v += kick
    }
    this.#wasJoined = this.#joined
    const swinging = this.#swing(dt)
    if (this.#open.x > items.at) this.shown = Math.min(this.shown + dt, all)
    const moving = opening || bridging || swinging || this.shown < all
    if (moving) this.#note(dt)
    return moving
  }

  #note(dt: number): void {
    const t = (this.#played.at(-1)?.t ?? 0) + dt
    const [open, bridge, recoil] = [this.#open.x, this.#bridge.x, this.#recoil.x]
    this.#played.push({ t, open, bridge, recoil, shown: this.shown, snapped: this.#snapped })
  }

  /** The jolt dies out slowly: under a fiftieth of a pixel it is at rest. */
  #swing(dt: number): boolean {
    const moving = stepSpring(this.#recoil, 0, GOOEY.recoil, dt)
    if (!moving || Math.abs(this.#recoil.x) >= 0.006 || Math.abs(this.#recoil.v) >= 0.02) return moving
    Object.assign(this.#recoil, { x: 0, v: 0 })
    return false
  }

  #rewind(dt: number, from: number): boolean {
    const at = from - dt * BACK
    if (at <= 0) {
      this.jump(false, 0)
      return false
    }
    this.#back = at
    const i = Math.max(
      this.#played.findLastIndex(({ t }, k) => t <= at && k < this.#played.length - 1),
      0,
    )
    const [a, b] = [this.#played[i]!, this.#played[i + 1]!]
    const by = clamp((at - a.t) / Math.max(b.t - a.t, 1e-4))
    Object.assign(this.#open, { x: lerp(a.open, b.open, by), v: 0 })
    Object.assign(this.#bridge, { x: lerp(a.bridge, b.bridge, by), v: 0 })
    Object.assign(this.#recoil, { x: lerp(a.recoil, b.recoil, by), v: 0 })
    this.shown = lerp(a.shown, b.shown, by)
    this.#snapped = a.snapped
    this.#wasJoined = this.#joined
    return true
  }

  /** Shut with no opening to play back (it opened at once): on springs of its own. */
  #shut(dt: number): boolean {
    this.#pushed = false
    this.#snapped = false
    stepSpring(this.#open, 0, GOOEY.shut, dt)
    stepSpring(this.#bridge, 1, GOOEY.neck.attach, dt)
    if (!this.#wasJoined && this.#joined) this.#recoil.v += GOOEY.kick / 2
    this.#wasJoined = this.#joined
    this.#swing(dt)
    this.shown = 0
    if (this.#open.x >= 0.004) return true
    this.jump(false, 0)
    return false
  }

  /** The two between the button's glass (`from`, in a box of `button` px) and the list's box, whose own corners are `radius`. */
  shape(from: Omit<Rounded, 'r'>, button: Box, to: Box, radius: number): Stretched {
    const { small, pull, soft, sag } = GOOEY
    const dir = to.top < button.top ? -1 : 1
    const out = clamp(this.#open.x, -0.04, 1.08)
    const at = clamp(out)
    const holds = clamp(this.#bridge.x, 0, 1.1)
    const jolt = Math.round(this.#recoil.x * 128) / 128
    const hold = holds * smooth(0, 0.6, at)
    const squash = [3.2 * jolt - 1.5 * hold, hold - 2 * jolt] as const
    const body = {
      cx: from.cx,
      cy: from.cy + dir * sag * hold,
      hx: from.hx + squash[0],
      hy: from.hy + squash[1],
    }
    const edge = dir < 0 ? button.top : button.top + button.height
    const [nearEnd, farEnd] = dir < 0 ? [to.top + to.height, to.top] : [to.top, to.top + to.height]
    // The list starts inside the button. Its near edge crosses the gap first and leans back while the neck holds.
    const near = lerp(edge - dir * 6, nearEnd - dir * pull * holds, smooth(0, 0.3, at))
    const far = lerp(edge - dir, farEnd, out)
    const stuck = dir * (far - edge)
    const hx = lerp(button.width * 0.3, to.width / 2, out) * (1 - 0.012 * jolt)
    const hy = Math.max(Math.abs(far - near) / 2, 0.5)
    const tiny = 1 - smooth(small.from, small.until, button.width / button.height)
    const melt = Math.max(lerp(soft, small.soft, tiny) * holds * smooth(0, 90, stuck), 0.05)
    // Two edges that face each other stay bridged while the softness is over twice the gap between them.
    this.#joined = melt > 2 * Math.max(dir * (near - (body.cy + dir * body.hy)), 0)
    const gathered = clamp(holds)
    return {
      body,
      squash,
      list: {
        cx: lerp(body.cx, to.left + to.width / 2, at),
        cy: (near + far) / 2,
        hx,
        hy,
        r: Math.min(lerp(radius, radius * 1.8, holds), hx, hy),
      },
      soft: melt,
      neck: Math.max(
        button.width * lerp(0.2, 0.6, gathered),
        tiny * button.height * lerp(small.neck, small.neckWide, gathered),
      ),
      fade: [tiny, small.reach],
      card: (1 - smooth(0, 0.35, gathered)) * smooth(0.35, 0.8, at),
      out: smooth(0, 48, stuck),
      joined: this.#joined,
    }
  }
}

/** The button alone, its list out and at rest. */
export const apart = (body: Omit<Rounded, 'r'>): Stretched => ({
  body,
  squash: [0, 0],
  list: { ...body, r: 0 },
  soft: 0,
  neck: 0,
  fade: [0, 0.5],
  card: 1,
  out: 1,
  joined: false,
})
