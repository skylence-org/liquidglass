/*!
 * The springs, the swell of a hover and a press, and the light of a press below are ported from
 * Liquid Glass UI's engine and GlassLayer (github.com/bilalgursen/liquid-glass, ce60ac1). MIT
 * License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts. Its light
 * under a press (LIGHT) and the numbers of that light are, by its own account, those of Glass HQ's
 * liquid-glass 0.0.2 (github.com/Glass-HQ/liquid-glass), MIT License.
 */

import { Pulse, PULSE } from './pulse.ts'
/**
 * Interactive glass: what a hover and a press do to Liquid Glass UI's button glass, as plain state
 * and arithmetic (no DOM). The glass swells under a hover with width and height on springs that
 * bounce out of phase, grows more under a press, and a press lets light in where it lands (GLOW)
 * on top of a soft white light that stays while the press is held (LIGHT). No light follows a
 * pointer that only rests on the glass. What the state looks like on a frame is pose.ts's.
 */

/** A damped spring: where it is and how fast it moves. */
export type Spring = { x: number; v: number }

/** Advances a damped spring by `dt` seconds. `omega` is its speed (rad/s), `zeta` its damping ratio (< 1 bounces). True while it moves. */
export function stepSpring(
  s: Spring,
  target: number,
  { omega, zeta }: { readonly omega: number; readonly zeta: number },
  dt: number,
): boolean {
  const d = s.x - target
  if (zeta > 0.9995) {
    const b = s.v + omega * d
    const e = Math.exp(-omega * dt)
    s.x = target + (d + b * dt) * e
    s.v = (s.v - omega * b * dt) * e
  } else {
    const wd = omega * Math.sqrt(1 - zeta * zeta)
    const b = (s.v + zeta * omega * d) / wd
    const e = Math.exp(-zeta * omega * dt)
    const cos = Math.cos(wd * dt)
    const sin = Math.sin(wd * dt)
    const x = (d * cos + b * sin) * e
    s.x = target + x
    s.v = e * wd * (b * cos - d * sin) - zeta * omega * x
  }
  // Thresholds scale with the target so pixel springs do not idle on an invisible tail.
  const scale = Math.max(1, Math.abs(target))
  const settled = Math.abs(s.x - target) < 5e-4 * scale && Math.abs(s.v) < 0.005 * scale
  if (settled) {
    s.x = target
    s.v = 0
  }
  return !settled
}

/** The springs of the swell. Hover width and height bounce out of phase: the glass wobbles like a drop. */
const SPRINGS = {
  press: { omega: 16, zeta: 0.6 },
  hoverX: { omega: 17, zeta: 0.42 },
  hoverY: { omega: 12, zeta: 0.34 },
} as const

/** How much a press and a hover grow the glass (its host's CSS scale), at most MAX_GROW_PX each side. */
export const PRESS_SCALE = 1.08
const HOVER_SCALE = 1.04
/** A hover also swells the glass inside its host by this much of its height. */
export const HOVER_GROW = 0.08
const MAX_GROW_PX = 6

/**
 * GLOW: a press lets light into a button where it lands. It brightens what is there, keeping its
 * colour. `amount` at the centre, adding up over presses that land before the last has faded, to
 * `stack` presses at most. Its reach at first and how much further it spreads as it fades (× the
 * glass's height). It holds for `hold` seconds at least, comes up at `riseSpeed`, fades at
 * `fadeSpeed` and spreads at `spreadSpeed` (springs). These are for wider glass; GLOW_SMALL for small.
 */
const GLOW = {
  amount: 3.55,
  stack: 3,
  reach: 1.65,
  spread: 3,
  hold: 0.2,
  riseSpeed: 60,
  fadeSpeed: 5.5,
  spreadSpeed: 5,
}
const GLOW_SMALL: typeof GLOW = { ...GLOW, reach: 0.7, spread: 0.7, riseSpeed: 24 }

/**
 * LIGHT: white laid over the glass under a press, strongest where it landed and falling off evenly
 * to nothing at its radius (`size` × the glass's longer side, between `sizeMin` and `sizeMax` px).
 * `strength` on a light page, `strengthDark` on a dark one. It comes up in about `rise` seconds,
 * overshooting a little (`riseBounce`), and sinks back in `fade` seconds once the press ends.
 */
