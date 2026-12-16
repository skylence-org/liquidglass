/*!
 * Ported from Liquid Glass UI's GlassLayer (github.com/bilalgursen/liquid-glass, ce60ac1). MIT
 * License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/**
 * Tinted glass's colour, as Liquid Glass UI paints its `tinted` material: the element's own fill
 * laid over the colour the glass sits on (by the fill's alpha), and a border line where the
 * element has a solid border. A change of colour (a hover with a colour of its own, a new class)
 * cross-fades over about a tenth of a second.
 */

import type { Put, Rgb } from './look.ts'
import type { Paint, StyleCache } from './styles.ts'

/** How fast a change of colour cross-fades, per second. */
const FADE = 14

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
]

/**
 * The colours of tinted glass with this paint on this surface: its own, and its border line's (or
 * null for none). `unpaintable` where it cannot be drawn: a background image, a border that is
 * neither solid nor none, or nothing painted at all.
 */
export function tintedOf(paint: Paint, surface: Rgb): { color: Rgb; border: Rgb | null; unpaintable: boolean } {
  const { fill, border } = paint
  const color = mix(surface, [fill[0], fill[1], fill[2]], fill[3])
  const line =
    paint.borderWidth > 0 && border[3] > 0.02 ? mix(color, [border[0], border[1], border[2]], border[3]) : null
  return { color, border: line, unpaintable: paint.cannot || (fill[3] < 0.02 && line === null) }
}

/**
 * What the shader is given for tinted glass's material: its own colour, thinning towards the
 * surface at the rim, and a 1 px line inside it where it has a border; nothing bent, blurred or
 * frosted.
 */
export function putTinted(
  { color, border }: { color: Rgb; border: Rgb | null },
  unit: number,
  put: Put,
  saturation = 1,
): void {
  const line = border ?? color
  put('uTextured', 0)
  put('uRefract', 0)
  put('uMag', 0)
  put('uDisp', 0)
  put('uBlurCenter', 0)
  put('uBlurEdge', 0)
  put('uFrost', 0)
  put('uColor', color[0], color[1], color[2])
  put('uBorder', line[0], line[1], line[2])
  put('uBorderWidth', border === null ? 0 : 1 / unit)
  put('uOutline', color[0], color[1], color[2], 0)
  put('uBlobLook', color[0], color[1], color[2], saturation)
}

/** The colour of one tinted glass, and its cross-fade from the colour it had before. */
export class TintedColour {
  #paint: Paint | null = null
  #surface: Rgb | null = null
  #color: [Rgb, Rgb] = [
    [1, 1, 1],
    [1, 1, 1],
  ]
  #border: [Rgb, Rgb] | null = null
  #t = 1
  #unpaintable = false

  /**
   * The paint and the surface on this frame. New ones cross-fade from the colour shown now (none
   * the first time). True when a cross-fade begins, and frames are due.
   */
  read(paint: Paint, surface: Rgb): boolean {
    if (paint === this.#paint && surface.every((v, i) => v === this.#surface?.[i])) return false
    const first = this.#paint === null
    this.#paint = paint
    this.#surface = surface
    const next = tintedOf(paint, surface)
    this.#unpaintable = next.unpaintable
    const shown = this.colours()
    const now = first ? next.color : shown.color
    const nowBorder = !first && shown.border !== null ? shown.border : (next.border ?? next.color)
    const changed =
      !first &&
      (now.some((v, i) => Math.abs(v - (next.color[i] ?? 0)) > 0.004) ||
        (shown.border === null) !== (next.border === null))
    this.#color = [now, next.color]
    this.#border = next.border === null ? null : [nowBorder, next.border]
    this.#t = changed ? 0 : 1
    return changed
  }

  /** Advances the cross-fade by `dt` seconds; under reduced motion (`still`) it ends at once. True while it goes on. */
  step(dt: number, still: boolean): boolean {
    if (still) {
      const changed = this.#t !== 1
      this.#t = 1
      return changed
    }
    const fading = 1 - this.#t > 0.004
    this.#t = fading ? this.#t + (1 - this.#t) * Math.min(1, dt * FADE) : 1
    return fading
  }

  /**
   * The colours of a frame: the element's paint read (again, if it may have changed) and taken in.
   * Reading it lifts the glass off the element for a moment, which `heard` drops: that is no
   * change of its style. `recoloured`: a cross-fade has begun, and the next frame is due.
   */
  frame(
    styles: StyleCache,
    surface: Rgb,
    heard: () => void,
  ): { tinted: { color: Rgb; border: Rgb | null }; recoloured: boolean } {
    const fresh = !styles.painted
    const paint = styles.paint()
    if (fresh) heard()
    const recoloured = this.read(paint, surface)
    return { tinted: this.colours(), recoloured }
  }

  /** The colours on this frame. */
  colours(): { color: Rgb; border: Rgb | null } {
    const [from, to] = this.#color
    return {
      color: mix(from, to, this.#t),
      border: this.#border === null ? null : mix(this.#border[0], this.#border[1], this.#t),
    }
  }

  /** Whether the glass cannot be drawn with the paint it has. */
  get unpaintable(): boolean {
    return this.#unpaintable
  }
}
