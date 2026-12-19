/*!
 * Ported from Liquid Glass UI's engine (github.com/bilalgursen/liquid-glass, ce60ac1). MIT License,
 * Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/**
 * What the glass shader is given for card glass's material (look.ts, LookInput.card): its radial
 * bend, its frost and how the frost is drawn (a smaller picture of the backdrop, and a pass of its
 * own on large glass), its saturation and the lines along its rim.
 */

import type { LookInput, Put, Rgb } from './look.ts'
import { putTinted } from './tinted.ts'

/** A line along the rim of card glass: its colour, opacity (0 to 1) and width in CSS px. */
export type Line = { color: Rgb; alpha: number; width: number }

/**
 * Card glass, as Liquid Glass UI's GlassCard draws it (card.ts): the rim pulls the backdrop towards
 * the centre by a share of the window (a radial bend), then a frost of `blur` CSS px, more
 * saturated, under the tint (`tint` of `color`). Unlit: no rim light, no drop shadow,
 * nothing of the surroundings mirrored, and its canvas keeps no more room below the glass than
 * above it. Tinted card glass (LookInput.tinted) takes the saturation and the bend's curve alone.
 */
export type CardLook = {
  /** The window's inner size in CSS px: the radial bend is a share of it. */
  viewport: readonly [number, number]
  /** The frost: a gaussian deviation in CSS px, as CSS `blur()`. */
  blur: number
  /** The tint's colour, and how much of it covers what the glass shows (0 to 1). */
  color: Rgb
  tint: number
  /** A line just inside the rim, and a finer one on its very edge; null for none. */
  border: Line | null
  outline: Line | null
  /** How much of the frost shows over the sharp bend (0 to 1), and how much it softens at the rim. */
  frostMix: number
  frostEdge: number
  saturation: number
  /** The bend, as a share of the card's own (1). */
  refraction: number
  /** How far in from the rim the bend reaches (a share of the band) and how fast it fades. */
  bendDepth: number
  bendCurve: number
  dispersion: number
}

/** The light of unlit glass (a card's): 1e-4, never 0, as the engine's (it divides the shadow by it). */
export const UNLIT = 1e-4

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v))

/** Card glass that frosts: clear card glass (tinted glass frosts nothing). */
const frostedCard = (input: LookInput): CardLook | undefined => (input.tinted === undefined ? input.card : undefined)

/** The frost of glass that has one: clear card glass, and field glass (what the back skip and the frost's own pass go by). */
function frostOf(input: LookInput): { blur: number; frostMix: number; frostEdge: number } | undefined {
  if (input.tinted !== undefined) return undefined
  return input.card ?? (input.field === undefined ? undefined : { ...input.field, frostMix: 1 })
}

/** How soft the frost is, in device px: what the back skip and the frost's own pass go by. */
function frostSoftness(input: LookInput): number {
  const frost = frostOf(input)
  if (frost === undefined) return 0
  return Math.max(0, frost.blur) * Math.min(1, Math.max(0.05, frost.frostEdge)) * input.dpr
}

/**
 * Glass frosted all over shows nothing of the backdrop sharper than its frost: every reading of
 * it is at mip level log2(0.8 × the frost's softness in device px) − 0.5 or above. So its picture
 * of the backdrop is drawn that many halvings smaller (2 at most), and the shader reads it that
 * many levels lower (uBackSkip), as the engine's BACK_SKIP. Glass that shows the backdrop sharp
 * anywhere (a frost mixed with the sharp bend) keeps the full picture.
 */
export function backSkipOf(input: LookInput): number {
  const frost = frostOf(input)
  if (frost === undefined || clamp01(frost.frostMix) < 1) return 0
  const soft = frostSoftness(input)
  return soft > 0 ? Math.min(Math.max(Math.floor(Math.log2(soft * 0.8) - 0.5), 0), 2) : 0
}

/**
 * The frost's own pass (the engine's FROST_PASS): on glass of 150 000 device px or more, frosted
 * at least 5 device px soft, the frost is first worked out into a picture a fraction of the size,
 * one texel for every `texel` px each way (the softness ÷ 2.5, 3 at most), which the glass then
 * reads but along its rim. Its size in texels, for a canvas `width` × `height` device px; null
 * where the glass frosts in one pass.
 */