export const LIGHT = {
  strength: 0.3,
  strengthDark: 0.16,
  size: 0.9,
  sizeMin: 36,
  sizeMax: 180,
  rise: 0.24,
  riseBounce: 0.2,
  fade: 0.42,
}

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
export const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v))
export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** The flash of a press (GLOW): how bright, how far spread, where it landed, how long it holds. */
type Flash = {
  glow: Spring
  spread: Spring
  /** Where it landed, from the glass's centre on screen (px). */
  x: number
  y: number
  hold: number
  level: number
  /** How small the glass is: 0 takes GLOW, 1 GLOW_SMALL, in between a blend. */
  small: number
  height: number
  /** A pointer holds it (its id), or none (-1). */
  by: number
  key: boolean
}

/** The light under a press (LIGHT): how bright, where it began and what holds it. */
type Light = { glow: Spring; x: number; y: number; press: boolean; key: boolean }

export function tuneOf(small: number): typeof GLOW {
  if (small <= 0) return GLOW
  if (small >= 1) return GLOW_SMALL
  // (The two sets differ in these alone.)
  return {
    ...GLOW,
    reach: lerp(GLOW.reach, GLOW_SMALL.reach, small),
    spread: lerp(GLOW.spread, GLOW_SMALL.spread, small),
    riseSpeed: lerp(GLOW.riseSpeed, GLOW_SMALL.riseSpeed, small),
  }
}

/**
 * The state of one interactive glass. A frame steps it (`step`), then reads its body (`bodyOf` in
 * pose.ts), tells it about a press that has come onto it (`lightAt`), and reads its pose
 * (`poseOf`): Liquid Glass UI's order, in which the light under a press starts a frame after the
 * press's flash.
 */
export class Motion {
  hovered = false
  pressed = false
  /** A pointer holds the glass to pull it (pull.ts): it stays pressed while held, outside the glass too. */
  held = false
  /** It is the trigger of an open popup, held still: it neither swells nor grows (interaction.ts, `holdStill`). */
  anchored = false
  readonly press: Spring = { x: 0, v: 0 }
  readonly growX: Spring = { x: 0, v: 0 }
  readonly growY: Spring = { x: 0, v: 0 }
  /** The CSS scale of the host. */
  readonly scale: Spring = { x: 1, v: 0 }
  readonly flash: Flash = {
    glow: { x: 0, v: 0 },
    spread: { x: 0, v: 0 },
    x: 0,
    y: 0,
    hold: 0,
    level: 0,
    small: 0,
    height: 0,
    by: -1,
    key: false,
  }
  readonly light: Light = { glow: { x: 0, v: 0 }, x: 0, y: 0, press: false, key: false }
  readonly pulse: Pulse = new Pulse()
  /** Seconds left of a nod: the swell of a hover alone, for a droplet that splits off or melts in. */
  nod = 0

  /**
   * Advances the swell and both lights by `dt` seconds, for glass `width` px wide. Under reduced
   * motion (`still`) the swell and the flash stay off and the light under a press goes on and off
   * at once. True while anything still changes.
   */
  step(dt: number, width: number, still: boolean): boolean {
    const swelling = this.#swell(dt, width, still)
    const lit = this.#stepLight(dt, still)
    const flashing = this.#stepFlash(dt, still)
    return swelling || lit || flashing
  }

  /**
   * A press lands on the glass, `x` and `y` px from its centre on screen, within `halfWidth` and
   * `halfHeight` (the glass on screen): its flash starts there. `width` and `height` are the
   * glass's own (its layout size). `pointer` holds it until `release`; -1 is a key, held until
   * `releaseKeys`; less (pulse.ts's NOBODY): nobody holds it. Presses that land before the last has faded add up.
   * `share`: how much of a button's flash it is.
   */
  flashAt(
    x: number,
    y: number,
    box: { halfWidth: number; halfHeight: number; width: number; height: number },
    pointer: number,
    share = 1,
  ): void {
    const f = this.flash
    // A light that is still bright keeps spreading from where it is: only a fresh one starts small.
    if (f.glow.x < 0.08) f.spread.x = f.spread.v = 0
    f.x = clamp(x, -box.halfWidth, box.halfWidth)
    f.y = clamp(y, -box.halfHeight, box.halfHeight)
    f.height = box.height
    f.small = 1 - smooth(2, 2.4, box.width / Math.max(f.height, 1))
    const tune = tuneOf(f.small)
    f.level = Math.min(Math.max(f.glow.x, 0) + share, tune.stack * share)
    f.hold = tune.hold
    if (pointer === -1) f.key = true
    else if (pointer >= 0) f.by = pointer
  }

