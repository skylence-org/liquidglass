/*!
 * Ported from Liquid Glass UI's glass-sweep.ts (github.com/bilalgursen/liquid-glass, ce60ac1): the turn of
 * a page behind a wave, after glimm (glimm.dev, Noman Ijaz) and Distortion Waves (Jakub Antalik). MIT
 * License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in NOTICE.
 */

/**
 * A page turns behind a wave of colour (Liquid Glass UI's glass-sweep.ts, itself after glimm and Distortion
 * Waves, see NOTICE): for the one moment a page is asked for something and becomes another (a route that
 * loads, a theme that changes), a wave crosses the screen, bending and blurring the page as it passes,
 * and the new page is there behind it. It is a moment, not a habit: one place in an app, not every link.
 *
 *   sweepPage({ ...sweepFrom(button), work, change })   // false: nothing plays, turn the page yourself
 *
 * `work` is what the page waits on (a route that loads, a request) and `change` what turns it (a navigation,
 * a state update flushed at once). The wave starts once `work` has settled, so that `change` inside the
 * view transition is a cheap swap of the DOM: the browser paints nothing while it waits for it (200 ms).
 * Where there is no WebGL2 a band plays in its place (and for a turn that asks for it, `look: 'band'`):
 * the page leans in while the work runs (lean.ts) and is struck further in when it is done. Under
 * reduced motion the page changes inside a plain cross-fade of the browser's own: opacity only. Without
 * view transitions nothing plays: the caller turns the page as it did before.
 *
 * The wave draws with a WebGL2 context of its own, and the band with its own context: made as a sweep
 * begins, lost on purpose as it ends, one at a time. The glass's renderer is touched by the lean only.
 */

import { core as coreOf } from './hook.ts'
import { BandTurn, openBand } from './sweep-band.ts'
import { newSweep, state } from './sweep-dom.ts'
import { SWEEP, type SweepFrom, type SweepNumbers } from './sweep-numbers.ts'
import { pulling, type TurnArgs } from './sweep-turn.ts'
import { openWave, WaveTurn } from './sweep-wave.ts'
import { GATHER } from './lean-math.ts'

export { SWEEP, type SweepFrom, type SweepLook, type SweepNumbers, type SweepWave } from './sweep-numbers.ts'
export { SWEEP_CSS } from './sweep-dom.ts'

export type SweepOptions = {
  /** What the page leans in towards, or the wave comes from: a point of the viewport, CSS px. */
  at: { x: number; y: number }
  /** The element that was pressed: it is left as it is while the page leans in around it. */
  keep?: Element | undefined
  /**
   * What a ring (`from: 'center'`) comes out from under: the wave is drawn around it, not over it. Default:
   * `keep`. `null`: nothing is kept clear of the ring, and it crosses what was pressed as it crosses the page.
   */
  under?: Element | null | undefined
  /** How far the lean reaches (CSS px; default: the shorter side of the screen). */
  span?: number | undefined
  /** A line of the viewport the lean does not reach above (CSS px from its top): what runs by itself up there is left alone. */
  above?: number | undefined
  /** Where the wave comes from: a side of the screen, or `center`, a ring that opens from `at`. Default: `SWEEP.from`. */
  from?: SweepFrom | undefined
  /** Four colours of your own (hex), deep, vivid, light, pale; `null` is the palette. Default: `SWEEP.colors`. */
  colors?: readonly string[] | null | undefined
  /** Numbers of `SWEEP` for this turn alone. `from` and `colors` above win over it. */
  tune?: Partial<SweepNumbers> | undefined
  /**
   * What the page waits on, as it is: the wave leaves when it settles. If it rejects, nothing turns and `change` is not called.
   * It is not bounded: a work that never settles keeps the sweep (and a band's leaned page and its canvas) on the screen, and
   * every later sweep refused, until `endSweep` or a hidden page.
   */
  work: Promise<unknown>
  /**
   * Turns the page. It runs once, inside the view transition, so what it returns is waited for (200 ms at most). A sweep
   * that is ended before it has turned the page (`endSweep`, a hidden page) calls it once `work` has settled, outside a
   * transition; never when `work` rejects, nor while it is pending. A deferred `change` is dropped when a newer sweep has
   * started before it ran, even if `work` had already settled (as when `endSweep()` and `sweepPage()` run in one task).
   */
  change: () => unknown
}

/** The sweep on the screen, for `endSweep`. */
let current: { end: () => void } | null = null

export const reduced = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Whether a sweep can play here and now: on a page that shows, with view transitions, and no sweep already on the screen. */
export function canSweep(): boolean {
  return (
    typeof document !== 'undefined' &&
    !document.hidden &&
    typeof document.startViewTransition === 'function' &&
    coreOf() !== null &&
    !state.playing
  )
}

