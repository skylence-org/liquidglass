/*!
 * Ported from Liquid Glass UI's engine and GlassLayer (github.com/bilalgursen/liquid-glass,
 * ce60ac1): BUD, the three springs of a row of droplets, and how GlassLayer steps and shapes them.
 * MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/**
 * Budding: a row of droplets let out of a body's end as one chain. The body pulls back, and its end
 * leaves the first droplet behind where that one belongs: it swells there and pinches off. The
 * others come out of the first one's far side as one small string, and grow as they spread to
 * their places, letting go of each other on the way. Going back in is one quick motion
 * (BUD_SPRINGS.in). A host marks its droplets with `data-glass-drop` (direct children, four at
 * most, the one nearest the body's end first) and calls them out with `data-glass-apart`.
 * These values are the look: they are Liquid Glass UI's, kept to the recorded traces.
 */

import { clamp, lerp, smooth, stepSpring, type Spring } from './motion.ts'

export const BUD = {
  /**
   * The body has pulled back for this long (seconds) before the first droplet shows. The others
   * follow it together, `lead` later, each of them `stagger` after the one before.
   */
  wait: 0.117,
  lead: 0.05,
  stagger: 0.02,
  /** Where the others start from: this share of the way from the first droplet's place to their own. */
  from: 0.5,
  /** A droplet's size as it comes out (x its own), and how far along its way it is full size (each one after the first `grownStep` later). */
  seed: 0.35,
  grown: 0.55,
  grownStep: 0.05,
  /** The furthest a droplet swings past its place (x its way there). The canvas keeps room for it. */
  overshoot: 0.06,
  /** The bridge between a droplet and what it buds from: its softness at most, x the glass's height at rest. */
  softness: 0.26,
} as const

/** The body pulling back, a droplet on its way out, and all of it going back in. */
export const BUD_SPRINGS = {
  body: { omega: 9, zeta: 0.6 },
  out: { omega: 10.8, zeta: 0.75 },
  in: { omega: 31.46, zeta: 1 },
} as const

/** The shader takes four droplets at most. */
export const MAX_DROPLETS = 4

/** Where a droplet rests, in CSS px from the host's centre, and its radius. */
export type Place = { x: number; y: number; r: number }

/** A droplet as the shader draws it (GlassLens.droplets): centre, radius and bridge softness, in CSS px from the host's centre. */
export type Drop = { x: number; y: number; r: number; k: number }

/** What a droplet's own element is told: how far it is from its place (px), its size (x its own) and how far out it is (0 to 1). */
export type Ride = { dx: number; size: number; out: number }

export type BudShape = {
  /** How far the body's end has pulled back (px): its half width is (w / 2 - pull / 2), its centre -pull / 2. */
  pull: number
  /** The room the canvas keeps beside the host for the furthest droplet's swing past its place (px). */
  swing: number
  drops: Drop[]
  rides: Ride[]
}

export class BudRow {
  #places: Place[] = []
  #width = 0
  #pull = 0
  readonly #body: Spring = { x: 0, v: 0 }
  readonly #springs: Spring[] = []
  #clock = 0
  #closing = 1

  get count(): number {
    return this.#places.length
  }

