/*!
 * Ported from Liquid Glass UI's engine and GlassLayer (github.com/bilalgursen/liquid-glass,
 * ce60ac1). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/**
 * What the glass shader is given for field glass (`kind: 'field'`, look.ts LookInput.field): the
 * glass of a text field, as Liquid Glass UI's GlassLayer draws it for GlassInput and GlassSearch.
 * It is clear button glass (the bend of the rim, the rim light, the inner shading, the drop shadow)
 * with a frost of `blur` CSS px under the tint, the way their `blur` and `optics` props tune it,
 * and it stays still under the pointer (their `swell={false}`): a press lights it where it lands.
 */

import { backSkipOf, type Line } from './card-look.ts'
import type { LookInput, Put, Rgb, Room } from './look.ts'
import { resolveRgba, type Rgba } from './styles.ts'

/**
 * Fine-tuning of field glass, as Liquid Glass UI's GlassOptics where it applies to a text field:
 * every value is a multiple of the kit's own (1) unless it says otherwise. Colours are any CSS
 * colour. Dark glass has no values of its own here: what you give applies on every page.
 */
export type FieldOptics = {
  /** A line just inside the rim: its colour, opacity (0 to 1, default 0: none) and width in CSS px (default 1). */
  borderColor?: string
  borderAlpha?: number
  borderWidth?: number
  /** A finer line on the very edge: its colour (default black), opacity (0 to 1, default 0: none) and width in CSS px (default 1). */
  outlineColor?: string
  outlineAlpha?: number
  outlineWidth?: number
  /** Saturation of what shows through (1: as it is). */
  saturation?: number
  /** The width of the bevel that shades the rim. */
  bevel?: number
  /** How sharply the bend falls off from the rim inwards (an exponent, default 1.6), and how far in it reaches. */
  bendCurve?: number
  bendDepth?: number
  /** How much the frost softens towards the rim (1: as much as inside). */
  frostEdge?: number
  /** Light on the glass, all of it. */
  light?: number
  /** The rim light, and its line's thickness. */
  rim?: number
  rimWidth?: number
  /** The fresnel glow, the inner shading, the top reflection and the warm caustic. */
  fresnel?: number
  inner?: number
  reflection?: number
  caustic?: number
  /** What the rim mirrors of the page around it (0: nothing). */
  mirror?: number
  /** The drop shadow: its strength, softness and offset. */
  shadow?: number
  shadowSoftness?: number
  shadowOffset?: number
  /** `true`: the shadow begins right at the glass's edge, as a card's does. */
  shadowFlush?: boolean
}

/** Field glass as the shader takes it: every value resolved. */
export type FieldLook = {
  /** The frost: a gaussian deviation in CSS px, as CSS `blur()`. */
  blur: number
  border: Line | null
  outline: Line | null
  saturation: number
  bevel: number
  bendCurve: number
  bendDepth: number
  frostEdge: number
  light: number
  rim: number
  rimWidth: number
  fresnel: number
  inner: number
  reflection: number
  caustic: number
  mirror: number
  shadow: number
  shadowSoftness: number
  shadowOffset: number
  shadowFlush: boolean
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v))

function lineOf(colour: Rgba, alpha: number, width: number): Line {
  return { color: [colour[0], colour[1], colour[2]], alpha: clamp01(alpha * colour[3]), width }
}

/** The look of one field's optics: worked out again only when the page's colours change (never, for the optics alone). */
export function fieldOf(
  optics: FieldOptics | undefined,
  blur: number | undefined,
  resolve: (colour: string) => Rgba,
): FieldLook {
  const o = optics ?? {}
  const border =
    (o.borderAlpha ?? 0) > 0 && o.borderColor !== undefined && o.borderColor !== ''
      ? lineOf(resolve(o.borderColor), o.borderAlpha ?? 0, o.borderWidth ?? 1)
      : null
  const outline =
    (o.outlineAlpha ?? 0) > 0
      ? lineOf(resolve(o.outlineColor ?? '#000000'), o.outlineAlpha ?? 0, Math.max(0, o.outlineWidth ?? 1))
      : null
  return {
    blur: Math.max(0, blur ?? 0),
    border,
    outline,
    saturation: o.saturation ?? 1,
    bevel: o.bevel ?? 1,
    bendCurve: o.bendCurve ?? 1.6,
    bendDepth: o.bendDepth ?? 1,
    frostEdge: o.frostEdge ?? 1,
    light: o.light ?? 1,
    rim: o.rim ?? 1,
    rimWidth: o.rimWidth ?? 1,
    fresnel: o.fresnel ?? 1,
    inner: o.inner ?? 1,
    reflection: o.reflection ?? 1,
    caustic: o.caustic ?? 1,
    mirror: o.mirror ?? 1,
    shadow: o.shadow ?? 1,
    shadowSoftness: o.shadowSoftness ?? 1,
    shadowOffset: o.shadowOffset ?? 1,
    shadowFlush: o.shadowFlush === true,
  }
}

