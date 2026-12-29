/*!
 * Ported from Liquid Glass UI's faceOf (github.com/bilalgursen/liquid-glass, 64e8148:
 * glass-surface.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen. Its numbers are those of the
 * regular material of moerat's Liquid Glass (github.com/unzoid/liquid-glass, core/material.ts), MIT License,
 * Copyright (c) 2026 Glass HQ, 2026 unzoid, 2026 ktiays (UiUi), 2025-2026 ktiays (IPR), 2024-Present ktiays
 * (Respring). Full notices in NOTICE.
 */

/**
 * The glass a slide's thumb rests in: soft and nearly clear, its tones drawn towards white (black on a dark
 * page), laid over the thumb's own lens as much as `share` says (face-shader.ts draws it).
 */

import type { Put } from './look.ts'
import { clamp, lerp } from './motion.ts'

export type Face = {
  /** How much of the thumb it is, over 0 and under 1. */
  share: number
  /** It lies on a dark page. */
  dark: boolean
}

/** How far its frost gathers what lies behind it, in CSS px. */
const FROST = 10
/** How far past a body it fades out (over a droplet, which a thumb has none of). */
const SPREAD = 3
const LIGHT = { gamma: 1.4, lift: 128 / 255, gain: 0.55, curve: 0.06, saturation: 1.2 }
const DARK = { gamma: 0.8, lift: 30 / 255, gain: 0.62, curve: 0.34, saturation: 1.3 }
/** The light on its rim and the sheen inside it; on a light page a dark line around it, no darker than `cap` on the ends. */
const LIT = {
  light: { shine: 0.198 * 1.5, sheen: 0.099, hairline: 0.38, cap: 0.3 },
  dark: { shine: 0.275 * 1.5, sheen: 0.0825, hairline: 0, cap: 0 },
}
/** Its shadow, from a control's to a panel's (from 64 to 160 px). */
const SHADOW = { control: { y: 7, sigma: 2.2, alpha: 0.012 }, panel: { y: 8, sigma: 12, alpha: 0.06 } }

/** On a dark page the light on it is the lens's own, and its colour covers what lies behind by this much. */
export const KIT_LIGHT = 0.6

/** Sets what the face shader reads of a face of diameter `d` (CSS px), `unit` CSS px per design unit. `mix`: how much its light leans to the pointer. */
export function putFace({ share, dark }: Face, d: number, unit: number, mix: number, put: Put): void {
  const tone = dark ? DARK : LIGHT
  const { shine, sheen, hairline, cap } = dark ? LIT.dark : LIT.light
  const { control, panel } = SHADOW
  const wide = clamp((d - 64) / 96)
  put('uFace', tone.lift, tone.gain, tone.curve, tone.saturation)
  put('uFaceBend', Math.min(20, d * 0.25), Math.min(1, 120 / d), 0, tone.gamma)
  put('uFaceLight', shine, sheen, hairline, cap)
  put('uFaceMore', share, FROST / unit, SPREAD / unit)
  put('uFaceAim', dark ? -1 : mix)
  put(
    'uFaceCast',
    lerp(control.y, panel.y, wide),
    lerp(control.sigma, panel.sigma, wide),
    lerp(control.alpha, panel.alpha, wide),
    1,
  )
}
