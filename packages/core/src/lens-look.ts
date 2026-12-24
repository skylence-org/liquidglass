/*!
 * Ported from Liquid Glass UI's engine (github.com/bilalgursen/liquid-glass, ce60ac1: engine.ts, the
 * uniforms of `draw`, and glass-lens.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full
 * notice in glass-shader.ts.
 */

/**
 * What the glass shader is given for a lens (look.ts, LookInput.lens): Liquid Glass UI's GlassLens
 * as the engine draws it, a lens over a picture its component painted itself (the options of tabs)
 * and a second picture of the labels in the selected colour. The numbers are the ones the engine
 * works out from the lens it is handed.
 */

import type { Put, Rgb } from './look.ts'

/** A lens on one frame: lengths in CSS px of its canvas unless they say design units. */
export type LensGlass = {
  /** CSS px per design unit, and the canvas's device pixels per CSS px. */
  unit: number
  dpr: number
  /** The lens's centre and half size, and its corner radius (999 for a pill). */
  cx: number
  cy: number
  hx: number
  hy: number
  radius: number
  /** Design units: the depth of the bevel, and the band a rounded rectangle's bend follows (0 for a pill). */
  bevel: number
  band: number
  /** How hard the lens draws its light and shadow, 0 to 1 (1: open; the engine's `strength`). */
  strength: number
  /** Design units. */
  refract: number
  magnify: number
  dispersion: number
  blurCenter: number
  blurEdge: number
  /** How much of the picture of the labels in the selected colour covers the lens, 0 (clear) to 1. */
  frost: number
  shadow: number
  shadowSoftness: number
  shadowOffset: number
  /** The lens's colour, and the colour it sits on. */
  color: Rgb
  surface: Rgb
  /** The height of what the rim mirrors, in CSS px: its reach follows it. */
  reflectionHeight: number
  /** The rim light's direction (a unit vector) and lean, the light of a press and the flash; see pose.ts. */
  lightDir: readonly [number, number]
  lightMix: number
  /** The light under a press (uLight: its centre and radius in CSS px, and how white) and the flash (uGlow: centre, reach and amount); undefined while out. */
  light: readonly [number, number, number, number] | undefined
  glow: readonly [number, number, number, number] | undefined
  /** A shader of the lens's own, by the name the renderer learnt it under, and the uniforms that shader adds (tab-bar-shader.ts). Left out: the shader every glass has. */
  own?: { shader: string; values: Readonly<Record<string, readonly [number, number, number, number]>> } | undefined
}

const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v))
/** The engine's MIRROR numbers that a lens's rim reads. */
const MIRROR = { reachScale: 0.55, reachMin: 24, reachMax: 96, depth: 0.58, line: 1, band: 0.7, dim: 0.65 }

/** How far the rim looks out, in CSS px, for a lens whose mirror is `height` tall. */
export const reachOfLens = (height: number): number =>
  clamp(height * MIRROR.reachScale, MIRROR.reachMin, Math.max(MIRROR.reachMin, MIRROR.reachMax))

/** The lens's canvas: its size in CSS px, as the engine sizes the picture of what the rim mirrors. */
type LensFrame = { width: number; height: number; dpr: number }

/** Gives `put` what a lens changes of the glass shader's uniforms, over what a button's look sets (look.ts writeLook). */
export function putLens(lens: LensGlass, frame: LensFrame, put: Put): void {
  putShape(lens, frame, put)
  putOptics(lens, put)
  putLight(lens, put)
  put('uSurface', lens.surface[0], lens.surface[1], lens.surface[2])
  put('uColor', lens.color[0], lens.color[1], lens.color[2])
  put('uBorder', lens.color[0], lens.color[1], lens.color[2])
  put('uOutline', lens.color[0], lens.color[1], lens.color[2], 0)
  put('uBlobLook', lens.color[0], lens.color[1], lens.color[2], 1)
  put('uEdgeClear', 0)
  put('uBorderWidth', 0)
  put('uOutlineWidth', 0)
  for (const [name, value] of Object.entries(lens.own?.values ?? {})) put(name, ...value)
}

