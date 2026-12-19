/*!
 * The values below are ported from Liquid Glass UI's engine (github.com/bilalgursen/liquid-glass,
 * ce60ac1). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

import { UNLIT } from './card-look.ts'
import type { LookInput, Put } from './look.ts'

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t

/** The light on field glass, as the engine keeps it: 0 to 3, never quite nothing (it divides the shadow by it). */
export const strengthOf = (amount: number): number => Math.max(Math.min(Math.max(amount, 0), 3), 1e-4)

/**
 * The light: rim, inner shading, top reflection, caustic and the drop shadow, which a press makes
 * darker, softer and longer; the rim's lean to the mouse, the flash of a press and the light under it.
 */
export function light(input: LookInput, put: Put, unit: number, pressed: number): void {
  const glow = input.pose?.glow
  const lit = input.pose?.light
  const field = input.field
  const strength = input.card === undefined ? strengthOf(field?.light ?? 1) : UNLIT
  put('uRim', 0.55 * strength * (field?.rim ?? 1))
  put('uCaustic', 0.08 * strength * (field?.caustic ?? 1))
  put('uInner', 0.1 * strength * (field?.inner ?? 1))
  put('uTopRefl', 0.3 * strength * (field?.reflection ?? 1))
  put('uTopBase', 0.02 * strength * (field?.reflection ?? 1))
  put('uRimWidth', Math.max(0.05, field?.rimWidth ?? 1))
  put('uFresnel', 0.02 * (field?.fresnel ?? 1))
  // (A field's own shadow, as GlassLayer tunes it; the light's share of it is divided back out.)
  put('uShadow', input.card === undefined ? 0.12 * lerp(0.55, 1, pressed) * Math.max(0, field?.shadow ?? 1) : 0)
  put(
    'uShadowSoft',
    field === undefined
      ? 34 * lerp(0.6, 1, pressed)
      : 34 * lerp(0.6, 1, pressed) * Math.max(0.05, field.shadowSoftness),
  )
  put(
    'uShadowOffset',
    field === undefined ? 22 * lerp(0.5, 1, pressed) : 22 * lerp(0.5, 1, pressed) * Math.max(0, field.shadowOffset),
  )
  put('uShadowFlush', field?.shadowFlush === true ? 1 : 0)
  put('uLightDir', input.pose?.lightDir[0] ?? 0, input.pose?.lightDir[1] ?? -1)
  put('uLightMix', input.pose?.lightMix ?? 0)
  if (glow === undefined) put('uGlow', 0, 0, 0, 0)
  else put('uGlow', glow[0] / unit, glow[1] / unit, glow[2] / unit, glow[3])
  put('uGlowHalo', 0, 0)
  put('uGlowBlob', 1)
  if (lit === undefined) put('uLight', 0, 0, 1, 0)
  else put('uLight', lit[0] / unit, lit[1] / unit, lit[2] / unit, lit[3])
  put('uDrop', 0, 0, 0)
  put('uDropCount', 0)
  put('uBlob', 0, 0, 0, 0)
  put('uBlobShape', 0, 0)
  put('uBlobNeck', 0, 0)
  put('uBlobFade', 0, 0.5)
  put('uBlobMat', 0, 0, 1.6, 0.35)
  put('uBlobLine', 0, 0, 0, 1)
  put('uNearCount', 0)
}
