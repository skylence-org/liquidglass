/*!
 * The numbers and the motion of the reels are those of Liquid Glass UI's GlassDateReel
 * (github.com/bilalgursen/liquid-glass, ce60ac1: glass-date-reel.tsx, DATE_REEL), which took them
 * from a frame-by-frame recording of Arc UI's Date reel. MIT License, Copyright (c) 2026 Bilal
 * Abdullah Gürşen; full notice in switch-shader.ts.
 */

/**
 * One date reel's drum, drag, flick, settle and stretch, as plain state and arithmetic (no DOM).
 * date-reel-value.ts is what the reels show; date-reel.ts is the DOM.
 */

import { indexOf, land, mod, valueAt, type Spec } from './date-reel-value.ts'
import { stepSpring, type Spring } from './motion.ts'
import { rubberBand } from './pull.ts'

type Pace = { readonly omega: number; readonly zeta: number }

type Tuning = {
  row: number
  angle: number
  radius: number
  depth: number
  fade: number
  drag: number
  friction: number
  spring: Pace
  set: Pace
  stretch: { limit: number; resistance: number }
  wheel: number
  wheelSpring: Pace
  stagger: number
  intro: number
  reveal: { duration: number; ease: string; turn: number }
}

/**
 * The reels' geometry and motion, in rows (one row = `row` px). Measured on Arc UI's Date reel:
 * do not tune casually.
 *   angle    a row turns the drum this far (radians: 20°)
 *   radius   the drum's radius, in rows
 *   depth    how far the eye is, in radii (the perspective that narrows a row as it turns away)
 *   fade     a row's opacity is cos(angle)^fade
 *   drag     px the finger moves for one row
 *   friction a flick glides on with velocity × e^(−friction·t), and lands on the entry it reaches
 *   spring   a reel let go or stepped by a key settles on this spring
 *   set      a value set from outside turns the reels on this softer one
 *   stretch  past its first or last entry a reel follows the finger through rubberBand(d, limit, resistance)
 *   wheel    px of a wheel's deltaY for one row, followed on the stiffer `wheelSpring`
 *   stagger  seconds between two reels setting off together (the way in, a value set from outside)
 *   intro    rows each reel turns on its way in (one more for each reel after the first)
 *   reveal   the reels' fade on their way in: its length, its curve, and how long after its start the reel turns
 */
export const DATE_REEL: Tuning = {
  row: 36,
  angle: 0.3490658503988659,
  radius: 3.36,
  depth: 4,
  fade: 1.5,
  drag: 42,
  friction: 3,
  spring: { omega: 17.5, zeta: 1.04 },
  set: { omega: 12.75, zeta: 1.04 },
  stretch: { limit: 3, resistance: 0.5 },
  wheel: 60,
  wheelSpring: { omega: 52.5, zeta: 1.18 },
  stagger: 0.07,
  intro: 6,
  reveal: { duration: 0.36, ease: 'cubic-bezier(.22,1,.36,1)', turn: 0.12 },
}

/** Rows drawn on each side of the band: past 4, a row has turned away (its angle passes 90°). */
export const SIDE = 5
export const NODES = 11
/** The height of every reel: the drum's diameter. */
export const REEL_HEIGHT: number = 2 * DATE_REEL.radius * DATE_REEL.row

export type Motion = 'rest' | 'drag' | 'glide' | 'spring' | 'wheel'

export type Reel = {
  spec: Spec
  /** Position in entries (fractional while it turns; a cyclic reel's may leave 0…count, its names go round). */
  pos: number
  /** The entry the reel was last sent to (an index). */
  target: number
  /** The value the reel holds: what the value of the picker says (its last commit). */
  value: number
  motion: Motion
  spring: Spring
  pace: Pace
  /** Glide: the rate the remaining distance falls at (per second). */
  rate: number
  /** Seconds before its motion starts (a stagger). */
  wait: number
  /** The motion is the user's: commit the entry it lands on. */
  commit: boolean
  wheelTarget: number
  wheelIdle: number
}

