/*!
 * Ported from Liquid Glass UI's RangeSlider and the renderer of its controls
 * (github.com/bilalgursen/liquid-glass, ce60ac1: controls/RangeSlider.tsx, controls/glass/physics.ts
 * and draw.ts). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * switch-shader.ts.
 */

/**
 * A slider's thumb, as plain state and arithmetic: its springs, its squash and stretch, and its
 * lens, a frosted pill at rest that swells into a clear lens under a press and leads the value a
 * little while it is held; and the canvas and track it is drawn over. Every number is theirs.
 * Lengths are in design units (a 32-unit-tall track) unless they say otherwise. The lens block is
 * a switch's (switch-look.ts).
 */

import { clamp, lerp, stepSpring, type Spring } from './motion.ts'
import { PRESS_DEFAULTS, pressSpring, type PressOptions } from './press-spring.ts'
import type { Lens } from './switch-lens.ts'
import { pill } from './switch-look.ts'

export type SliderSize = 'sm' | 'md' | 'lg' | 'xl'

/** The track's height, the lens held and the thumb at rest (their hero slider's design units). */
export const TRACK = 32
const LENS = { w: 245, h: 120 }
const REST = { w: 132, h: 68 }
/** How far the held lens leads the value, against the way it fills. */
const PRESS_LEAD = 22
/** The smallest `lensScale`: a held lens as tall as the thumb at rest. */
const MIN_LENS = REST.h / LENS.h
/** The room the canvas keeps around the track, for the swollen lens and its shadow. */
export const MARGIN: { x: number; top: number; bottom: number } = { x: 80, top: 80, bottom: 220 }
/** The track's height in CSS px. */
export const HEIGHTS: Record<SliderSize, number> = { sm: 8, md: 12, lg: 18, xl: 26 }
/** How fast the thumb follows the value, and how much its speed stretches it. */
const SMOOTHING = 30
const STRETCH = 3

export type SliderOptions = {
  /** At rest: 1 a flat white pill, 0 clear glass. Held, it is always clear glass. Default 1. */
  restFrost: number
  /** The held lens's size, 1 (the full lens) down to 0.57 (no taller than the thumb at rest). Default 1. */
  lensScale: number
  /** How far the held lens's edge reads into it, in design units. Default 37. */
  refraction: number
  /** How fast the press spring arrives, in rad/s. Default 16. */
  pressSpeed: number
  /** How much the press overshoots, 0 (none) to 1. Default 0.4. */
  pressBounce: number
}

export type GlassSliderOptions = {
  /** The track's height: `sm` 8, `md` 12 (the default), `lg` 18 or `xl` 26 px. */
  size?: SliderSize | undefined
  /** The filled part of the track: a hex, rgb() or named colour, not a CSS variable. Default the kit's blue, #3291FF. */
  color?: string | undefined
  /** At rest: 1 (the default) a flat white pill, 0 clear glass. Held, it is always clear glass. */
  restFrost?: number | undefined
  /** The held lens's size: 1 (the default) is the full lens, down to 0.57, no taller than the thumb at rest. Its optics shrink with it. */
  lensScale?: number | undefined
  /** How far the held lens's edge reads into it, in units of 1/32 of the track's height. Default 37. */
  refraction?: number | undefined
  /** How fast the press arrives, in rad/s (a larger number is quicker). Default 16. */
  pressSpeed?: number | undefined
  /** How much the press overshoots before it settles, 0 (none) to 1. Default 0.4. */
  pressBounce?: number | undefined
  /** The highest tier to use: `webgl2` (the default) or `css`. */
  tier?: 'css' | 'webgl2' | undefined
}

export const DEFAULTS: SliderOptions = { restFrost: 1, lensScale: 1, refraction: 37, ...PRESS_DEFAULTS }

/** The options given, the defaults for the rest. */
export const optionsOf = (o: GlassSliderOptions): SliderOptions => ({
  restFrost: o.restFrost ?? DEFAULTS.restFrost,
  lensScale: o.lensScale ?? DEFAULTS.lensScale,
  refraction: o.refraction ?? DEFAULTS.refraction,
  pressSpeed: o.pressSpeed ?? DEFAULTS.pressSpeed,
  pressBounce: o.pressBounce ?? DEFAULTS.pressBounce,
})

/** Where the thumb is (0 to 1 of the track), how far it is pressed, its stretch, and whether a pointer holds it. */
export type SliderState = { value: Spring; press: Spring; stretch: number; pressed: boolean }

export function sliderState(fraction: number): SliderState {
  return { value: { x: fraction, v: 0 }, press: { x: 0, v: 0 }, stretch: 0, pressed: false }
}

/** The share of the track a value fills, as theirs works it out. */
export const fractionOf = (value: number, min: number, max: number): number =>
  max > min ? clamp((value - min) / (max - min)) : 0

/**
 * Advances the thumb by `dt` seconds toward `fraction` of a track `length` units long, its press on
 * the spring `press` names (pressSpeed, pressBounce). True while it moves.
 */
