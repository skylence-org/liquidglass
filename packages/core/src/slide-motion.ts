/*!
 * The motion of Liquid Glass UI's GlassSlideToConfirm (github.com/bilalgursen/liquid-glass, ce60ac1:
 * glass-slide-to-confirm.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * switch-shader.ts. Every number is theirs.
 */

/**
 * The thumb, the track and the marks of a slide to confirm, as plain springs and arithmetic: no DOM,
 * no clock. `stepSlide` advances them by one frame; `frameOf` works out what that frame looks like
 * (slide.ts writes it). Lengths are CSS px unless they say otherwise.
 */

import { stepSpring, type Spring } from './motion.ts'

export type SlideState = 'idle' | 'pending' | 'success'
/** What moves the thumb: nothing, a finger, a held Space or Enter, or the arrow keys. */
export type SlideInput = 'none' | 'drag' | 'hold' | 'keys'

/** A flick confirms too: let go moving forward at least `speed` px per ms (over the last `window` ms), past `from` of the way. */
export const FLICK = { speed: 0.6, from: 0.5, window: 80 }
/** The lens swells evenly while it is held or travels, so the thumb stays round. */
export const SWELL = 0.12
/** The fill's tail follows the thumb about 90 ms behind and overshoots it by a hair as it lands. */
const TAIL = { omega: 17, zeta: 0.8 }
const MEMBRANE = { omega: 24, zeta: 0.32 }
/** Holding Space or Enter glides the thumb to the end in this many seconds. */
export const HOLD_SECONDS = 0.9
/** Once confirmed, the spinner takes the chevron's place when the track is this far drawn in. */
const SPIN_AT = 0.6
const SPIN = { omega: 18, zeta: 1 }
/** On a success the white disc dissolves into the fill's colour, and the chevron's three points travel to the check's. */
const DISSOLVE = { omega: 40, zeta: 1 }
const MORPH = { omega: 20, zeta: 1 }
/** A custom icon cannot bend into the check: the two swap in place instead. */
const SWAP = { omega: 30, zeta: 1 }
/** Opening again, the dissolved disc stays until the track is this far drawn in, and the thumb waits at the end until it is this close to open. */
const REFORM = 0.75
export const REOPEN = 0.09
const POP_KICK_X = 29
const POP_KICK_Y = 18.7
/** Confirmed, the thumb's clear glass turns white (and back again) on this spring. */
const WHITEN = { omega: 24, zeta: 1 }
/** The track counts as drawn in around the thumb from here on (0-1 of the way): a success shows only then. */
const DRAWN = 0.99
/** The track draws into the thumb, and opens out of it again, in one glide that does not rebound. */
const DRAW = { omega: 13.4, zeta: 1 }
/** Once the track is open again the thumb flies home, quicker than an early release springs back. */
const HOME = { omega: 22, zeta: 0.75 }
/** The thumb's own springs: following a finger, sliding back, the lens opening, the pop's two. */
const DRAG = { omega: 40, zeta: 0.999 }
const SLIDE = { omega: 14, zeta: 0.75 }
const PRESS = { omega: 16, zeta: 0.6 }
const HOVER_X = { omega: 17, zeta: 0.42 }
const HOVER_Y = { omega: 12, zeta: 0.34 }
/** A nudge: the thumb's speed, in thumb widths per second. */
export const NUDGE = 8

const spring = (x = 0): Spring => ({ x, v: 0 })

/** Where everything is: the thumb and its tail, the membrane, the track's draw-in, the marks, the pop. */
export type Slide = {
  x: Spring
  tail: Spring
  swell: Spring
  press: Spring
  /** What the thumb rests as: 0 = clear glass (idle), 1 = white (the action is running or done). */
  white: Spring
  collapse: Spring
  spin: Spring
  dissolve: Spring
  morph: Spring
  swap: Spring
  popX: Spring
  popY: Spring
  /** The thumb's home is the end: the action is running or done. */
  locked: boolean
  /** The thumb has reached the end and the action has started. */
  arrived: boolean
  /** The track opens first, the thumb waits at the end. */
  reopening: boolean
  /** The thumb is flying home after the track opened again. */
  homing: boolean
  /** The check's swell has been given for this success. */
  greeted: boolean
  /** How far Space or Enter has glided the thumb (0 to 1). */
  hold: number
  /** The lens is clear: the thumb is followed, or is still far from where it goes. */
  open: boolean
}