/** Where the lens is and how big, and what the picture of its surroundings covers. */
function putShape(lens: LensGlass, frame: LensFrame, put: Put): void {
  const { unit } = lens
  const { dpr } = frame
  const reach = reachOfLens(lens.reflectionHeight)
  const aw = Math.max(2, Math.ceil((frame.width + 2 * reach) * 0.5))
  const ah = Math.max(2, Math.ceil((frame.height + 2 * reach) * 0.5))
  put('uAroundBox', -reach / unit, -reach / unit, aw / 0.5 / unit, ah / 0.5 / unit)
  put('uAroundScale', 0.5 * unit)
  put('uReach', reach / unit)
  put('uCssPx', 1 / unit)
  put('uSize', Math.max(2, Math.round(frame.width * dpr)), Math.max(2, Math.round(frame.height * dpr)))
  put('uRoom', 0, 0)
  put('uUnit', unit * dpr)
  put('uDevicePx', 1 / (unit * dpr))
  put('uCenter', lens.cx / unit, lens.cy / unit)
  put('uHalf', Math.max(lens.hx / unit, 0.5), Math.max(lens.hy / unit, 0.5))
  const radius = Math.max(0, Math.min(lens.radius, lens.hx - 0.5, lens.hy - 0.5) / unit)
  put('uRadius', radius)
  put('uBand', lens.band)
  const field = Math.min(Math.max(radius, lens.band), Math.max(0, (Math.min(lens.hx, lens.hy) - 0.5) / unit))
  put('uFieldRadius', field)
  put('uCorners', radius, radius, radius, radius)
  put('uFieldCorners', field, field, field, field)
  put('uBodyX', 0)
  put('uBevel', Math.max(lens.bevel, 2))
}

/** How it bends, blurs and frosts what it shows. */
function putOptics(lens: LensGlass, put: Put): void {
  put('uTextured', 1)
  put('uRefract', lens.refract)
  put('uMag', lens.magnify)
  put('uDisp', lens.dispersion)
  put('uBlurCenter', lens.blurCenter)
  put('uBlurEdge', lens.blurEdge)
  put('uBlurShift', Math.log2(Math.max((lens.unit * lens.dpr) / 2.27, 1e-3)))
  put('uFrost', lens.frost)
}

/** Its light, its shadow, and what its rim mirrors of the surroundings. */
function putLight(lens: LensGlass, put: Put): void {
  const { unit } = lens
  const clear = clamp((1 - lens.frost) / 0.4)
  const mirror = lens.strength * clear
  const reach = reachOfLens(lens.reflectionHeight)
  put('uRim', 0.55 * lens.strength)
  put('uCaustic', 0.08 * lens.strength)
  put('uInner', 0.1 * lens.strength)
  put('uTopRefl', 0.3 * lens.strength)
  put('uTopBase', 0.02 * lens.strength)
  put('uRimWidth', 1)
  put('uFresnel', 0.02)
  const deep = (MIRROR.depth * Math.max(1, Math.min(lens.hx, lens.hy, reach))) / unit
  put('uMirror', MIRROR.line * mirror, MIRROR.band * mirror, deep, MIRROR.dim)
  put('uSoft', reach / unit)
  put('uSeen', 0.25, 0.35, 0.4, 1.8)
  put('uBounce', 0.6, clear)
  put('uFall', 1)
  put('uUnder', 0.08, 0.24)
  put('uShadow', lens.shadow * lens.strength)
  put('uShadowSoft', lens.shadowSoftness)
  put('uShadowOffset', lens.shadowOffset)
  put('uShadowFlush', 0)
  put('uLightDir', lens.lightDir[0], lens.lightDir[1])
  put('uLightMix', lens.lightMix)
  const glow = lens.glow
  if (glow === undefined) put('uGlow', 0, 0, 0, 0)
  else put('uGlow', glow[0] / unit, glow[1] / unit, glow[2] / unit, glow[3])
  const light = lens.light
  if (light === undefined) put('uLight', 0, 0, 1, 0)
  else put('uLight', light[0] / unit, light[1] / unit, light[2] / unit, light[3])
}
