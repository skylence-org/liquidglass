/*!
 * The menu that grows out of its button: MENU, the springs and the shape of `opening: 'grow'` in glass-popup.tsx of
 * Liquid Glass UI (github.com/bilalgursen/liquid-glass, 1517fee). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen;
 * full notice in glass-shader.ts. The growing shape is, by its own account, that of Glass HQ's liquid-glass 0.0.2
 * (github.com/Glass-HQ/liquid-glass), MIT License.
 */

import { stepSpring, type Spring } from './motion.ts'
import type { GlassTempo } from './tempo.ts'

/**
 * The button's outline is thrown towards the menu as a pill, swells into it, lands a little past it and comes back. Plain
 * arithmetic, no DOM: the springs of one opening, and the shape they make between two boxes. Lengths in px, times in seconds.
 */
export const MENU = {
  /** The pace, a spring's period and its bounce: what lies on the glass follows it (the label, the content, the frost, the corners). */
  open: { period: 0.94, bounce: 0.18 },
  /** Closing: this one spring for everything. */
  close: { period: 0.56, bounce: 0.1 },
  /** The shape's own springs. Along the way to the menu: the edge that leads, and the size, which is there before it. */
  reach: { period: 0.43, bounce: 0.47 },
  size: { period: 0.33, bounce: 0 },
  /** The same across the way: slower, and only a little past the menu. */
  reachAcross: { period: 0.54, bounce: 0.28 },
  sizeAcross: { period: 0.58, bounce: 0.2 },
  /** The periods of `open` and `close` at the quick tempo; the shape's go with `open`. */
  quick: { open: 0.4, close: 0.27 },
  /** Corners are no tighter than a pill's until `from` of the way, and the menu's own by `until`. */
  round: { from: 0.55, until: 0.85 },
  /** A button with corners tighter than a pill's: they are a pill's by here. */
  pill: 0.3,
  /** The button's label goes between these points of the way, softening by `blur`. */
  label: { from: 0.01, until: 0.12, blur: 3 },
  /** The menu's content comes in between these, out of a blur and from a size `zoom` larger, which settles from `zoomFrom` on. */
  content: { from: 0.3, until: 0.7, blur: 8, zoom: 0.22, zoomFrom: 0.45 },
  /** Closing, the content is gone after this long, ahead of the glass. */
  closeFade: 0.12,
  /** The button's glass has given way to the card's by here. */
  frost: 0.3,
  /** Shut: the way left (0 to 1) and the speed under which the glass is back in its button. */
  shut: { left: 0.012, speed: 0.15 },
}

export const clamp = (v: number, low = 0, high = 1): number => Math.min(high, Math.max(low, v))
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
export const smooth = (from: number, to: number, v: number): number => {
  const t = clamp((v - from) / (to - from))
  return t * t * (3 - 2 * t)
}

export type Box = { left: number; top: number; width: number; height: number }
/** A rounded box by its middle, half its sides and its corners. */
export type Rounded = { cx: number; cy: number; hx: number; hy: number; r: number }
/** The shape on its way: `alongY` it goes down or up, `dir` 1 down or right, -1 up or left. */
export type Grown = Rounded & { alongY: boolean; dir: number }

const spring = ({ period, bounce }: { period: number; bounce: number }): { omega: number; zeta: number } => ({
  omega: (2 * Math.PI) / period,
  zeta: 1 - bounce,
})

/** The springs of one popup, from shut (0) to open (1). Turned round half way they go on from where they are. */
export class Grow {
  readonly #pace: Spring = { x: 0, v: 0 }
  readonly #edge: Spring = { x: 0, v: 0 }
  readonly #size: Spring = { x: 0, v: 0 }
  readonly #edgeAcross: Spring = { x: 0, v: 0 }
  readonly #sizeAcross: Spring = { x: 0, v: 0 }
  /** How much of the content shows (0 to 1). */
  content = 0

