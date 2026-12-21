/*!
 * Ported from Liquid Glass UI's Checkbox and the renderer of its controls
 * (github.com/bilalgursen/liquid-glass, ce60ac1: controls/Checkbox.tsx, controls/glass/runtime.ts,
 * physics.ts, draw.ts and tokens.ts). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full
 * notice in switch-shader.ts.
 */

/**
 * A checkbox's glass cap, as plain state and arithmetic (no DOM): its springs, its lens (a clear cap
 * over the box that swells under a press) and the box painted under it (its recess, the accent
 * fading in as it fills, and the check stroke drawing itself in). Every number is theirs. Lengths
 * are in design units (a 100-unit box) unless they say otherwise.
 */

import { clamp, lerp, stepSpring, type Spring } from './motion.ts'
import { PRESS_DEFAULTS, pressSpring, type PressOptions } from './press-spring.ts'
import type { Lens } from './switch-lens.ts'

export type CheckboxSize = 'sm' | 'md' | 'lg'
export type CheckboxShape = 'rounded' | 'circle'

/** The box: 100 units. */
export const BOX = 100
/** The room the canvas keeps around the box, for the swollen cap and its shadow. */
export const MARGIN: { x: number; top: number; bottom: number } = { x: 40, top: 40, bottom: 120 }
/** The box's side in CSS px. */
export const SIZES: Record<CheckboxSize, number> = { sm: 18, md: 22, lg: 28 }
/** The box's corner radius in design units. */
export const RADII: Record<CheckboxShape, number> = { rounded: 30, circle: BOX / 2 }
/** The cap overhangs the box and bends it at rest too, so the glass always reads as glass. */
const CAP = 1.2
const REST_BEND = 0.55
/** The fill's spring (critically damped); the press is pressSpring's. */
const FILL = { omega: 18, zeta: 1 }

export type GlassCheckboxOptions = {
  /** The box's side: `sm` 18, `md` 22 (the default) or `lg` 28 px. */
  size?: CheckboxSize | undefined
  /** `rounded` (the default) or `circle`. */
  shape?: CheckboxShape | undefined
  /** The box's colour while checked: a hex, rgb() or named colour, not a CSS variable. Default the kit's blue, #3291FF. */
  color?: string | undefined
  /** How much the cap swells under a press, as a share of its size at rest. Default 1.18. */
  swell?: number | undefined
  /** How fast the press arrives, in rad/s (a larger number is quicker), as on the slider. Default 16. */
  pressSpeed?: number | undefined
  /** How much the press overshoots before it settles, 0 (none) to 1, as on the slider. Default 0.4. */
  pressBounce?: number | undefined
  /** The highest tier to use: `webgl2` (the default) or `css`. */
  tier?: 'css' | 'webgl2' | undefined
}

export const DEFAULTS: { swell: number } & PressOptions = { swell: 1.18, ...PRESS_DEFAULTS }

/** How far the box is filled (0 unchecked, 1 checked), how far the cap is pressed, and whether a pointer holds it. */
export type CheckboxState = { fill: Spring; press: Spring; pressed: boolean }

export function checkboxState(on: boolean): CheckboxState {
  return { fill: { x: on ? 1 : 0, v: 0 }, press: { x: 0, v: 0 }, pressed: false }
}

/** Advances the fill by `dt` seconds toward `on`, and the press toward the pointer on the spring `press` names (pressSpeed, pressBounce). True while either moves. */
export function stepCheckbox(
  s: CheckboxState,
  on: boolean,
  dt: number,
  reduced: boolean,
  press: PressOptions = PRESS_DEFAULTS,
): boolean {
  if (reduced) {
    s.fill = { x: on ? 1 : 0, v: 0 }
    s.press = { x: s.pressed ? 1 : 0, v: 0 }
    return false
  }
  const a = stepSpring(s.fill, on ? 1 : 0, FILL, dt)
  const b = stepSpring(s.press, s.pressed ? 1 : 0, pressSpring(press), dt)
  return a || b
}

/** How far the box is filled, 0 to 1, as it is painted. */
export const filled = (s: CheckboxState): number => clamp(s.fill.x)

