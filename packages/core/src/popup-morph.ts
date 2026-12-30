/*!
 * The button that becomes its surface: MORPH, QUICK.morph, the springs and the shape of `opening: 'morph'` in
 * glass-popup.tsx and engine.ts of Liquid Glass UI (github.com/bilalgursen/liquid-glass, 1517fee). MIT License,
 * Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

import { stepSpring, type Spring } from './motion.ts'
import { clamp, lerp, smooth, type Box, type Rounded } from './popup-grow.ts'
import type { GlassTempo } from './tempo.ts'

/**
 * The press throws the button a little way by its own weight, then it opens where it is into the surface, which is carried
 * past its place and comes into it from there. Its content is as large as the glass is far along. Closing is calmer: the
 * content goes first, and the surface slides back into the button. Plain arithmetic, no DOM. Lengths in px, times in seconds.
 */
export const MORPH = {
  /** The side that grows the most, the other one, and what follows without a bounce (corners, glass, focus). */
  lead: { omega: 30, zeta: 1 },
  follow: { omega: 16, zeta: 0.58 },
  calm: { omega: 12, zeta: 1 },
  /** Closing: this one spring for everything. */
  close: { omega: 14, zeta: 1 },
  quick: { open: 3.4, close: 2.08 },
  /** The throw: how far one of 1 carries the button, and how it swings back (17.5 / √8, its speed at its weight). */
  throw: 80,
  swing: { omega: 6.187, zeta: 0.6 },
  /** The surface comes out this long after the press. */
  wait: 0.1,
  /** It is carried this far past its place as it grows, and comes into it from `wait` on. */
  drop: { by: 60, wait: 0.2, spring: { omega: 9, zeta: 1 } },
  /** It is round until `from` of the calm way, and has its own corners at the end. */
  corners: { from: 0.3 },
  /** The content is in by here of the calm way, out of a blur; closing, it is gone after `out` seconds. */
  content: { until: 0.75, blur: 5.5, out: 0.12, stretch: 1.06 },
  /** The button's glass has given way to the popup's card by here of the calm way. */
  card: 0.05,
  /** Shut: the way left (0 to 1) under which the surface is back in its button. */
  shut: 0.004,
} as const

/** The button's body as it is thrown, the surface's, and what goes with them. */
export type Morphed = {
  body: Omit<Rounded, 'r'>
  surface: Rounded
  /** How far the glass is the popup's own card, and how far it is out of the button (its shadow). */
  card: number
  out: number
}

export class Morph {
  readonly #lead: Spring = { x: 0, v: 0 }
  readonly #follow: Spring = { x: 0, v: 0 }
  readonly #calm: Spring = { x: 0, v: 0 }
  readonly #drop: Spring = { x: 0, v: 0 }
  readonly #thrown: Spring = { x: 0, v: 0 }
  /** Seconds since the press (null: not pressed open). */
  #waited: number | null = null
  /** How much of the content shows (0 to 1). */
  content = 0

