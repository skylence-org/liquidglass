/*!
 * Ported from Liquid Glass UI's Switch and the renderer of its controls
 * (github.com/bilalgursen/liquid-glass, ce60ac1: controls/Switch.tsx, controls/glass/runtime.ts,
 * physics.ts, draw.ts and tokens.ts). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full
 * notice in switch-shader.ts.
 */

/**
 * What a switch draws on a frame (no DOM): the track painted under the glass, the Lens block its
 * shader (switch-shader.ts) is given, the cursor light's aim and the light under a press. Every
 * number is theirs.
 */

import type { Box } from './mapping.ts'
import { clamp, LIGHT, stepSpring, type Spring } from './motion.ts'
import { MARGIN, TRACK, HEIGHTS, type Lens, type SwitchSize } from './switch-lens.ts'

/** Device px per design unit of their hero slider on a typical laptop: the blur is set for it. */
const SHADER_DPR_REF = 2.27

/** The colours of a theme; light and dark match their hero slider. */
export type SwitchTokens = { surface: string; track: string; accent: string; frostCenter: string; frostEdge: string }

export const TOKENS: Record<'light' | 'dark', SwitchTokens> = {
  light: { surface: '#dedfe2', track: '#c6c5c9', accent: '#3291FF', frostCenter: '#f9fafc', frostEdge: '#e2e4e9' },
  dark: { surface: '#17181c', track: '#34353b', accent: '#3291FF', frostCenter: '#2a2c31', frostEdge: '#1c1d21' },
}

/** The canvas of a switch this high (CSS px): its size in CSS px and its CSS px per design unit. */
export function frameOf(size: SwitchSize): { width: number; height: number; unit: number } {
  const unit = HEIGHTS[size] / TRACK.h
  return {
    width: (TRACK.w + MARGIN.x * 2) * unit,
    height: (TRACK.h + MARGIN.top + MARGIN.bottom) * unit,
    unit,
  }
}

/** Device px per CSS px, as their renderer takes it: 2 at most. */
export const dprOf = (devicePixelRatio: number): number => Math.min(devicePixelRatio || 1, 2)

/** The canvas's size in device px. */
export function deviceSize(frame: { width: number; height: number }, dpr: number): [number, number] {
  return [Math.max(2, Math.round(frame.width * dpr)), Math.max(2, Math.round(frame.height * dpr))]
}

/** The track (a flat pill) and its accent fill, faded in as the knob goes on, in CSS px on a context scaled to them. */
export function paintTrack(
  ctx: CanvasRenderingContext2D,
  unit: number,
  fillOpacity: number,
  track: string,
  accent: string,
): void {
  const x = MARGIN.x * unit
  const y = (MARGIN.top + TRACK.h / 2) * unit
  const length = TRACK.w * unit
  const height = TRACK.h * unit
  const fillEnd = (MARGIN.x + TRACK.w) * unit
  pill(ctx, x, y - height / 2, length, height, height / 2)
  ctx.fillStyle = track
  ctx.fill()
  const end = Math.max(x + height, fillEnd)
  if (fillEnd <= x || fillOpacity <= 0) return
  ctx.save()
  ctx.globalAlpha = fillOpacity
  pill(ctx, x, y - height / 2, end - x, height, height / 2)
  ctx.fillStyle = accent
  ctx.fill()
  ctx.restore()
}

/** What of the painted layer its track covers, in CSS px: all that a change of its fill paints again. */
export function trackOf(unit: number): Box {
  return { x: MARGIN.x * unit - 1, y: MARGIN.top * unit - 1, width: TRACK.w * unit + 2, height: TRACK.h * unit + 2 }
}