export function frostPassOf(
  input: LookInput,
  width: number,
  height: number,
): { texel: number; width: number; height: number } | null {
  const sigma = frostSoftness(input)
  const hx = input.pose?.half[0] ?? input.width / 2
  const hy = input.pose?.half[1] ?? input.height / 2
  if (sigma < 5 || 4 * hx * hy * input.dpr * input.dpr < 150_000) return null
  const texel = Math.min(3, Math.floor(sigma / 2.5))
  if (texel < 2) return null
  return { texel, width: Math.ceil(width / texel) + 1, height: Math.ceil(height / texel) + 1 }
}

/** Card glass's material: what the engine gives a GlassCard, clear or tinted (`pressed`: 0 at rest). */
export function putCard(input: LookInput, card: CardLook, put: Put, unit: number, pressed: number): void {
  const frosted = frostedCard(input)
  put('uBackSkip', backSkipOf(input))
  put('uFrostBlur', frosted === undefined ? 0 : Math.max(0, frosted.blur) / unit)
  put('uFrostMix', frosted === undefined ? 1 : clamp01(frosted.frostMix))
  // The radial bend: a share of the window, per axis.
  const radial = frosted === undefined ? 0 : 0.065 * Math.max(0, frosted.refraction)
  put('uRadial', (radial * card.viewport[0]) / unit, (radial * card.viewport[1]) / unit)
  put('uBendCurve', Math.max(0.05, card.bendCurve))
  put('uEdgeBand', 0.35 * Math.max(0.05, card.bendDepth))
  put('uSaturation', Math.max(0, card.saturation))
  put('uFrostEdge', Math.max(0.05, card.frostEdge))
  if (input.tinted !== undefined || frosted === undefined) {
    put('uBorderAlpha', 1)
    put('uOutlineWidth', 0)
    if (input.tinted !== undefined) putTinted(input.tinted, unit, put, Math.max(0, card.saturation))
    return
  }
  // Under an outline the line inside the rim is as much wider as the outline covers of it.
  const { color, border, outline } = frosted
  const outlined = outline !== null && outline.alpha > 0 ? Math.max(0, outline.width) : 0
  const line = border?.color ?? color
  const edge = outline?.color ?? color
  put('uBorderAlpha', border === null ? 1 : clamp01(border.alpha))
  put('uOutlineWidth', outlined / unit)
  put('uTextured', 1)
  put('uRefract', (44 + (37 - 44) * pressed) * Math.max(0, frosted.refraction))
  put('uMag', 0)
  put('uDisp', Math.max(0, frosted.dispersion))
  put('uBlurCenter', 0.35)
  put('uBlurEdge', 2.2)
  put('uFrost', clamp01(frosted.tint))
  put('uColor', color[0], color[1], color[2])
  put('uBorder', line[0], line[1], line[2])
  put('uBorderWidth', border === null ? 0 : (Math.max(0, border.width) + outlined) / unit)
  put('uOutline', edge[0], edge[1], edge[2], outlined > 0 && outline !== null ? clamp01(outline.alpha) : 0)
  put('uBlobLook', color[0], color[1], color[2], Math.max(0, frosted.saturation))
}

/** What unlit card glass mirrors of its surroundings: (all but) nothing. It takes no picture of them. */
export function putCardMirror(input: LookInput, put: Put, unit: number, deep: number, reach: number): void {
  const tinted = input.tinted !== undefined
  const clear = tinted || input.card === undefined ? 0 : clamp01((1 - clamp01(input.card.tint)) / 0.4)
  const faint = UNLIT * clear
  put('uMirror', faint, 0.7 * faint, deep, 0.65)
  put('uSoft', tinted ? 0 : reach / unit)
  put('uSeen', 0.25, 0.35, 0.4, 1.8)
  put('uBounce', 0.6, clear)
  put('uFall', 1)
  put('uUnder', 0.08, 0.24)
  put('uAroundBox', 0, 0, 1, 1)
  put('uAroundScale', 1)
  put('uReach', 0)
}

/** uFrostPass for a canvas `width` × `height` device px, its picture of the frost exactly its size. */
export function putFrostPass(input: LookInput, put: Put, width: number, height: number): void {
  const pass = frostPassOf(input, width, height)
  if (pass === null) put('uFrostPass', 0, 1, 0, 0)
  else put('uFrostPass', 2, pass.texel, 1 / (pass.texel * pass.width), 1 / (pass.texel * pass.height))
}