/** Opacity only: the page changes inside the browser's own cross-fade, once the work is done. */
const done = (): void => {
  state.playing = false
}

function fade(work: Promise<unknown>, change: () => unknown): void {
  newSweep()
  state.playing = true
  work.then(() => {
    const vt = document.startViewTransition(change)
    vt.finished.then(done, done)
  }, done)
}

/**
 * Turns the page behind a wave. `false` when nothing plays (no view transitions, a hidden page, or a
 * sweep already on the screen): `change` is not called then. Under reduced motion it plays as a
 * cross-fade, and returns true.
 */
export function sweepPage({
  at: point,
  keep,
  under = keep,
  span,
  above,
  tune,
  work,
  change,
  ...own
}: SweepOptions): boolean {
  // The lean a slide has the page in (pullPage) is this sweep's from here on.
  const taken = pulling.now
  pulling.now = null
  const core = coreOf()
  if (core === null || !canSweep()) {
    taken?.lean.end()
    return false
  }
  if (reduced()) {
    taken?.lean.end()
    fade(work, change)
    return true
  }
  /** The numbers of this turn: SWEEP's, with what this call brings of its own. */
  const S: SweepNumbers = { ...SWEEP, ...tune }
  const given = own.colors === undefined ? S.colors : own.colors
  const args: TurnArgs = {
    core,
    point,
    keep,
    under,
    span,
    above,
    work,
    change,
    S,
    from: own.from ?? S.from,
    colors: given !== null && given.length > 0 ? given : null,
    // (One that a scroll ended on the way is gone: the sweep starts flat.)
    held: taken === null || taken.ended() ? null : taken,
  }
  if (start(args)) return true
  taken?.lean.end()
  return false
}

/** The wave, where it can be drawn (WebGL2); the band where it cannot. False where neither can. */
function start(args: TurnArgs): boolean {
  state.playing = true
  const wave = args.S.look === 'wave' ? openWave(document) : null
  if (wave !== null) {
    current = new WaveTurn(args, wave)
    return true
  }
  const band = openBand(document)
  if (band === null) {
    state.playing = false
    return false
  }
  current = new BandTurn(args, band)
  return true
}

/** Ends the sweep on the screen at once, with the page as it is (the wave's and the band's contexts are given back). */
export function endSweep(): void {
  current?.end()
  current = null
}

/** The slide a press was on, by its root or anything in it (its input): it says how far along it is (`data-glass-value`, slide.ts). Any other control is itself. */
export const slideOf = (element: Element): Element => element.closest('[data-glass-value]') ?? element

/**
 * What a sweep from a control is given: the point the page leans in towards, what is left as it is, and
 * how far the lean reaches. The page leans in towards where the wave comes from: for a band from a
 * side, the place on that side of the screen in line with the control; for a ring, the control's middle.
 * A ring comes out from under the control itself. For a slide to confirm (its element, or anything in it) that is
 * the end of its track, where its thumb ended, and from under the thumb. What is left as it is, is the control, or the box around
 * it marked `data-sweep-keep`. The lean stays under anything above the control that is marked
 * `data-sweep-above` (a wave from the top is leaned towards from under it): what runs by itself up there (a
 * marquee) would stand still in a picture. `from` is where the wave will come from.
 */
export function sweepFrom(
  pressed: Element,
  from: SweepFrom = SWEEP.from,
): Required<Pick<SweepOptions, 'at' | 'keep' | 'under' | 'span' | 'above' | 'from'>> {
  const control = slideOf(pressed)
  const ended = from === 'center' && control.matches('[data-glass-value], [role="slider"]')
  const box = control.getBoundingClientRect()
  const middle = {
    x: ended ? box.right - box.height / 2 : box.left + box.width / 2,
    y: box.top + box.height / 2,
  }
  let above = 0
  for (const marked of document.querySelectorAll('[data-sweep-above]'))
    above = Math.max(above, marked.getBoundingClientRect().bottom)
  /** The line the lean stays under: the bottom of what is marked above the control. */
  const over = above < middle.y ? above : 0
  const places: Record<SweepFrom, { x: number; y: number }> = {
    top: { x: middle.x, y: over },
    bottom: { x: middle.x, y: innerHeight },
    left: { x: 0, y: middle.y },
    right: { x: innerWidth, y: middle.y },
    center: middle,
  }
  // (A ring's lean ends short of that line. A side's is as wide as the screen is short, and is cut at the line.)
  const reach = from === 'center' && above < middle.y ? (middle.y - above) / GATHER.reach : Infinity
  return {
    at: places[from],
    keep: control.closest('[data-sweep-keep]') ?? control,
    under: (ended ? control.querySelector('[data-glass-slide="disc"]') : null) ?? control,
    span: Math.min(innerWidth, innerHeight, reach),
    above: over,
    from,
  }
}