/** A slide in this state: at the start, or (a state that already ran) locked at the end. */
export function newSlide(state: SlideState): Slide {
  const done = state !== 'idle'
  return {
    x: spring(),
    tail: spring(),
    swell: spring(),
    press: spring(),
    white: spring(done ? 1 : 0),
    collapse: spring(done ? 1 : 0),
    spin: spring(),
    dissolve: spring(),
    morph: spring(),
    swap: spring(),
    popX: spring(),
    popY: spring(),
    locked: done,
    arrived: done,
    reopening: false,
    homing: false,
    greeted: state === 'success',
    hold: 0,
    open: false,
  }
}

/** The track as measured. */
export type Geometry = {
  /** The track's width and height, the thumb's diameter and inset, the thumb's travel. */
  width: number
  height: number
  d: number
  pad: number
  travel: number
  /** How far the track's bed reaches above the track, and the fill's rim above the thumb. */
  margin: number
  rim: number
}

export function geometryOf(width: number, height: number, d: number, margin: number, rim: number): Geometry {
  return { width, height, d, pad: (height - d) / 2, travel: Math.max(1, width - height), margin, rim }
}

/** What the gesture says on this frame. */
export type Drive = {
  input: SlideInput
  /** The finger's place along the travel (px from the start), and the arrow keys' (0 to 1). */
  dragGoal: number
  keyValue: number
  state: SlideState
  /** The glass lens is on: its press spring runs. */
  lensOn: boolean
  /** The slide's custom icon swaps with the check instead of bending. */
  custom: boolean
  /** The fill is drawn (false: a bare track). */
  fill: boolean
}

/** What a step did that the caller acts on. */
export type Stepped = { moving: boolean; arrived: boolean; freed: boolean; kicked: boolean; held: boolean }

/** The thumb's goal this frame, in px from the start. */
function goalOf(s: Slide, g: Geometry, drive: Drive, dt: number): number {
  if (drive.input === 'drag') {
    // The finger may pass the start: the thumb follows it there ever less. It never passes the end.
    return drive.dragGoal < 0
      ? (g.pad * drive.dragGoal) / (g.d / 2 - drive.dragGoal)
      : Math.min(drive.dragGoal, g.travel)
  }
  if (drive.input === 'keys') return drive.keyValue * g.travel
  if (drive.input === 'hold') {
    // (Held with reduced motion too: a tap is not a confirmation, and the thumb steps along instead of gliding.)
    s.hold = Math.min(1, s.hold + dt / HOLD_SECONDS)
    return s.hold * g.travel
  }
  return s.locked ? g.travel : 0
}

/** One step of the thumb, its tail, its lens and the membrane. True while any moves. */
function stepThumb(s: Slide, g: Geometry, drive: Drive, goal: number, dt: number, still: boolean): boolean {
  if (still) {
    s.x.x = s.tail.x = goal
    s.x.v = s.tail.v = s.swell.x = s.swell.v = s.white.v = 0
    s.white.x = s.locked ? 1 : 0
    return false
  }
  const following = drive.input === 'drag' || drive.input === 'hold'
  if (drive.input !== 'none') s.homing = false
  const a = stepSpring(s.x, goal, following ? DRAG : s.homing ? HOME : SLIDE, dt)
  if (!a) s.homing = false
  // The lens stays clear until it is within 6 % of the thumb's width from its target.
  const open = drive.lensOn && (following || Math.abs(s.x.x - goal) > g.d * 0.06)
  s.open = open
  const b = drive.lensOn && stepSpring(s.press, open ? 1 : 0, PRESS, dt)
  const c = stepSpring(s.tail, s.x.x, TAIL, dt)
  const e = stepSpring(s.swell, following ? 1 : 0, MEMBRANE, dt)
  const f = stepSpring(s.white, s.locked ? 1 : 0, WHITEN, dt)
  return a || b || c || e || f
}