export function makeReel(spec: Spec, value: number): Reel {
  const at = land(spec, indexOf(spec, value))
  return {
    spec,
    pos: at,
    target: at,
    value,
    motion: 'rest',
    spring: { x: at, v: 0 },
    pace: DATE_REEL.spring,
    rate: DATE_REEL.friction,
    wait: 0,
    commit: false,
    wheelTarget: at,
    wheelIdle: 0,
  }
}

export type Settle = { commit?: boolean; wait?: number; pace?: Pace }

/** Sends a reel to an entry (an index) on a spring, from where it is and as fast as it goes. */
export function settle(
  reel: Reel,
  target: number,
  { commit = false, wait = 0, pace = DATE_REEL.spring }: Settle = {},
): void {
  reel.target = target
  reel.pace = pace
  reel.commit = commit
  reel.wait = wait
  reel.motion = 'spring'
  reel.spring.x = reel.pos
}

/** The way a cyclic reel goes to a value: the shorter way round (an index, counted from where the reel is going). */
export function shorterWay(reel: Reel, value: number): number {
  const { spec } = reel
  const want = indexOf(spec, value)
  if (!spec.cyclic) return land(spec, want)
  const n = spec.count
  let d = mod(want - mod(reel.target, n), n)
  if (d > n / 2) d -= n
  return reel.target + d
}

/** The reel has landed: its position is kept small. Returns the value to commit, if the user turned it to a new one. */
function rest(reel: Reel): number | null {
  const { spec } = reel
  reel.motion = 'rest'
  reel.spring.v = 0
  if (spec.cyclic) {
    const wrapped = mod(reel.target, spec.count)
    reel.pos += wrapped - reel.target
    reel.target = wrapped
  }
  reel.spring.x = reel.pos
  if (!reel.commit) return null
  reel.commit = false
  const value = valueAt(spec, reel.target)
  return value === reel.value ? null : value
}

/** What a frame did to a reel: whether it still moves, and the value it landed on that the user chose. */
export type Step = { moving: boolean; landed: number | null }

const STILL: Step = { moving: false, landed: null }
const GOING: Step = { moving: true, landed: null }

/** The wheel's turn: a spring that follows the wheel, landing once the wheel has been still for 150 ms. */
function stepWheel(reel: Reel, dt: number): Step {
  reel.wheelIdle += dt
  if (reel.wheelIdle > 0.15) reel.wheelTarget = land(reel.spec, reel.wheelTarget)
  const moving = stepSpring(reel.spring, reel.wheelTarget, DATE_REEL.wheelSpring, dt)
  reel.pos = reel.spring.x
  if (moving || reel.wheelIdle <= 0.15) return GOING
  reel.target = reel.wheelTarget
  return { moving: false, landed: rest(reel) }
}

/** The wheel under reduced motion: it adds its turns up, the reel jumps to the nearest entry, and lands once the wheel stops. */
function stepWheelStill(reel: Reel, dt: number): Step {
  reel.wheelIdle += dt
  const stopped = reel.wheelIdle > 0.15
  if (stopped) reel.wheelTarget = land(reel.spec, reel.wheelTarget)
  reel.pos = land(reel.spec, reel.wheelTarget)
  if (!stopped) return GOING
  reel.target = reel.wheelTarget
  return { moving: false, landed: rest(reel) }
}

/** A flick's glide: the rest of the way falls by e^(−rate·t). */
function stepGlide(reel: Reel, dt: number): Step {
  const left = (reel.target - reel.pos) * Math.exp(-reel.rate * dt)
  reel.pos = reel.target - left
  reel.spring.v = reel.rate * left
  if (Math.abs(left) >= 0.002) return GOING
  reel.pos = reel.target
  return { moving: false, landed: rest(reel) }
}