export function pill(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.beginPath()
  ctx.roundRect(x, y, Math.max(w, 0), Math.max(h, 0), rr)
}

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  const n = Number.parseInt(h.length === 3 ? h.replaceAll(/./gu, '$&$&') : h.slice(0, 6), 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

/** The members of the Lens block, by name: a number, or the components of a vector. */
export type LensBlock = {
  uSize: [number, number]
  uUnit: number
  uCenter: [number, number]
  uStretch: [number, number]
  uHalf: [number, number]
  uRadius: number
  uBevel: number
  uRefract: number
  uShift: [number, number]
  uMag: number
  uDisp: number
  uBlurC: number
  uBlurE: number
  uBlurShift: number
  uSurface: [number, number, number]
  uTopRefl: number
  uFrostCenter: [number, number, number]
  uFrostEdge: [number, number, number]
  uFrost: number
  uInner: number
  uLightDir: [number, number]
  uLightMix: number
  uDevicePx: number
  uRim: number
  uCaustic: number
  uLight: [number, number, number, number]
  uLensOn: number
  uFgHide: number
  uShSoft: number
  uShOff: number
  uShOp: number
}

/** A block as their renderer starts one (createUniforms), before its first frame. */
export function lensBlock(): LensBlock {
  return {
    uSize: [1, 1],
    uUnit: 1,
    uCenter: [0, 0],
    uStretch: [1, 1],
    uHalf: [1, 1],
    uRadius: 1,
    uBevel: 1,
    uRefract: 0,
    uShift: [0, 0],
    uMag: 0,
    uDisp: 0,
    uBlurC: 0.35,
    uBlurE: 2.2,
    uBlurShift: 0,
    uSurface: [0.87, 0.87, 0.89],
    uTopRefl: 0.3,
    uFrostCenter: [0.98, 0.98, 0.99],
    uFrostEdge: [0.89, 0.89, 0.91],
    uFrost: 0,
    uInner: 0.1,
    uLightDir: [0, -1],
    uLightMix: 0,
    uDevicePx: 1,
    uRim: 0.55,
    uCaustic: 0.08,
    uLight: [0, 0, 1, 0],
    uLensOn: 1,
    uFgHide: 0,
    uShSoft: 34,
    uShOff: 22,
    uShOp: 0.12,
  }
}

function setRgb(to: [number, number, number], hex: string): void {
  const [r, g, b] = hexToRgb(hex)
  to[0] = r
  to[1] = g
  to[2] = b
}

/**
 * Writes the lens of a frame into its block, as their renderer does (render): the canvas
 * `width` x `height` device px, `unit` CSS px per design unit at `dpr`, on a page whose
 * glass sits on `surface` (a hex colour; anything else takes the theme's). `frost`: the frost's
 * centre and edge colours. The resting knob (or thumb) stays a white pill in both themes. A lens
 * with no stretch (a switch's) is not stretched.
 */
export function writeLens(
  u: LensBlock,
  lens: Lens & { stretchX?: number; stretchY?: number; shiftX?: number },
  frame: { width: number; height: number; unit: number; dpr: number },
  surface: string,
  tokens: SwitchTokens,
  frost: [center: string, edge: string] = ['#ffffff', '#e9ebef'],
): void {
  const { unit, dpr } = frame
  u.uSize[0] = frame.width
  u.uSize[1] = frame.height
  u.uUnit = unit * dpr
  u.uDevicePx = 1 / (unit * dpr)
  u.uBlurShift = Math.log2(Math.max((unit * dpr) / SHADER_DPR_REF, 1e-3))
  u.uCenter[0] = lens.x
  u.uCenter[1] = lens.y
  u.uHalf[0] = Math.max(lens.hx, 0.5)
  u.uHalf[1] = Math.max(lens.hy, 0.5)
  u.uRadius = Math.max(0, Math.min(lens.radius, Math.min(lens.hx, lens.hy) - 0.5))
  u.uBevel = Math.max(lens.bevel, 1)
  u.uRefract = lens.refract
  u.uMag = lens.mag
  u.uDisp = lens.disp
  u.uBlurC = lens.blurCenter
  u.uBlurE = lens.blurEdge
  u.uFrost = lens.frost
  u.uRim = lens.rim
  u.uCaustic = lens.caustic
  u.uInner = lens.inner
  u.uTopRefl = lens.topRefl
  u.uShOp = lens.shadowOpacity
  u.uShSoft = lens.shadowSoftness
  u.uShOff = lens.shadowOffset
  u.uStretch[0] = lens.stretchX ?? 1
  u.uStretch[1] = lens.stretchY ?? 1
  u.uShift[0] = lens.shiftX ?? 0
  u.uShift[1] = 0
  setRgb(u.uFrostCenter, frost[0])
  setRgb(u.uFrostEdge, frost[1])
  setRgb(u.uSurface, surface.startsWith('#') ? surface : tokens.surface)
  u.uLensOn = 1
  u.uFgHide = 0
}

/**
 * Aims the cursor light at the mouse, `dx`, `dy` CSS px from the lens's centre, in half-degree
 * steps (one step is less than a level of rim light on an 8-bit screen); `aim` is where it last
 * pointed (9999: nowhere yet), returned as it now is. False in `changed` when nothing would draw
 * differently.
 */
export function aimLight(
  u: LensBlock,
  aim: number,
  dx: number,
  dy: number,
  mix: number,
): { aim: number; changed: boolean } {
  const next = Math.hypot(dx, dy) > 0.5 ? Math.round(Math.atan2(dy, dx) * (360 / Math.PI)) : aim
  const same = mix === u.uLightMix && (mix === 0 || next === aim)
  if (next !== aim) {
    u.uLightDir[0] = Math.cos((next * Math.PI) / 360)
    u.uLightDir[1] = Math.sin((next * Math.PI) / 360)
  }
  u.uLightMix = mix
  return { aim: next, changed: !same }
}

/** The light under a press (LIGHT): how bright, where it began from the lens's centre (CSS px), and what holds it. */
export type Light = { glow: Spring; x: number; y: number; press: boolean; key: boolean }

export const light = (): Light => ({ glow: { x: 0, v: 0 }, x: 0, y: 0, press: false, key: false })

/**
 * Advances the light under a press (their pointerLight) and writes it into the block. `hit`: where
 * a held pointer that has not lit the glass yet is over the lens, from its centre (CSS px), else
 * null. `half`: the lens's longer half side, in design units. `changed`: it must be drawn again;
 * `moving`: it still changes.
 */
export function stepLight(
  l: Light,
  u: LensBlock,
  hit: { x: number; y: number } | null,
  { half, unit, dark }: { half: number; unit: number; dark: boolean },
  dt: number,
  still: boolean,
): { changed: boolean; moving: boolean } {
  if (hit !== null && !l.press) {
    l.press = true
    l.x = hit.x
    l.y = hit.y
  }
  const held = l.press || l.key
  const target = held ? 1 : 0
  let moving = false
  if (still) {
    l.glow.x = target
    l.glow.v = 0
  } else {
    const rise = { omega: (2 * Math.PI) / LIGHT.rise, zeta: Math.min(1, Math.max(0.05, 1 - LIGHT.riseBounce)) }
    moving = stepSpring(l.glow, target, held ? rise : { omega: (2 * Math.PI) / LIGHT.fade, zeta: 1 }, dt)
  }
  const shine = clamp(l.glow.x)
  const strength = dark ? LIGHT.strengthDark : LIGHT.strength
  const span = Math.min(Math.max(LIGHT.sizeMin, LIGHT.sizeMax), Math.max(LIGHT.sizeMin, LIGHT.size * 2 * half * unit))
  const next = shine > 0 ? [l.x / unit, l.y / unit, span / unit, shine * clamp(strength)] : [0, 0, 1, 0]
  const v = u.uLight
  const changed = next[0] !== v[0] || next[1] !== v[1] || next[2] !== v[2] || next[3] !== v[3]
  if (changed) for (let i = 0; i < 4; i++) v[i] = next[i] ?? 0
  return { changed, moving }
}
