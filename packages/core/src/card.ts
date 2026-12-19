/*!
 * Ported from Liquid Glass UI's GlassCard and GlassLayer (github.com/bilalgursen/liquid-glass,
 * ce60ac1). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 * The dark tint, the frost and the saturation are those of Glisse's glass (github.com/0kzh/glisse,
 * MIT).
 */

/**
 * Card glass (`kind: 'card'`), as Liquid Glass UI's GlassCard draws it: the rim pulls the backdrop
 * towards the centre by 6.5% of the window, fading as (1 - d / (0.7 x half))^12, then a 3 px frost
 * over the bent picture, 1.5 times as saturated, under an 85% white tint (62% of rgb(40 40 40) on a
 * dark page). Light glass draws no line at its edge; dark glass has a white line at 45% just inside
 * its rim, 0.95 px wide, and a 0.1 px black outline at 17% on its very edge. No colour split, no
 * light, no drop shadow (the card's is CSS, in glass.css). What you give in `optics` goes over this.
 */

import type { CardLook, Line } from './card-look.ts'
import type { Rgb } from './look.ts'
import { resolveRgba, type Rgba } from './styles.ts'

/**
 * Fine-tuning of card glass, as Liquid Glass UI's GlassOptics where it applies to a card: merged
 * over the card's own. Colours are any CSS colour.
 */
export type GlassOptics = {
  /** The tint's colour. Default: white on a light page, the dark glass's own on a dark one. */
  tintColor?: string
  /** A line just inside the rim: its colour, opacity (0 to 1) and width in CSS px. */
  borderColor?: string
  borderAlpha?: number
  borderWidth?: number
  /** A finer line on the very edge: its colour, opacity and width in CSS px. */
  outlineColor?: string
  outlineAlpha?: number
  outlineWidth?: number
  /** How much of the frost shows over the sharp bend (0 to 1). */
  frostMix?: number
  /** How much the frost softens towards the rim (a share of the frost, 1: as much as inside). */
  frostEdge?: number
  /** Saturation of what shows through (1: as it is). */
  saturation?: number
  /** How far the rim pulls the backdrop in, as a share of the card's own (1). */
  refraction?: number
  /** How far in from the rim the bend reaches (a share of the half size) and how fast it fades. */
  bendDepth?: number
  bendCurve?: number
  /** A colour split along the bend (0: none). */
  dispersion?: number
  /** Field glass (`kind: 'field'`): the shares of its light (1: as button glass has it), a drop shadow's strength, softness and distance (1: button glass's), and whether it begins at the very edge. */
  inner?: number
  reflection?: number
  caustic?: number
  rim?: number
  mirror?: number
  shadow?: number
  shadowSoftness?: number
  shadowOffset?: number
  shadowFlush?: boolean
  /** Dark glass (on a dark page): its tint cover, tint colour and lines. Unset values follow the rest. */
  dark?: {
    tint?: number
    tintColor?: string
    borderColor?: string
    borderAlpha?: number
    outlineColor?: string
    outlineAlpha?: number
  }
}

const CARD = {
  borderColor: '#000000',
  borderAlpha: 0,
  borderWidth: 0.95,
  outlineColor: '#000000',
  outlineAlpha: 0,
  outlineWidth: 0.1,
  frostMix: 1,
  frostEdge: 1,
  saturation: 1.5,
  refraction: 1,
  bendDepth: 0.7,
  bendCurve: 12,
  dispersion: 0,
} satisfies GlassOptics

/** The tint's cover on a light page. */
export const CARD_TINT = 0.85
/** The frost, in CSS px. */
export const CARD_BLUR = 3
const DARK = {
  tintColor: '#282828',
  tint: 0.62,
  borderColor: '#ffffff',
  borderAlpha: 0.45,
  outlineColor: '#000000',
  outlineAlpha: 0.17,
}

const clamp = (v: number): number => Math.min(1, Math.max(0, v))
const luminance = (c: Rgb): number => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]

