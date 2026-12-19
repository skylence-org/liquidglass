/*!
 * Ported from Liquid Glass UI's engine and GlassLayer (github.com/bilalgursen/liquid-glass, ce60ac1):
 * the uniforms of clear glass given `optics` (GlassOptics), which GlassSearch draws its field with.
 * MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/**
 * Field glass (`kind: 'field'`): clear glass that holds still (a press lights it where it lands, nothing is
 * pulled or swollen), tuned by `optics` (the shares of its light, its saturation, its shadow, a line on its
 * very edge) and shaded for the height it has at rest however far it grows, with a row of droplets budding
 * off its end (droplets.ts). GlassSearch's field is one.
 */

import type { GlassOptics } from './card.ts'
import { backSkipOf, type Line } from './card-look.ts'
import type { Drop } from './droplets.ts'
import type { LookInput, Put, Rgb, Room } from './look.ts'
import { resolveRgba, type Rgba } from './styles.ts'

/** What field glass is given: the tuned look of one field, and where its droplets are. */
export type FieldLook = {
  /** The height the glass is shaded for (CSS px): its own at rest, however far it has grown. */
  restHeight: number
  tint: number
  blur: number
  color: Rgb
  outline: Line | null
  saturation: number
  /** The shares of the glass's light (1: as button glass has it). */
  rim: number
  caustic: number
  inner: number
  reflection: number
  mirror: number
  shadow: { amount: number; softness: number; offset: number; flush: boolean }
  /** How far the body's end has pulled back for the droplets (px), the droplets, and the room their swing takes beside the field. */
  pull: number
  drops: readonly Drop[]
  swing: number
}

const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v))
const luminance = (c: Rgb): number => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]

/** The dark glass's own tint colour, as Liquid Glass UI gives it (a page that is dark). */
const DARK_TINT = '#000000'

/** Field glass at rest, before its droplets: from the colour it sits on. */
export type Field = { look: Omit<FieldLook, 'restHeight' | 'pull' | 'drops' | 'swing'>; tone: 'light' | 'dark' }

/**
 * The field glass of one element: its look from `optics`, `tint` and `blur`, worked out again only when the
 * colour it sits on has changed.
 */
export class FieldGlass {
  readonly #optics: GlassOptics
  readonly #tint: number
  readonly #blur: number
  /** The height the glass is shaded for (CSS px): given, else the host's own the first time it is measured. */
  restHeight: number | undefined
  #kept: { surface: Rgb; field: Field } | null = null

  constructor(
    optics: GlassOptics | undefined,
    tint: number | undefined,
    blur: number | undefined,
    restHeight?: number,
  ) {
    this.restHeight = restHeight
    this.#optics = optics ?? {}
    this.#tint = tint ?? 0.6
    this.#blur = blur ?? 0
  }