/** The field glass of one element (createGlass's `kind: 'field'`): its optics, resolved against the page's colours once. */
export class FieldGlass {
  readonly #optics: FieldOptics | undefined
  readonly #blur: number | undefined
  #kept: FieldLook | null = null

  constructor(optics: FieldOptics | undefined, blur: number | undefined) {
    this.#optics = optics
    this.#blur = blur
  }

  of(win: Window): FieldLook {
    this.#kept ??= fieldOf(this.#optics, this.#blur, (colour) => resolveRgba(colour, win.document))
    return this.#kept
  }
}

/**
 * The room the canvas keeps around a field: the engine's own for glass that does not swell, with
 * the drop shadow tuned (GlassLayer's `besideFor`, `aboveFor` and `padBottom`). Beside it and above it
 * the shadow's softness asks for more than 8 px and 10 px; below it, its offset and softness do.
 */
export function fieldRoom(height: number, field: FieldLook): Room {
  const cast = field.shadow > 0
  const softly = 34 * 0.6 * Math.max(0.05, field.shadowSoftness) * 1.5
  const below = (22 * 0.5 * Math.max(0, field.shadowOffset) * 1.6 + softly) / 120
  const beside = cast && field.shadowSoftness > 1 ? Math.ceil((height * softly) / 120) + 8 : 0
  const x = Math.max(8, beside)
  const top = Math.max(10, Math.ceil(beside / 3))
  const bottom = cast ? Math.round(height * Math.max(0.8, below + 0.08) + 4) + (beside > 0 ? 8 : 0) : top
  return { x, top, bottom }
}

/** Field glass's material: the clear glass of a button, frosted, with the field's own lines and tuning (`pressed`: 0 at rest). */
export function putField(input: LookInput, field: FieldLook, put: Put, unit: number, pressed: number, tone: Rgb): void {
  const tint = Math.min(1, Math.max(0, input.tint ?? 0.6))
  const outlined = field.outline !== null && field.outline.alpha > 0 ? Math.max(0, field.outline.width) : 0
  const line = field.border?.color ?? tone
  const edge = field.outline?.color ?? tone
  put('uBackSkip', backSkipOf(input))
  put('uFrostBlur', field.blur / unit)
  put('uFrostMix', 1)
  put('uRadial', 0, 0)
  put('uBendCurve', Math.max(0.05, field.bendCurve))
  put('uEdgeBand', 0.35 * Math.max(0.05, field.bendDepth))
  put('uSaturation', Math.max(0, field.saturation))
  put('uFrostEdge', Math.max(0.05, field.frostEdge))
  put('uBorderAlpha', field.border === null ? 1 : clamp01(field.border.alpha))
  put('uOutlineWidth', outlined / unit)
  // A press bends the rim less: 44 design units at rest, 37 pressed.
  const bend = 44 + (37 - 44) * pressed
  put('uTextured', 1)
  put('uRefract', input.refraction === undefined ? bend : (input.refraction / unit) * (bend / 44))
  put('uMag', 0)
  put('uDisp', 0.12)
  put('uBlurCenter', 0.35)
  put('uBlurEdge', 2.2)
  put('uFrost', tint)
  put('uColor', tone[0], tone[1], tone[2])
  put('uBorder', line[0], line[1], line[2])
  put('uBorderWidth', field.border === null ? 0 : (Math.max(0, field.border.width) + outlined) / unit)
  put('uOutline', edge[0], edge[1], edge[2], outlined > 0 && field.outline !== null ? clamp01(field.outline.alpha) : 0)
  put('uBlobLook', tone[0], tone[1], tone[2], Math.max(0, field.saturation))
}

/** How much of the page around it the rim of clear glass mirrors: less the more its tint covers. */
export const clearOf = (tint: number): number => clamp01((1 - clamp01(tint)) / 0.4)