export function stepSlider(
  s: SliderState,
  fraction: number,
  length: number,
  dt: number,
  reduced: boolean,
  press: PressOptions = PRESS_DEFAULTS,
): boolean {
  const pressTarget = s.pressed ? 1 : 0
  if (reduced) {
    s.value = { x: fraction, v: 0 }
    s.press = { x: pressTarget, v: 0 }
    s.stretch = 0
    return false
  }
  const moving = stepSpring(s.value, fraction, { omega: Math.max(SMOOTHING, 0.01), zeta: 1 }, dt)
  // Squash and stretch from the thumb's speed.
  const speed = s.value.v * length
  const stretch = Math.max(-0.04, Math.min(0.04, speed * 3e-5 * STRETCH))
  s.stretch += (stretch - s.stretch) * Math.min(1, dt * 18)
  const pressing = stepSpring(s.press, pressTarget, pressSpring(press), dt)
  return moving || pressing || Math.abs(s.stretch) > 1e-4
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

/** The lens on a frame, and how its speed squashes it: wider (`stretchX`), lower (`stretchY`), shifted back (`shiftX`). */
export type SliderLens = Lens & { stretchX: number; stretchY: number; shiftX: number }

/** The thumb's lens, on a track `length` units long (their glassCenter over pressedLens). */
export function lensOf(s: SliderState, length: number, options: SliderOptions): SliderLens {
  const scale = Math.min(1, Math.max(MIN_LENS, options.lensScale)) || 1
  const full: Optics = { ...SLIDER, refraction: options.refraction }
  // At 1 nothing is scaled: the lens and its optics are the ones the slider has always had.
  const o: Optics =
    scale === 1
      ? full
      : {
          ...full,
          refraction: full.refraction * scale,
          restRefraction: full.restRefraction * scale,
          bevelWidth: full.bevelWidth * scale,
          shadowSoftness: full.shadowSoftness * scale,
          shadowOffset: full.shadowOffset * scale,
        }
  const held = scale === 1 ? LENS : { w: LENS.w * scale, h: LENS.h * scale }
  const press = s.press.x
  const p = Math.max(-0.12, Math.min(1.15, press))
  const pc = clamp(press)
  const hx = lerp(REST.w / 2, held.w / 2, p)
  const hy = lerp(REST.h / 2, held.h / 2, p)
  const frost = options.restFrost * (1 - pc)
  const clear = 1 - frost
  const inset = hx * (1 - 0.44 * pc)
  const x = Math.min(length - inset, Math.max(inset, s.value.x * length - PRESS_LEAD * scale * pc))
  return {
    x: MARGIN.x + x,
    y: MARGIN.top,
    hx,
    hy,
    radius: Math.min(lerp(REST.h / 2, o.cornerRadius, pc), Math.min(hx, hy) - 1),
    bevel: Math.max(lerp(REST.h * 0.42, o.bevelWidth, pc), 2),
    refract: lerp(o.restRefraction, o.refraction, pc) * lerp(0.06, 1, clear),
    mag: o.magnification * pc,
    disp: o.dispersion * clear,
    blurCenter: lerp(o.blurCenter, o.frostBlur, frost),
    blurEdge: lerp(o.blurEdge, o.frostBlur, frost),
    frost,
    rim: o.rimIntensity * lerp(0.04, 1, clear),
    caustic: o.causticStrength * clear,
    inner: o.innerShading * clear,
    topRefl: o.topReflection * clear,
    shadowOpacity: o.shadowOpacity * lerp(0.55, 1, pc) * clear,
    shadowSoftness: o.shadowSoftness * lerp(0.6, 1, pc),
    shadowOffset: o.shadowOffset * lerp(0.5, 1, pc),
    stretchX: 1 + Math.abs(s.stretch),
    stretchY: 1 - Math.abs(s.stretch) * 0.45,
    shiftX: s.stretch * -60,
  }
}

/** The thumb at rest is 68 units tall: the track's element is that, and 4 px above and below. */
export const areaOf = (unit: number): number => 68 * unit + 8

/**
 * The canvas of a slider of this size on a track `length` CSS px long: its size and place in CSS
 * px (from the track's element), and its CSS px per design unit.
 */
export function frameOf(
  size: SliderSize,
  length: number,
): { width: number; height: number; left: number; top: number; unit: number } {
  const unit = HEIGHTS[size] / TRACK
  return {
    width: length + MARGIN.x * 2 * unit,
    height: (MARGIN.top + MARGIN.bottom) * unit,
    left: -MARGIN.x * unit,
    top: areaOf(unit) / 2 - MARGIN.top * unit,
    unit,
  }
}

/** The canvas's style: around the track, as long as the track is. */
export function styleOf(size: SliderSize, length: number): string {
  const { left, top, width, height } = frameOf(size, length)
  return `left:${left}px;top:${top}px;width:${width}px;height:${height}px`
}

/**
 * The track (a flat pill `length` CSS px long) and its accent fill up to `fraction` of it, in
 * CSS px on a context scaled to them.
 */
export function paintTrack(
  ctx: CanvasRenderingContext2D,
  unit: number,
  length: number,
  fraction: number,
  track: string,
  accent: string,
): void {
  const x = MARGIN.x * unit
  const y = MARGIN.top * unit
  const height = TRACK * unit
  const fillEnd = (MARGIN.x + fraction * Math.max(length / unit, 1)) * unit
  pill(ctx, x, y - height / 2, length, height, height / 2)
  ctx.fillStyle = track
  ctx.fill()
  const end = Math.max(x + height, fillEnd)
  if (fillEnd <= x) return
  ctx.save()
  ctx.globalAlpha = 1
  pill(ctx, x, y - height / 2, end - x, height, height / 2)
  ctx.fillStyle = accent
  ctx.fill()
  ctx.restore()
}