  /** The pointer that held the flash lets go. */
  release(pointer: number): void {
    if (this.flash.by === pointer) this.flash.by = -1
  }

  /** The light under a press comes on at this point, px from the glass's centre on screen (once per press). */
  lightAt(x: number, y: number): void {
    this.light.press = true
    this.light.x = x
    this.light.y = y
  }

  /**
   * The glass swells once, as under a hover and no more (a pulse is a press too): a droplet splitting off or melting in.
   * Hovered, the hover swell is at rest already, so its springs are pushed instead.
   */
  playNod(): void {
    if (this.hovered) {
      this.growX.v += PULSE.kick.x
      this.growY.v += PULSE.kick.y
    } else this.nod = PULSE.hold
  }

  /** A key (Space or Enter) holds the light at the glass's centre. */
  lightKey(): void {
    if (!this.light.key && !this.light.press) {
      this.light.x = 0
      this.light.y = 0
    }
    this.light.key = true
  }

  /** Keys are up, or focus has gone: what they held lets go. */
  releaseKeys(): void {
    this.flash.key = false
    this.light.key = false
  }

  #swell(dt: number, width: number, still: boolean): boolean {
    const greeting = this.pulse.tick(dt, still, this.hovered)
    const nodding = this.nod > 0
    this.nod = still ? 0 : Math.max(0, this.nod - dt)
    if (still) {
      this.press.x = this.growX.x = this.growY.x = this.press.v = this.growX.v = this.growY.v = 0
      this.scale.x = 1
      this.scale.v = 0
      return false
    }
    const hov = !this.anchored && (this.hovered || greeting || nodding) ? 1 : 0
    const most = maxScale(width)
    const down = !this.anchored && (this.pressed || this.held || greeting)
    const target = down ? Math.min(PRESS_SCALE, most) : hov ? Math.min(HOVER_SCALE, most) : 1
    const a = stepSpring(this.press, down ? 1 : 0, SPRINGS.press, dt)
    const b = stepSpring(this.growX, hov, SPRINGS.hoverX, dt)
    const c = stepSpring(this.growY, hov, SPRINGS.hoverY, dt)
    const d = stepSpring(this.scale, target, SPRINGS.press, dt)
    const e = this.pulse.follow(dt, greeting, hov)
    return a || b || c || d || e || nodding
  }

  #stepLight(dt: number, still: boolean): boolean {
    const s = this.light
    const held = s.press || s.key
    const target = held ? 1 : 0
    if (still) {
      const changed = s.glow.x !== target
      s.glow.x = target
      s.glow.v = 0
      return changed
    }
    return stepSpring(
      s.glow,
      target,
      held
        ? { omega: (2 * Math.PI) / LIGHT.rise, zeta: clamp(1 - LIGHT.riseBounce, 0.05, 1) }
        : { omega: (2 * Math.PI) / LIGHT.fade, zeta: 1 },
      dt,
    )
  }

  #stepFlash(dt: number, still: boolean): boolean {
    const f = this.flash
    if (still) {
      const changed = f.glow.x !== 0
      f.glow.x = f.glow.v = f.spread.x = f.spread.v = f.hold = 0
      return changed
    }
    const lit = f.by !== -1 || f.key || f.hold > 0
    const holding = f.hold > 0
    f.hold = Math.max(0, f.hold - dt)
    const tune = tuneOf(f.small)
    const a = stepSpring(f.glow, lit ? f.level : 0, { omega: lit ? tune.riseSpeed : tune.fadeSpeed, zeta: 1 }, dt)
    const b = stepSpring(f.spread, lit || f.glow.x > 0.004 ? 1 : 0, { omega: tune.spreadSpeed, zeta: 1 }, dt)
    // A press held still changes nothing: the loop rests until the hold runs out or the press ends.
    return holding || a || (b && f.glow.x > 0.004)
  }
}

/** The largest scale that grows glass this wide by MAX_GROW_PX each side. */
export function maxScale(width: number): number {
  return 1 + (2 * MAX_GROW_PX) / Math.max(width, 1)
}
