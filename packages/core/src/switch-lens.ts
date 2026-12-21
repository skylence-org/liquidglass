/*!
 * Ported from Liquid Glass UI's Switch and the renderer of its controls
 * (github.com/bilalgursen/liquid-glass, ce60ac1: controls/Switch.tsx, controls/glass/runtime.ts,
 * physics.ts, draw.ts and tokens.ts). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full
 * notice in switch-shader.ts.
 */

/**
 * A switch's knob, as plain state and arithmetic (no DOM): its springs and its lens, the knob
 * morphed from a frosted pill at rest into a clear lens under a press. Every number is theirs.
 * Lengths are in design units (a 60-unit-tall track) unless they say otherwise.
 */

import { clamp, lerp, stepSpring, type Spring } from './motion.ts'
import { PRESS_DEFAULTS, pressSpring, type PressOptions } from './press-spring.ts'

export type SwitchSize = 'sm' | 'md' | 'lg'

/** A 60-unit-tall track with a 51-unit frosted knob (iOS proportions). */
export const TRACK: { w: number; h: number } = { w: 137, h: 60 }
export const KNOB: { w: number; h: number } = { w: 81, h: 51 }
const PAD = (TRACK.h - KNOB.h) / 2
/** The room the canvas keeps around the track, for the swollen lens and its shadow. */
export const MARGIN: { x: number; top: number; bottom: number } = { x: 60, top: 50, bottom: 130 }
/** How far the knob's centre goes, off to on. */
export const TRAVEL: number = TRACK.w - KNOB.w - PAD * 2
/** The track's height in CSS px. */
export const HEIGHTS: Record<SwitchSize, number> = { sm: 22, md: 28, lg: 36 }
/** A flick: let go while the knob still moves at least `speed` px per ms (over the last `window` ms), and it goes the way it was flicked. */
export const FLICK: { speed: number; window: number } = { speed: 0.11, window: 80 }
/** The springs: the knob dragged, and the knob let go (its bounce: 1 - zeta). The press is pressSpring's. */
const DRAGGED = { omega: 40, zeta: 1 }
const KNOB_OMEGA = 15

export type SwitchOptions = {
  /** The pressed lens's size, as a share of the resting knob's. Default 1.55. */
  lensScale: number
  /** How far the pressed lens's edge reads into it, in design units. Default 26. */
  refraction: number
  /** How much the knob bounces when let go (0 none, kept below 0.9). Default 0.3. */
  knobBounce: number
  /** How fast the press arrives, in rad/s. Default 16. */
  pressSpeed: number
  /** How much the press overshoots, 0 (none) to 1. Default 0.4. */
  pressBounce: number
}

export type GlassSwitchOptions = {
  /** The track's height: `sm` 22, `md` 28 (the default) or `lg` 36 px. */
  size?: SwitchSize | undefined
  /** The track's colour while on: a hex, rgb() or named colour, not a CSS variable. Default the kit's blue, #3291FF. */
  color?: string | undefined
  /** The pressed lens's size, as a share of the resting knob's. Default 1.55. */
  lensScale?: number | undefined
  /** How far the pressed lens's edge reads into it, in units of 1/60 of the track's height. Default 26. */
  refraction?: number | undefined
  /** How much the knob bounces when it lands, 0 (none) to 0.9. Default 0.3. */
  knobBounce?: number | undefined
  /** How fast the press arrives, in rad/s (a larger number is quicker), as on the slider. Default 16. */
  pressSpeed?: number | undefined
  /** How much the press overshoots before it settles, 0 (none) to 1, as on the slider. Default 0.4. */
  pressBounce?: number | undefined
  /** The highest tier to use: `webgl2` (the default) or `css`. */
  tier?: 'css' | 'webgl2' | undefined
}

export const DEFAULTS: SwitchOptions = { lensScale: 1.55, refraction: 26, knobBounce: 0.3, ...PRESS_DEFAULTS }

/** Where the knob is (0 off, 1 on), how far it is pressed, whether a pointer holds it, and where a drag holds it (null: none). */
export type SwitchState = { pos: Spring; press: Spring; pressed: boolean; dragPos: number | null }

export function switchState(on: boolean): SwitchState {
  return { pos: { x: on ? 1 : 0, v: 0 }, press: { x: 0, v: 0 }, pressed: false, dragPos: null }
}

