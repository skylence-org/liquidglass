/*!
 * Ported from Liquid Glass UI's GlassSlideToConfirm and engine (github.com/bilalgursen/liquid-glass,
 * ce60ac1). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/**
 * The thumb of a slide to confirm, as the glass shader takes it: what its lens (a GlassLens of the
 * engine) sets that a button's glass does not. The thumb is designed 80 units tall and its optics
 * are scaled to a 120-unit lens (OPTICS). At rest it is clear glass with a soft face over it (slide-face.ts),
 * which a press (0 to 1) takes away as the glass bends the track under it deeper; confirmed it is a white pill. The input it is written over has the height of a
 * 120-unit lens of this thumb (1.5 × its diameter), so that the unit comes out as d / 80.
 */

import { reachOfLens } from './lens-look.ts'
import type { LookInput, Put, Rgb } from './look.ts'
import { clamp, lerp } from './motion.ts'
import { KIT_LIGHT, putFace, type Face } from './slide-face.ts'

/** The thumb's own: where it is in its canvas (CSS px) and the colour of its glass. */
export type SlideLook = {
  cx: number
  cy: number
  color: Rgb
  /** How far it has turned white (0 to 1): once confirmed. */
  white: number
  /** The face it rests in; undefined once held, or white. */
  face?: Face | undefined
  /** How much of the success light spills past the thumb's edge (0: none). */
  halo: number
  /** With `mirror`: the picture of the page around the track that the rim mirrors, once it is taken. Its reach and its size in CSS px, and its scale (device px per CSS px). */
  around?: { reach: number; width: number; height: number; scale: number } | undefined
}

const OPTION_UNITS = 80
const OPTICS = (OPTION_UNITS * 1.35) / 120
/** How deep into the glass the mirrored band goes, in shares of its half size (MIRROR.depth). */
const DEPTH = 0.58

/** The height of the look the thumb of diameter `d` is written over: the unit comes out as d / 80. */
export const slideHeight = (d: number): number => d * 1.5

/** The face the thumb rests in: none once it is held (`press`), or white. */
export function faceOf(press: number, white: number, dark: boolean): Face | undefined {
  const share = Math.min((1 - clamp(press)) * (1 - clamp(white)), 0.9999)
  return share > 0.002 ? { share, dark } : undefined
}

/** Overwrites what a slide's thumb sets differently from a button's glass (writeLook has run). */
export function putSlide(input: LookInput, slide: SlideLook, put: Put): void {
  const unit = input.height / 120
  const press = input.pose?.press ?? 0
  const { white, face, around } = slide
  const frost = (1 - press) * white
  /** How far its lens is open: whole at rest too, but for white glass. */
  const open = Math.max(press, 1 - white)
  // Only clear glass mirrors (the engine's `clear`): fully once its own colour covers it no more than 0.6.
  const clear = clamp((1 - (face?.dark === true ? KIT_LIGHT : frost)) / 0.4)
  const d = input.height / 1.5
  const [r, g, b] = slide.color
  const half = input.pose?.half ?? [input.width / 2, input.height / 2]
  put('uCenter', slide.cx / unit, slide.cy / unit)
  put('uBevel', Math.max(lerp(OPTION_UNITS * 0.42, 62 * OPTICS, press), 2))
  put('uRefract', lerp(6, 37, open) * OPTICS * lerp(0.06, 1, open))
  put('uMag', 0.12 * press)
  put('uDisp', 0.12 * open)
  put('uBlurCenter', lerp(0.35, 4, frost))
  put('uBlurEdge', lerp(2.2, 4, frost))
  put('uFrost', frost)
  put('uEdgeClear', 0)
  put('uColor', r, g, b)
  put('uBorder', r, g, b)
  put('uOutline', r, g, b, 0)
  put('uBlobLook', r, g, b, 1)
  put('uShadowSoft', 34 * OPTICS * lerp(0.6, 1, press))
  put('uShadowOffset', 22 * OPTICS * lerp(0.5, 1, press))
  const reach = around === undefined ? Infinity : reachOfLens(d)
  put('uMirror', clear, 0.7 * clear, (DEPTH * Math.max(1, Math.min(half[0], half[1], reach))) / unit, 0.65)
  put('uBounce', 0.6, clear)
  // (Without `mirror` it has no picture of its surroundings.)
  put('uSoft', around === undefined ? 0 : reach / unit)
  put('uGlowHalo', slide.halo > 0 ? 1 : 0, slide.halo)
  if (around === undefined) {
    put('uAroundBox', 0, 0, 1, 1)
    put('uAroundScale', 1)
    put('uReach', 0)
  } else {
    put('uAroundBox', -around.reach / unit, -around.reach / unit, around.width / unit, around.height / unit)
    put('uAroundScale', around.scale * unit)
    put('uReach', around.reach / unit)
  }
  put('uFaced', face === undefined ? 0 : 1)
  if (face !== undefined) putFace(face, d, unit, input.pose?.lightMix ?? 0, put)
}
