/**
 * The turn of a theme: glimm's "Toggle the theme" demo (glimm.dev/demos/theme, MIT), as Liquid Glass UI
 * uses it for its header switch (src/site/theme.ts there). The page leans in towards the switch for 620 ms,
 * all the way and with no work to wait on, the theme changes, and a band comes down the screen with the new
 * theme behind it: the old one runs into it under the band (`soft`), and the page is a little darker while
 * it leans (`dusk`). Orange, red, purple and indigo on the way to dark; teal, cyan, blue and indigo on the
 * way to light (a cosine fitted to the four colours run through OKLCH).
 */

import { SWEEP, sweepFrom, sweepPage } from './sweep.ts'
import type { CosinePalette, SweepNumbers } from './sweep-numbers.ts'

export type ThemeName = 'light' | 'dark'

/** That demo's numbers, over `SWEEP`: the band, not the wave. */
export const THEME_TURN: Partial<SweepNumbers> = {
  look: 'band',
  gather: 620,
  hold: 1,
  strike: 1,
  snap: 440,
  release: 220,
  run: 2700,
  tight: 28,
  curve: 0.12,
  alpha: 1.1,
  brightness: 1.15,
  dim: 1.15,
  swell: 0.15,
  tones: 0,
  soft: 1.2,
  dusk: 0.09,
}

/** The band's colours on the way to each theme. */
export const THEME_PALETTE: Record<ThemeName, CosinePalette> = {
  dark: { a: [0.6845, 0.4668, 0.5485], b: [0.3523, 0.3275, 0.4449], c: [0.5, 0.5, 0.5], d: [0.8777, 0.2144, 0.525] },
  light: { a: [0.2145, 0.5587, 0.8347], b: [0.258, 0.2285, 0.173], c: [0.5, 0.5, 0.5], d: [0.3511, 0.9302, 0.6401] },
}

/**
 * Turns the theme from the control that was pressed: `set` runs inside the view transition, behind the
 * band. Where no turn can play (no view transitions, a hidden page, no sweep possible, one already on the
 * screen) `set` runs at once, as it did before: it runs exactly once either way. Returns whether the turn played.
 */
export function turnTheme(to: ThemeName, control: Element, set: (theme: ThemeName) => unknown): boolean {
  // The page leans in towards the switch itself, as in glimm's demo (`center` gives its middle), and the band
  // comes from the top of the screen.
  const { at, keep, above } = sweepFrom(control, 'center')
  const played = sweepPage({
    at,
    keep,
    above,
    from: 'top',
    colors: null,
    tune: { ...SWEEP, ...THEME_TURN, palette: THEME_PALETTE[to] },
    work: Promise.resolve(),
    change: () => set(to),
  })
  if (!played) set(to)
  return played
}