  /** Where the droplets rest (nearest the body's end first), in a host `width` px wide. */
  place(places: readonly Place[], width: number): void {
    this.#places = places.toSorted((a, b) => a.x - b.x).slice(0, MAX_DROPLETS)
    this.#width = width
    while (this.#springs.length < this.#places.length) this.#springs.push({ x: 0, v: 0 })
    const [a, b] = this.#places
    // The body ends as far before the first droplet as the droplets are from each other.
    this.#pull =
      a === undefined || b === undefined ? 0 : Math.max(0, width / 2 - (a.x - a.r - Math.max(0, b.x - b.r - a.x - a.r)))
  }

  /** Takes one frame of `dt` seconds towards `apart` (out) or together (in). True while anything still moves. */
  step(dt: number, apart: boolean): boolean {
    let moving = stepSpring(this.#body, apart ? 1 : 0, apart ? BUD_SPRINGS.body : BUD_SPRINGS.in, dt)
    this.#clock = apart ? this.#clock + dt : 0
    for (let i = 0; i < this.#places.length; i++) {
      const out = apart && this.#clock >= BUD.wait + (i === 0 ? 0 : BUD.lead + (i - 1) * BUD.stagger)
      const spring = this.#springs[i]
      if (spring === undefined) continue
      if (stepSpring(spring, out ? 1 : 0, out ? BUD_SPRINGS.out : BUD_SPRINGS.in, dt) || (apart && !out)) moving = true
    }
    this.#closing = clamp(this.#closing + (apart ? -1 : 1) * dt * 12)
    return moving
  }

  /** At rest at once, out or together (reduced motion; a host that is not shown). */
  rest(apart: boolean): void {
    this.#body.x = apart ? 1 : 0
    this.#body.v = 0
    for (const spring of this.#springs) {
      spring.x = this.#body.x
      spring.v = 0
    }
    this.#closing = apart ? 0 : 1
    // Out at rest is past every droplet's start: motion that comes back while apart leaves them out.
    this.#clock = apart ? Number.POSITIVE_INFINITY : 0
  }

  /** The row as it is now, for a glass shaded at `restHeight` px. */
  shape(restHeight: number): BudShape {
    const pull = this.#pull * clamp(this.#body.x, 0, 1.2)
    const first = this.#places[0]
    const drops: Drop[] = []
    const rides: Ride[] = []
    for (const [i, place] of this.#places.entries()) {
      const d = Math.min(this.#springs[i]?.x ?? 0, 1 + BUD.overshoot)
      const size = lerp(BUD.seed, 1, smooth(0, Math.min(1, BUD.grown + i * BUD.grownStep), d))
      const x = lerp(lerp(first?.x ?? place.x, place.x, clamp(BUD.from)), place.x, d)
      rides.push({ dx: x - place.x, size, out: clamp(d) })
      if (d <= 0.001) continue
      const soft = restHeight * BUD.softness * smooth(0, 0.15, d) * (1 - smooth(0.8, 1, d))
      // On its way in a droplet is let go of sooner: its bridge would swell the body's end.
      drops.push({ x, y: place.y, r: place.r * size, k: soft * (1 - 0.6 * this.#closing) })
    }
    const last = this.#places.at(-1)
    const swing = last === undefined ? 0 : Math.ceil((last.x - (this.#width / 2 - this.#pull)) * BUD.overshoot) + 2
    return { pull, swing, drops, rides }
  }
}

/** A host's droplets: its direct `data-glass-drop` children and where each rests, the nearest the body's end first. */
export function dropletsOf(host: HTMLElement): { el: HTMLElement; place: Place }[] {
  const w = host.offsetWidth
  const h = host.offsetHeight
  return [...host.children]
    .filter((el): el is HTMLElement => el instanceof HTMLElement && Object.hasOwn(el.dataset, 'glassDrop'))
    .map((el) => ({
      el,
      place: {
        x: el.offsetLeft + host.clientLeft + el.offsetWidth / 2 - w / 2,
        y: el.offsetTop + host.clientTop + el.offsetHeight / 2 - h / 2,
        r: el.offsetWidth / 2,
      },
    }))
    .toSorted((a, b) => a.place.x - b.place.x)
    .slice(0, MAX_DROPLETS)
}

const told = new WeakMap<HTMLElement, string>()

/** Takes a droplet's rides off it again (its glass is gone). */
export function unride(el: HTMLElement): void {
  told.delete(el)
  for (const name of ['--glass-drop-x', '--glass-drop-size', '--glass-drop-out']) el.style.removeProperty(name)
}

/** Tells a droplet's own element where it is (`--glass-drop-x`, `--glass-drop-size`, `--glass-drop-out`), when that has changed. */
export function ride(el: HTMLElement, { dx, size, out }: Ride): void {
  const key = `${dx.toFixed(1)}|${size.toFixed(3)}|${out.toFixed(3)}`
  if (told.get(el) === key) return
  told.set(el, key)
  el.style.setProperty('--glass-drop-x', `${dx.toFixed(1)}px`)
  el.style.setProperty('--glass-drop-size', size.toFixed(3))
  el.style.setProperty('--glass-drop-out', out.toFixed(3))
}