/** A card's optics: its own, yours over them, and its dark glass's (a `tint` of yours applies to both). */
export function cardOptics(optics?: GlassOptics, tint?: number): GlassOptics {
  return {
    ...CARD,
    ...optics,
    dark: {
      tintColor: DARK.tintColor,
      tint: tint ?? DARK.tint,
      borderColor: optics?.borderColor ?? DARK.borderColor,
      borderAlpha: optics?.borderAlpha ?? DARK.borderAlpha,
      outlineColor: optics?.outlineColor ?? DARK.outlineColor,
      outlineAlpha: optics?.outlineAlpha ?? DARK.outlineAlpha,
      ...optics?.dark,
    },
  }
}

/**
 * Card glass on this surface, as GlassLayer works it out from the colour the glass sits on: its
 * look, how much its tint covers (`tint`: yours, or the card's own) and whether it is light or
 * dark glass (what text on it should follow).
 */
export function cardOf(
  optics: GlassOptics,
  tint: number | undefined,
  blur: number | undefined,
  surface: Rgb,
  viewport: readonly [number, number],
  resolve: (colour: string) => Rgba,
): { card: CardLook; tone: 'light' | 'dark' } {
  const custom = optics.tintColor ?? (luminance(surface) > 0.5 ? undefined : optics.dark?.tintColor)
  const resolved = custom === undefined || custom === '' ? null : resolve(custom)
  const white = luminance(surface) > 0.5 ? 1 : 0
  const color: Rgb = resolved === null ? [white, white, white] : [resolved[0], resolved[1], resolved[2]]
  const dark = luminance(color) <= 0.5
  const line = dark ? { ...optics, ...optics.dark } : optics
  const border =
    (line.borderAlpha ?? 0) > 0 && line.borderColor !== undefined && line.borderColor !== ''
      ? lineOf(resolve(line.borderColor), line.borderAlpha ?? 0, line.borderWidth ?? 1)
      : null
  const outline =
    (line.outlineAlpha ?? 0) > 0
      ? lineOf(resolve(line.outlineColor ?? '#000000'), line.outlineAlpha ?? 0, line.outlineWidth ?? 0)
      : null
  return {
    card: {
      viewport,
      blur: Math.max(0, blur ?? CARD_BLUR),
      color,
      tint: clamp(dark ? (optics.dark?.tint ?? tint ?? CARD_TINT) : (tint ?? CARD_TINT)),
      border,
      outline,
      frostMix: optics.frostMix ?? 1,
      frostEdge: optics.frostEdge ?? 1,
      saturation: optics.saturation ?? 1,
      refraction: optics.refraction ?? 1,
      bendDepth: optics.bendDepth ?? 1,
      bendCurve: optics.bendCurve ?? 1.6,
      dispersion: optics.dispersion ?? 0.12,
    },
    tone: dark ? 'dark' : 'light',
  }
}

function lineOf(colour: Rgba, alpha: number, width: number): Line {
  return { color: [colour[0], colour[1], colour[2]], alpha: clamp(alpha * colour[3]), width }
}

/** Card glass as `cardOf` works it out: its look, its tint's cover and its tone. */
export type Card = ReturnType<typeof cardOf>

/**
 * The card glass of one element (createGlass's `kind: 'card'`): worked out again only when the
 * colour it sits on or the window's size has changed.
 */
export class CardGlass {
  readonly #optics: GlassOptics
  readonly #tint: number | undefined
  readonly #blur: number | undefined
  #kept: { surface: Rgb; width: number; height: number; card: Card } | null = null

  constructor(optics: GlassOptics | undefined, tint: number | undefined, blur: number | undefined) {
    this.#optics = cardOptics(optics, tint)
    this.#tint = tint
    this.#blur = blur
  }

  /** The card on this surface (the style cache's, kept until it is read again), in this window. */
  of(surface: Rgb, win: Window): Card {
    const width = win.innerWidth
    const height = win.innerHeight
    const kept = this.#kept
    if (kept?.surface === surface && kept.width === width && kept.height === height) return kept.card
    const resolve = (colour: string): Rgba => resolveRgba(colour, win.document)
    const card = cardOf(this.#optics, this.#tint, this.#blur, surface, [width, height], resolve)
    this.#kept = { surface, width, height, card }
    return card
  }
}