/** Advances a reel by `dt` seconds. */
export function stepReel(reel: Reel, dt: number, reduced: boolean): Step {
  if (reel.motion === 'rest' || reel.motion === 'drag') return STILL
  if (reduced) {
    if (reel.motion === 'wheel') return stepWheelStill(reel, dt)
    reel.pos = reel.target
    reel.target = reel.pos
    return { moving: false, landed: rest(reel) }
  }
  if (reel.wait > 0) {
    reel.wait -= dt
    return GOING
  }
  if (reel.motion === 'glide') return stepGlide(reel, dt)
  if (reel.motion === 'wheel') return stepWheel(reel, dt)
  const moving = stepSpring(reel.spring, reel.target, reel.pace, dt)
  reel.pos = reel.spring.x
  return moving ? GOING : { moving, landed: rest(reel) }
}

/** The position of a reel dragged to `raw` entries: a reel that ends stretches past its ends on a rubber band. */
export function dragPosition(spec: Spec, raw: number): number {
  if (spec.cyclic) return raw
  const { limit, resistance } = DATE_REEL.stretch
  const last = spec.count - 1
  if (raw < 0) return -rubberBand(-raw, limit, resistance)
  return raw > last ? last + rubberBand(raw - last, limit, resistance) : raw
}

/**
 * A press let go at `v` entries a second. A flick glides on and slows by friction, landing on the entry it
 * reaches (the glide is reshaped a little so that it ends there exactly); anything else settles on the
 * nearest entry.
 */
export function release(reel: Reel, v: number): void {
  const { spec } = reel
  reel.spring.v = v
  const past = !spec.cyclic && (reel.pos < 0 || reel.pos > spec.count - 1)
  if (past || Math.abs(v) <= 0.5) {
    settle(reel, land(spec, reel.pos), { commit: true })
    return
  }
  const target = land(spec, reel.pos + v / DATE_REEL.friction)
  const rate = v / (target - reel.pos)
  if (rate > 1 && rate < 8) {
    Object.assign(reel, { target, rate, motion: 'glide', commit: true, wait: 0 })
    return
  }
  settle(reel, target, { commit: true })
  reel.spring.v = v
}

/** The wheel moves a reel by `rows` more entries, on the stiff spring; it lands once the wheel stops. */
export function wheel(reel: Reel, rows: number): void {
  if (reel.motion !== 'wheel') {
    reel.wheelTarget = reel.motion === 'rest' ? reel.target : reel.pos
    reel.spring.x = reel.pos
  }
  reel.motion = 'wheel'
  reel.commit = true
  reel.wait = 0
  reel.wheelIdle = 0
  reel.wheelTarget += rows
  if (!reel.spec.cyclic) reel.wheelTarget = Math.max(0, Math.min(reel.spec.count - 1, reel.wheelTarget))
}

/** The entries (as rows from the one at the band) a tap `y` px from the band's middle lands on: the drum is round. */
export function tapRows(y: number): number {
  const R = DATE_REEL.radius * DATE_REEL.row
  return Math.asin(Math.max(-1, Math.min(1, y / R))) / DATE_REEL.angle
}

/** The way in: a reel starts `DATE_REEL.intro` rows back (a reel that ends comes from its other end), `order` reels after the first. */
export function introFrom(reel: Reel, order: number): number {
  const { spec } = reel
  const to = reel.target
  const from = to - DATE_REEL.intro - order
  if (spec.cyclic || from >= 0) return from
  const past = to + DATE_REEL.intro + order
  if (past < spec.count) return past
  return to === 0 ? Math.min(spec.count - 1, 1) : 0
}

/** How a row of the drum `off` entries from the band looks: up and down a circle, narrowed by perspective, faded as it turns away. */
export function rowLook(off: number): { visible: boolean; transform: string; opacity: string } {
  const { row, angle, radius, depth, fade } = DATE_REEL
  const R = radius * row
  const D = depth * R
  const theta = off * angle
  const visible = Math.abs(theta) < Math.PI / 2 - 1e-3
  if (!visible) return { visible, transform: 'scale(0)', opacity: '0' }
  const cos = Math.cos(theta)
  const p = D / (D + R * (1 - cos))
  const move = (R * Math.sin(theta)).toFixed(2)
  return {
    visible,
    transform: `translate3d(0px, ${move}px, 0px) scale(${p.toFixed(4)}, ${(p * cos).toFixed(4)})`,
    opacity: (cos ** fade).toFixed(3),
  }
}
