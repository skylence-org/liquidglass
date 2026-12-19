/*!
 * The pane's values are those of Liquid Glass UI's GlassDialog (github.com/bilalgursen/liquid-glass, ce60ac1:
 * src/components/liquid-glass/glass-dialog.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * glass-shader.ts.
 */

import type { GlassOptics } from './card.ts'

/** How dark the page goes behind a modal dialog, 0 to 1. */
export const DIM = 0.3
/**
 * The pane's own glass, tuned over a page of text, and the glass of every surface that opens over the page: Card's
 * saturation with a 60% tint (white, or black on a dark page), a 10.25 px frost that lets 11% of the sharp page through
 * and is a little heavier at the rim, a bend that stays close to the edge, and a 0.3 px line: black at 8% on light
 * glass, white at 79% on dark.
 */
export const PANE_TINT = 0.6
export const PANE_BLUR = 10.25
export const PANE: GlassOptics = {
  borderColor: '#000000',
  borderAlpha: 0.08,
  borderWidth: 0.3,
  frostMix: 0.89,
  frostEdge: 1.15,
  bendDepth: 0.7,
  bendCurve: 12,
}
const PANE_DARK = { tintColor: '#000000', borderColor: '#ffffff', borderAlpha: 0.79 }

/**
 * The pane's optics: its own, yours over them. A line colour or opacity of yours applies to dark glass too, and
 * `optics.dark` goes over that.
 */
export function paneOptics(optics?: GlassOptics): GlassOptics {
  return {
    ...PANE,
    ...optics,
    dark: {
      ...PANE_DARK,
      ...(optics?.borderColor === undefined ? null : { borderColor: optics.borderColor }),
      ...(optics?.borderAlpha === undefined ? null : { borderAlpha: optics.borderAlpha }),
      ...optics?.dark,
    },
  }
}