/** One step of the marks: the spinner, the disc dissolving, chevron to check, the pop. */
function stepMarks(s: Slide, drive: Drive, dt: number, still: boolean): { moving: boolean; kicked: boolean } {
  const now = drive.state
  // A success shows once the track has drawn in around the thumb, however soon it came.
  const confirmed = now === 'success' && drive.input === 'none' && s.collapse.x > DRAWN
  // The check's first frame kicks the swell, once per success.
  const kicked = confirmed && !s.greeted && !still
  if (kicked) {
    s.popX.v += POP_KICK_X
    s.popY.v += POP_KICK_Y
  }
  s.greeted = confirmed
  const spinGoal = now === 'pending' && s.collapse.x > SPIN_AT ? 1 : 0
  // Opening again, the disc forms back once the track has let go of the thumb.
  const dissolveGoal = confirmed || (now !== 'success' && s.dissolve.x > 0.5 && s.collapse.x > REFORM) ? 1 : 0
  const morphGoal = confirmed ? 1 : 0
  if (still) {
    s.spin.x = spinGoal
    s.dissolve.x = s.swap.x = dissolveGoal
    s.morph.x = morphGoal
    s.popX.x = s.popY.x = 0
    s.spin.v = s.dissolve.v = s.morph.v = s.swap.v = s.popX.v = s.popY.v = 0
    return { moving: false, kicked }
  }
  const moving = [
    stepSpring(s.spin, spinGoal, spinGoal ? SPIN : DISSOLVE, dt),
    stepSpring(s.dissolve, dissolveGoal, DISSOLVE, dt),
    stepSpring(s.morph, morphGoal, MORPH, dt),
    // The default chevron bends into the check as the disc dissolves; a custom icon swaps with it at its own pace.
    stepSpring(s.swap, dissolveGoal, drive.custom ? SWAP : DISSOLVE, dt),
    stepSpring(s.popX, 0, HOVER_X, dt),
    stepSpring(s.popY, 0, HOVER_Y, dt),
  ]
  return { moving: moving.includes(true), kicked }
}

/**
 * Advances everything by `dt` seconds. `still`: reduced motion, where every spring is at its goal at
 * once. The caller starts the action when `arrived`, and flies the thumb home when `freed`.
 */
export function stepSlide(s: Slide, g: Geometry, drive: Drive, dt: number, still: boolean): Stepped {
  const goal = goalOf(s, g, drive, dt)
  const held = drive.input === 'hold' && s.hold >= 1
  // Held all the way, the thumb is let go at the end in this very frame: it is not followed any more.
  if (held) s.locked = true
  const now = held ? { ...drive, input: 'none' as const } : drive
  const moving = stepThumb(s, g, now, goal, dt, still)
  // The thumb reached the end: the action starts and the track draws into the thumb.
  const arrived = s.locked && !s.arrived && !s.reopening && Math.abs(s.x.x - g.travel) <= g.d * 0.06
  if (arrived) s.arrived = true
  const target = s.arrived ? 1 : 0
  let closing = false
  if (still) {
    s.collapse.x = target
    s.collapse.v = 0
  } else closing = stepSpring(s.collapse, target, DRAW, dt)
  // The track is open again: the thumb goes home.
  let freed = false
  if (s.reopening && s.collapse.x <= REOPEN) {
    s.reopening = s.locked = false
    freed = s.homing = true
  }
  const marks = stepMarks(s, now, dt, still)
  return {
    moving: moving || closing || marks.moving || freed || now.input === 'hold',
    arrived,
    freed,
    kicked: marks.kicked,
    held,
  }
}