  /** How far along it is, 0 to 1 (it lands past 1 and comes back). */
  get at(): number {
    return clamp(this.#pace.x)
  }

  /** A frame of `dt` seconds towards open or shut. True while it moves. */
  step(dt: number, open: boolean, tempo: GlassTempo): boolean {
    const quick = tempo === 'quick'
    const goal = open ? 1 : 0
    const back = spring(quick ? { ...MENU.close, period: MENU.quick.close } : MENU.close)
    const pace = quick ? MENU.quick.open / MENU.open.period : 1
    const by = (s: Spring, own: { period: number; bounce: number }): boolean =>
      stepSpring(s, goal, open ? spring({ period: own.period * pace, bounce: own.bounce }) : back, dt)
    const moving = [
      by(this.#pace, MENU.open),
      by(this.#edge, MENU.reach),
      by(this.#size, MENU.size),
      by(this.#edgeAcross, MENU.reachAcross),
      by(this.#sizeAcross, MENU.sizeAcross),
    ].some(Boolean)
    const shown = smooth(MENU.content.from, MENU.content.until, this.at)
    this.content = open ? shown : Math.min(shown, Math.max(0, this.content - dt / MENU.closeFade))
    if (open || this.#pace.x > MENU.shut.left || Math.abs(this.#pace.v) > MENU.shut.speed) return moving
    this.jump(false)
    return false
  }

  /** At its end, with no motion. */
  jump(open: boolean): void {
    for (const s of [this.#pace, this.#edge, this.#size, this.#edgeAcross, this.#sizeAcross]) {
      s.x = open ? 1 : 0
      s.v = 0
    }
    this.content = open ? 1 : 0
  }

  /** The shape between the button's glass (`from`) and the menu's box, whose own corners are `radius`. */
  shape(from: Rounded, to: Box, radius: number): Grown {
    const cx = to.left + to.width / 2
    const cy = to.top + to.height / 2
    const alongY = below(from, to)
    const [edgeX, sizeX] = alongY ? [this.#edgeAcross, this.#sizeAcross] : [this.#edge, this.#size]
    const [edgeY, sizeY] = alongY ? [this.#edge, this.#size] : [this.#edgeAcross, this.#sizeAcross]
    const x = axis(from.cx, from.hx, cx, to.width / 2, edgeX.x, sizeX.x)
    const y = axis(from.cy, from.hy, cy, to.height / 2, edgeY.x, sizeY.x)
    const half = Math.min(x.half, y.half)
    const own = lerp(from.r, Math.min(radius, half), this.at)
    const pill = from.r < Math.min(from.hx, from.hy) - 0.5 ? smooth(0, MENU.pill, this.at) : 1
    const round = pill * (1 - smooth(MENU.round.from, MENU.round.until, this.at))
    return {
      cx: x.middle,
      cy: y.middle,
      hx: x.half,
      hy: y.half,
      r: Math.min(half, lerp(own, half, round)),
      alongY,
      dir: Math.sign(alongY ? cy - from.cy : cx - from.cx) || 1,
    }
  }
}

/** Whether the menu lies below or above the button (the shape is thrown down or up), and not beside it. */
function below({ cx, cy, hx, hy }: Omit<Rounded, 'r'>, to: Box): boolean {
  const apartY = to.top >= cy + hy - 0.5 || to.top + to.height <= cy - hy + 0.5
  const apartX = to.left >= cx + hx - 0.5 || to.left + to.width <= cx - hx + 0.5
  if (apartX !== apartY) return apartY
  const offX = Math.abs(to.left + to.width / 2 - cx) / Math.max(to.width, 1)
  const offY = Math.abs(to.top + to.height / 2 - cy) / Math.max(to.height, 1)
  return offY >= offX
}

/**
 * One axis, from middle `c0` and half size `h0` to `c1` and `h1`: the edge on the menu's side goes by `edge` and the size by
 * `size`, so the other edge is wherever the two leave it. Where both middles are one there is no such side: all goes by `edge`.
 */
function axis(
  c0: number,
  h0: number,
  c1: number,
  h1: number,
  edge: number,
  size: number,
): { half: number; middle: number } {
  const grows = h1 - h0
  const aside = clamp(Math.abs(c1 - c0) / Math.max(Math.abs(grows), 1))
  const q = lerp(edge, size, aside)
  return {
    half: Math.max(h0 + grows * q, 0.5),
    middle: c0 + (c1 - c0) * edge + aside * Math.sign(c1 - c0) * grows * (edge - q),
  }
}