  of(surface: Rgb, win: Window): Field {
    const kept = this.#kept
    if (kept?.surface === surface) return kept.field
    const field = fieldOf(this.#optics, this.#tint, this.#blur, surface, (colour) => resolveRgba(colour, win.document))
    this.#kept = { surface, field }
    return field
  }
}

/** Field glass on this surface, as GlassLayer works it out from the colour the glass sits on: its look and whether it is light or dark glass. */
export function fieldOf(
  o: GlassOptics,
  tintOf: number,
  blurOf: number,
  surface: Rgb,
  resolve: (colour: string) => Rgba,
): Field {
  const light = luminance(surface) > 0.5
  // Yours first; on a dark page, the dark glass's own colour before plain black.
  const custom = o.tintColor ?? (light ? undefined : (o.dark?.tintColor ?? DARK_TINT))
  const resolved = custom === undefined || custom === '' ? null : resolve(custom)
  const white = light ? 1 : 0
  const color: Rgb = resolved === null ? [white, white, white] : [resolved[0], resolved[1], resolved[2]]
  const dark = luminance(color) <= 0.5
  const line = dark ? { ...o, ...o.dark } : o
  const alpha = clamp(line.outlineAlpha ?? 0)
  const edge = alpha > 0 ? resolve(line.outlineColor ?? '#000000') : null
  return {
    look: {
      tint: clamp(dark ? (o.dark?.tint ?? tintOf) : tintOf),
      blur: Math.max(0, blurOf),
      color,
      outline:
        edge === null
          ? null
          : {
              color: [edge[0], edge[1], edge[2]],
              alpha: clamp(alpha * edge[3]),
              width: Math.max(0, line.outlineWidth ?? 1),
            },
      saturation: Math.max(0, o.saturation ?? 1),
      rim: o.rim ?? 1,
      caustic: o.caustic ?? 1,
      inner: o.inner ?? 1,
      reflection: o.reflection ?? 1,
      mirror: Math.max(0, o.mirror ?? 1),
      shadow: {
        amount: Math.max(0, o.shadow ?? 1),
        softness: Math.max(0.05, o.shadowSoftness ?? 1),
        offset: Math.max(0, o.shadowOffset ?? 1),
        flush: o.shadowFlush === true,
      },
    },
    tone: dark ? 'dark' : 'light',
  }
}

/**
 * The room the canvas keeps around field glass at rest: beside it for the shadow's softness and the
 * droplets' swing, above it, and below for the shadow (as GlassLayer keeps it for glass that holds still).
 */
export function fieldRoom(field: FieldLook): Room {
  const { restHeight: sh, shadow } = field
  const cast = shadow.amount > 0
  const softly = 34 * 0.6 * shadow.softness * 1.5
  const below = (22 * 0.5 * shadow.offset * 1.6 + softly) / 120
  const beside = cast && shadow.softness > 1 ? Math.ceil((sh * softly) / 120) + 8 : 0
  const x = Math.max(8, field.swing, beside)
  const top = Math.max(10, Math.ceil(beside / 3))
  return { x, top, bottom: cast ? Math.round(sh * Math.max(0.8, below + 0.08) + 4) + (beside > 0 ? 8 : 0) : top }
}

/** Takes what field glass has of its own over what button glass at rest was given (writeLook). */
export function putField(input: LookInput, field: FieldLook, put: Put, unit: number): void {
  const { color, outline } = field
  const clear = clamp((1 - clamp(field.tint)) / 0.4)
  const outlined = outline !== null && outline.alpha > 0 ? Math.max(0, outline.width) : 0
  const edge = outline?.color ?? color
  put('uFrost', clamp(field.tint))
  put('uFrostBlur', Math.max(0, field.blur) / unit)
  // (Frosted all over: its picture of the backdrop is read as many mip levels lower as the frost allows, card-look.ts.)
  put('uBackSkip', backSkipOf(input))
  put('uColor', color[0], color[1], color[2])
  put('uBorder', color[0], color[1], color[2])
  put('uBorderWidth', 0)
  put('uOutline', edge[0], edge[1], edge[2], outlined > 0 && outline !== null ? clamp(outline.alpha) : 0)
  put('uOutlineWidth', outlined / unit)
  put('uSaturation', field.saturation)
  put('uBlobLook', color[0], color[1], color[2], field.saturation)
  put('uRim', 0.55 * field.rim)
  put('uCaustic', 0.08 * field.caustic)
  put('uInner', 0.1 * field.inner)
  put('uTopRefl', 0.3 * field.reflection)
  put('uTopBase', 0.02 * field.reflection)
  const mirror = field.mirror * clear
  const hx = (input.pose?.half[0] ?? input.width / 2) / unit
  const hy = (input.pose?.half[1] ?? input.height / 2) / unit
  const reach = Math.min(Math.max(field.restHeight * 0.55, 24), 96)
  put('uMirror', mirror, 0.7 * mirror, (0.58 * Math.max(1, Math.min(hx * unit, hy * unit, reach))) / unit, 0.65)
  put('uBounce', 0.6, clear)
  put('uShadow', 0.12 * 0.55 * field.shadow.amount)
  put('uShadowSoft', 34 * 0.6 * field.shadow.softness)
  put('uShadowOffset', 22 * 0.5 * field.shadow.offset)
  put('uShadowFlush', field.shadow.flush ? 1 : 0)
  // The body's end pulled back for the droplets, and the droplets themselves.
  put('uBodyX', -field.pull / 2 / unit)
  put('uDropCount', field.drops.length)
  for (const [i, d] of field.drops.entries()) put(`uDrops[${i}]`, d.x / unit, d.y / unit, d.r / unit, d.k / unit)
}