/** Advances the knob by `dt` seconds toward `on` (or the drag), its press on the spring `press` names (pressSpeed, pressBounce). True while it moves. */
export function stepSwitch(
  s: SwitchState,
  on: boolean,
  dt: number,
  reduced: boolean,
  knobBounce: number,
  press: PressOptions = PRESS_DEFAULTS,
): boolean {
  const target = s.dragPos ?? (on ? 1 : 0)
  if (reduced) {
    s.pos = { x: target, v: 0 }
    s.press = { x: s.pressed ? 1 : 0, v: 0 }
    return false
  }
  // The knob swells into the clear lens while it crosses the track, then settles.
  const travelling = s.dragPos === null && Math.abs(s.pos.x - target) > 0.08
  const a =
    s.dragPos === null
      ? stepSpring(s.pos, target, { omega: KNOB_OMEGA, zeta: 1 - clamp(knobBounce, 0, 0.9) }, dt)
      : stepSpring(s.pos, target, DRAGGED, dt)
  const b = stepSpring(s.press, s.pressed || travelling ? 1 : 0, pressSpring(press), dt)
  return a || b
}

/** The optics of their hero slider (params.ts), designed for a 120-unit lens. */
type Optics = {
  refraction: number
  restRefraction: number
  bevelWidth: number
  cornerRadius: number
  magnification: number
  dispersion: number
  blurCenter: number
  blurEdge: number
  frostBlur: number
  rimIntensity: number
  topReflection: number
  innerShading: number
  causticStrength: number
  shadowOpacity: number
  shadowSoftness: number
  shadowOffset: number
}

const SLIDER: Optics = {
  refraction: 37,
  restRefraction: 6,
  bevelWidth: 62,
  cornerRadius: 126,
  magnification: 0,
  dispersion: 0.12,
  blurCenter: 0.35,
  blurEdge: 2.2,
  frostBlur: 4,
  rimIntensity: 0.55,
  topReflection: 0.3,
  innerShading: 0.1,
  causticStrength: 0.08,
  shadowOpacity: 0.12,
  shadowSoftness: 34,
  shadowOffset: 22,
}

/** The lens on a frame: the knob, morphed from a small frosted pill at rest to a big clear lens under a press. */
export type Lens = {
  x: number
  y: number
  hx: number
  hy: number
  radius: number
  bevel: number
  refract: number
  mag: number
  disp: number
  blurCenter: number
  blurEdge: number
  frost: number
  rim: number
  caustic: number
  inner: number
  topRefl: number
  shadowOpacity: number
  shadowSoftness: number
  shadowOffset: number
}

/** The knob's lens (their pressedLens over the slider's optics, scaled to the knob). */
export function lensOf(s: SwitchState, options: SwitchOptions): Lens {
  const k = (KNOB.h * options.lensScale) / 120
  const o: Optics = {
    ...SLIDER,
    refraction: options.refraction,
    restRefraction: SLIDER.restRefraction * k,
    bevelWidth: SLIDER.bevelWidth * k,
    shadowSoftness: SLIDER.shadowSoftness * k,
    shadowOffset: SLIDER.shadowOffset * k,
    cornerRadius: 999,
  }
  const lens = { w: KNOB.w * options.lensScale, h: KNOB.h * options.lensScale }
  const press = s.press.x
  const p = Math.max(-0.12, Math.min(1.15, press))
  const pc = clamp(press)
  const hx = lerp(KNOB.w / 2, lens.w / 2, p)
  const hy = lerp(KNOB.h / 2, lens.h / 2, p)
  // The resting knob is fully frosted.
  const frost = 1 - pc
  const clear = 1 - frost
  return {
    x: MARGIN.x + PAD + KNOB.w / 2 + s.pos.x * TRAVEL,
    y: MARGIN.top + TRACK.h / 2,
    hx,
    hy,
    radius: Math.min(lerp(KNOB.h / 2, o.cornerRadius, pc), Math.min(hx, hy) - 1),
    bevel: Math.max(lerp(KNOB.h * 0.42, o.bevelWidth, pc), 2),
    refract: lerp(o.restRefraction, o.refraction, pc) * lerp(0.06, 1, clear),
    mag: o.magnification * pc,
    disp: o.dispersion * clear,
    blurCenter: lerp(o.blurCenter, o.frostBlur, frost),
    blurEdge: lerp(o.blurEdge, o.frostBlur, frost),
    frost,
    rim: o.rimIntensity * lerp(0.04, 1, clear),
    caustic: o.causticStrength * clear,
    // A fully frosted (white) pill is flat: no inner shading bands or top dimming.
    inner: o.innerShading * clear,
    topRefl: o.topReflection * clear,
    // Only clear glass casts a shadow; a frosted pill sits flat.
    shadowOpacity: o.shadowOpacity * lerp(0.55, 1, pc) * clear,
    shadowSoftness: o.shadowSoftness * lerp(0.6, 1, pc),
    shadowOffset: o.shadowOffset * lerp(0.5, 1, pc),
  }
}