/** The optics of their hero slider (params.ts), designed for a 120-unit lens. */
const SLIDER = {
  refraction: 37,
  restRefraction: 6,
  bevelWidth: 62,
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

/**
 * The cap's lens (their useGlassCap: pressedLens over the slider's optics, scaled to the cap, with
 * no frost), its corner following its height. `radius`: the box's corner radius in design units.
 */
export function lensOf(s: CheckboxState, radius: number, swell: number): Lens {
  const size = BOX * CAP
  // scaleOptics(sliderOptics, k), the rest bend a share of the full one.
  const k = (size * swell) / 120
  const refraction = SLIDER.refraction * k
  const o = {
    ...SLIDER,
    refraction,
    restRefraction: refraction * REST_BEND,
    bevelWidth: SLIDER.bevelWidth * k,
    shadowSoftness: SLIDER.shadowSoftness * k,
    shadowOffset: SLIDER.shadowOffset * k,
    cornerRadius: radius * CAP * swell,
  }
  // pressedLens(press, rest, lens, frostAtRest = 0, o): clear glass throughout.
  const press = s.press.x
  const p = Math.max(-0.12, Math.min(1.15, press))
  const pc = clamp(press)
  const hx = lerp(size / 2, (size * swell) / 2, p)
  const hy = lerp(size / 2, (size * swell) / 2, p)
  const frost = 0
  const clear = 1 - frost
  return {
    x: MARGIN.x + BOX / 2,
    y: MARGIN.top + BOX / 2,
    hx,
    hy,
    // (Theirs works the pressedLens radius out, then sets it from the height.)
    radius: radius * (hy / (BOX / 2)),
    bevel: Math.max(lerp(size * 0.42, o.bevelWidth, pc), 2),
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
  }
}

/** The recess of a theme. */
export const WELL: Record<'light' | 'dark', string> = {
  light: 'rgba(0, 0, 0, 0.055)',
  dark: 'rgba(255, 255, 255, 0.06)',
}

/** The canvas of a checkbox this big: its size in CSS px and its CSS px per design unit. */
export function frameOf(size: CheckboxSize): { width: number; height: number; unit: number } {
  const box = SIZES[size]
  const unit = box / BOX
  return {
    width: (BOX + MARGIN.x * 2) * unit,
    height: (BOX + MARGIN.top + MARGIN.bottom) * unit,
    unit,
  }
}

/**
 * The box (`radius` in design units), its accent fill at `progress` and the check, in CSS px on a
 * context scaled to them.
 */
export function paintBox(
  ctx: CanvasRenderingContext2D,
  unit: number,
  radius: number,
  progress: number,
  well: string,
  accent: string,
): void {
  const box = BOX * unit
  const x = MARGIN.x * unit
  const y = MARGIN.top * unit
  const r = (radius / BOX) * box
  // Recessed box, accent fill, then the mark: all beneath the glass.
  rounded(ctx, x, y, box, box, r)
  ctx.fillStyle = well
  ctx.fill()
  if (progress <= 0) return
  ctx.save()
  ctx.globalAlpha = progress
  rounded(ctx, x, y, box, box, r)
  ctx.fillStyle = accent
  ctx.fill()
  mark(ctx, progress, x + box / 2, y + box / 2, box)
  ctx.restore()
}

function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.beginPath()
  ctx.roundRect(x, y, Math.max(w, 0), Math.max(h, 0), rr)
}

/** The check stroke, drawing itself in as the fill arrives. */
function mark(ctx: CanvasRenderingContext2D, progress: number, cx: number, cy: number, b: number): void {
  if (progress <= 0.02) return
  const pts = [
    [-0.27, 0.02],
    [-0.08, 0.2],
    [0.29, -0.2],
  ].map(([px = 0, py = 0]) => [cx + px * b, cy + py * b] as const)
  const [p0 = [0, 0], p1 = [0, 0], p2 = [0, 0]] = pts
  const l1 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1])
  const l2 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1])
  ctx.save()
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = b * 0.13
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.setLineDash([l1 + l2, l1 + l2])
  ctx.lineDashOffset = (l1 + l2) * (1 - progress)
  ctx.beginPath()
  ctx.moveTo(p0[0], p0[1])
  ctx.lineTo(p1[0], p1[1])
  ctx.lineTo(p2[0], p2[1])
  ctx.stroke()
  ctx.restore()
}