  /** How far along it is, and how far what follows calmly is, 0 to 1. */
  get at(): number {
    return clamp(this.#lead.x)
  }

  get calm(): number {
    return clamp(this.#calm.x)
  }

  /** A frame of `dt` seconds towards open or shut. True while it moves. */
  step(dt: number, open: boolean, tempo: GlassTempo): boolean {
    const { quick, content } = MORPH
    const pace = open ? quick.open : quick.close
    const by = tempo === 'quick' ? dt * pace : dt
    const moving = open ? this.#out(by) : this.#back(by)
    const shown = smooth(0, content.until, this.calm)
    this.content = open ? shown : Math.min(shown, Math.max(0, this.content - by / content.out))
    if (open || Math.max(this.#lead.x, this.#follow.x, this.#calm.x) >= MORPH.shut) return moving
    this.jump(false)
    return false
  }

  /** At its end, with no motion. */
  jump(open: boolean): void {
    for (const s of [this.#lead, this.#follow, this.#calm, this.#drop]) Object.assign(s, { x: open ? 1 : 0, v: 0 })
    Object.assign(this.#thrown, { x: 0, v: 0 })
    this.#waited = open ? MORPH.drop.wait : null
    this.content = open ? 1 : 0
  }

  #out(dt: number): boolean {
    if (this.#waited === null) {
      // (Opened again on its way back in it goes on from where it is, with no throw and no wait.)
      const fresh = this.#lead.x <= 0.02
      this.#waited = fresh ? 0 : MORPH.drop.wait
      if (fresh) this.#thrown.v += 1
    }
    const held = this.#waited < MORPH.wait
    this.#waited += dt
    const falls = this.#waited >= MORPH.drop.wait
    const opening = held
      ? [true]
      : [
          stepSpring(this.#lead, 1, MORPH.lead, dt),
          stepSpring(this.#follow, 1, MORPH.follow, dt),
          stepSpring(this.#calm, 1, MORPH.calm, dt),
        ]
    const falling = !falls || stepSpring(this.#drop, 1, MORPH.drop.spring, dt)
    const swinging = this.#swing(MORPH.swing, dt)
    return opening.some(Boolean) || falling || swinging
  }

  #back(dt: number): boolean {
    this.#waited = null
    for (const s of [this.#lead, this.#follow, this.#calm, this.#drop]) stepSpring(s, 0, MORPH.close, dt)
    this.#swing(MORPH.close, dt)
    return true
  }

  #swing(spring: { omega: number; zeta: number }, dt: number): boolean {
    const moving = stepSpring(this.#thrown, 0, spring, dt)
    if (!moving || Math.abs(this.#thrown.x) >= 0.006 || Math.abs(this.#thrown.v) >= 0.02) return moving
    Object.assign(this.#thrown, { x: 0, v: 0 })
    return false
  }

  /**
   * The two between the button's glass (`from`, in a box of `button` px) and the popup's box, whose own corners are
   * `radius`. `way` 1: thrown down, the surface comes from above; -1 the other way up.
   */
  shape(from: Omit<Rounded, 'r'>, button: Box, to: Box, radius: number, way: 1 | -1): Morphed {
    const body = {
      cx: from.cx,
      // (In steps of a 128th: its long tail gives the same frame many times over, which is drawn once.)
      cy: from.cy + (way * MORPH.throw * Math.round(this.#thrown.x * 128)) / 128,
      hx: from.hx,
      hy: from.hy,
    }
    const tall = Math.abs(to.height - button.height) >= Math.abs(to.width - button.width)
    const [x, y] = tall ? [this.#follow.x, this.#lead.x] : [this.#lead.x, this.#follow.x]
    const hx = Math.max(lerp(body.hx, to.width / 2, x), 1)
    const hy = Math.max(lerp(body.hy, to.height / 2, y), 1)
    const lead = clamp(this.#lead.x)
    const carried = way * MORPH.drop.by * (lead - Math.min(this.#drop.x, lead))
    const corners = smooth(MORPH.corners.from, 1, this.calm)
    return {
      body,
      surface: {
        cx: lerp(body.cx, to.left + to.width / 2, x),
        cy: lerp(body.cy, to.top + to.height / 2, y) - carried,
        hx,
        hy,
        r: Math.min(lerp(Math.min(hx, hy), radius, corners), hx, hy),
      },
      card: smooth(0, MORPH.card, this.calm),
      out: smooth(0, 48, 2 * Math.max(hx - body.hx, hy - body.hy)),
    }
  }
}

/** Where the content lies on the surface: how large it is each way about its middle (in the popup's px), and how far that is moved. */
export type Riding = Record<'about' | 'zoom' | 'moved', readonly [number, number]>

/** The content (its box `list`, in the px of the popup, whose box is `to`) on the surface: as large as that is far along, and inside its corners. */
export function ride({ cx, cy, hx, hy, r }: Rounded, to: Box, list: Box): Riding {
  const [fx, fy] = [hx / (to.width / 2), hy / (to.height / 2)]
  const even = Math.sqrt(fx * fy)
  const { stretch } = MORPH.content
  const size = (f: number): number => clamp(even * clamp(f / even, 1 / stretch, stretch), 0.1, 1.5)
  const [zx, zy] = [size(fx), size(fy)]
  const about = [list.left + list.width / 2, list.top + list.height / 2] as const
  const [x, y] = [about[0] - to.width / 2, about[1] - to.height / 2]
  const by = fit({ hx, hy, r }, [x * zx, y * zy], [(list.width / 2) * zx, (list.height / 2) * zy])
  const zoom = [zx * by, zy * by] as const
  const moved = [cx + x * zoom[0] - to.left - about[0], cy + y * zoom[1] - to.top - about[1]] as const
  return { about, zoom, moved }
}

/** How much a box (half its sides, `off` from the middle) has to shrink to lie inside the rounded surface. */
function fit({ hx, hy, r }: Omit<Rounded, 'cx' | 'cy'>, off: [number, number], half: [number, number]): number {
  const inside = (k: number): boolean => {
    const x = (Math.abs(off[0]) + half[0]) * k
    const y = (Math.abs(off[1]) + half[1]) * k
    if (x > hx + 0.5 || y > hy + 0.5) return false
    const [qx, qy] = [x - (hx - r), y - (hy - r)]
    return qx <= 0 || qy <= 0 || qx * qx + qy * qy <= (r + 0.5) ** 2
  }
  if (inside(1)) return 1
  let [low, high] = [0.2, 1]
  for (let i = 0; i < 12; i++) {
    const middle = (low + high) / 2
    if (inside(middle)) low = middle
    else high = middle
  }
  return low
}
