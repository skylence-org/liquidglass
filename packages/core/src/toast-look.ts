/**
 * A toast's glass: Liquid Glass UI's GlassToast gives its surface the values of every surface that
 * opens over the page. Card glass's saturation under a 60% tint (white, or black on a dark page), a
 * 10.25 px frost that lets 11% of the sharp backdrop through and is a little heavier at the rim, a
 * bend that stays close to the edge, and a 0.3 px line: black at 8% on light glass, white at 79% on
 * dark. No light of its own, no drop shadow in the glass (the shadow is CSS, glass.css).
 */

import type { GlassOptics } from './card.ts'

/** The tint's cover, in 0 to 1. */
export const TOAST_TINT = 0.6
/** The frost, in CSS px. */
export const TOAST_BLUR = 10.25

const TOAST = {
  borderColor: '#000000',
  borderAlpha: 0.08,
  borderWidth: 0.3,
  frostMix: 0.89,
  frostEdge: 1.15,
  saturation: 1.5,
  refraction: 1,
  bendDepth: 0.7,
  bendCurve: 12,
  dispersion: 0,
} satisfies GlassOptics

/** The dark glass of a toast: a black tint and a white line. */
const DARK = { tintColor: '#000000', borderColor: '#ffffff', borderAlpha: 0.79 }

/** A toast's optics: its own, yours over them, and the dark glass's (a line colour or opacity of yours applies to dark glass too). */
export function toastOptics(optics: GlassOptics | undefined, tint: number | undefined): GlassOptics {
  const own = { ...TOAST, ...optics }
  return {
    ...own,
    dark: {
      tint: tint ?? TOAST_TINT,
      ...DARK,
      ...(optics?.borderColor === undefined ? {} : { borderColor: optics.borderColor }),
      ...(optics?.borderAlpha === undefined ? {} : { borderAlpha: optics.borderAlpha }),
      ...optics?.dark,
    },
  }
}
